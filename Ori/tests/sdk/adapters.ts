import { web3 } from "@coral-xyz/anchor";
import { expect } from "chai";

import {
  DuneSimAdapter,
  GoldRushAdapter,
  HeliusAdapter,
  OriHistoryAdapter,
  SolanaRpcAdapter,
  buildOarsReport,
  mergeAdapterEvidence,
  validateOarsReport,
} from "../../sdk/src";

function bytes32(fill: number): Uint8Array {
  return new Uint8Array(32).fill(fill);
}

describe("OARS data adapters", () => {
  it("normalizes GoldRush wallet snapshots into parent-wallet evidence", () => {
    const evidence = GoldRushAdapter.normalizeWalletSnapshot({
      chainName: "solana-mainnet",
      balances: [
        { contractTickerSymbol: "SOL", quote: 12_000 },
        { contractTickerSymbol: "USDC", quote: 5_000 },
        { contractTickerSymbol: "BONK", quote: 500 },
        { contractTickerSymbol: "SPAM", quote: 1, spam: true },
      ],
      transactionCount: 800,
      activeDays: 120,
      firstSeenAt: "2025-01-01T00:00:00Z",
      lastSeenAt: "2026-01-01T00:00:00Z",
      protocolInteractions: [
        { name: "staking", transactionCount: 20, qualityScore: 85 },
        { name: "lending", transactionCount: 10, qualityScore: 80 },
      ],
    });

    expect(evidence.features.capital_depth).to.be.greaterThan(70);
    expect(evidence.features.wallet_maturity).to.be.greaterThan(70);
    expect(evidence.features.protocol_quality).to.be.greaterThan(80);
    expect(evidence.dataSources[0]).to.deep.include({ name: "goldrush" });
  });

  it("fetches and parses GoldRush balances and transactions into a wallet snapshot", async () => {
    const wallet = web3.Keypair.generate().publicKey;
    const calls: string[] = [];
    const snapshot = await GoldRushAdapter.fetchWalletSnapshot(wallet, {
      apiKey: "test-key",
      chainName: "solana-mainnet",
      fetchFn: async (url, init) => {
        calls.push(url);
        expect(init.headers.Authorization).to.equal("Bearer test-key");

        if (url.includes("transactions_v3")) {
          return {
            ok: true,
            text: async () => JSON.stringify({
              data: {
                items: [
                  {
                    block_signed_at: url.includes("/page/0/")
                      ? "2025-01-01T00:00:00Z"
                      : "2026-01-01T00:00:00Z",
                    tx_hash: url.includes("/page/0/") ? "early-tx" : "recent-tx",
                    successful: true,
                    to_address_label: url.includes("/page/0/") ? "Jupiter Aggregator" : "Kamino",
                    value_quote: 125,
                  },
                ],
              },
            }),
          };
        }

        return {
          ok: true,
          text: async () => JSON.stringify({
            data: {
              updated_at: "2026-01-01T00:00:00Z",
              items: [
                {
                  contract_ticker_symbol: "SOL",
                  quote: 1000,
                  balance: "1000000000",
                  contract_decimals: 9,
                },
                {
                  contract_ticker_symbol: "SPAM",
                  quote: 1,
                  spam: true,
                },
              ],
            },
          }),
        };
      },
    });

    expect(calls[0]).to.include("/v1/solana-mainnet/address/");
    expect(calls[0]).to.include("no-spam=true");
    expect(calls.some((call) => call.includes("transactions_v3/page/0/"))).to.equal(true);
    expect(calls.some((call) => call.includes("transactions_v3/") && !call.includes("/page/0/"))).to.equal(true);
    expect(snapshot.chainName).to.equal("solana-mainnet");
    expect(snapshot.balances?.[0]).to.deep.include({ contractTickerSymbol: "SOL", quote: 1000 });
    expect(snapshot.transactions?.map((transaction) => transaction.txHash)).to.have.members(["early-tx", "recent-tx"]);
    expect(snapshot.transactionHistoryStatus).to.equal("live_rows");
    expect(GoldRushAdapter.normalizeWalletSnapshot(snapshot).features.capital_depth).to.be.greaterThan(40);
  });

  it("falls back to GoldRush transaction summary when detailed transaction rows are unavailable", async () => {
    const wallet = web3.Keypair.generate().publicKey;
    const snapshot = await GoldRushAdapter.fetchWalletSnapshot(wallet, {
      apiKey: "test-key",
      chainName: "solana-mainnet",
      fetchFn: async (url) => {
        if (url.includes("transactions_summary")) {
          return {
            ok: true,
            text: async () => JSON.stringify({
              data: {
                items: [
                  {
                    total_count: 640,
                    earliest_transaction: {
                      block_signed_at: "2024-01-01T00:00:00Z",
                      tx_hash: "earliest",
                      successful: true,
                    },
                    latest_transaction: {
                      block_signed_at: "2026-01-01T00:00:00Z",
                      tx_hash: "latest",
                      successful: true,
                    },
                  },
                ],
              },
            }),
          };
        }

        if (url.includes("transactions_v3")) {
          return {
            ok: false,
            status: 404,
            text: async () => "transaction rows unavailable",
          };
        }

        return {
          ok: true,
          text: async () => JSON.stringify({
            data: {
              updated_at: "2026-01-01T00:00:00Z",
              items: [{ contract_ticker_symbol: "SOL", quote: 1000 }],
            },
          }),
        };
      },
    });
    const evidence = GoldRushAdapter.normalizeWalletSnapshot(snapshot);

    expect(snapshot.transactionHistoryStatus).to.equal("summary_only");
    expect(snapshot.transactionCount).to.equal(640);
    expect(snapshot.transactionHistoryErrors?.length).to.be.greaterThan(0);
    expect(evidence.features.wallet_maturity).to.be.greaterThan(50);
    expect(evidence.features.activity_consistency).to.be.greaterThan(0);
    expect(evidence.riskPenalties?.map((penalty) => penalty.code))
      .not.to.include("goldrush_transaction_history_unavailable");
  });

  it("derives wallet maturity, consistency, and protocol quality from GoldRush transactions", () => {
    const transactions = Array.from({ length: 180 }, (_, index) => ({
      blockSignedAt: new Date(Date.UTC(2025, 0, 1 + index * 2)).toISOString(),
      txHash: `tx-${index}`,
      successful: true,
      toAddressLabel: index % 2 === 0 ? "Jupiter Aggregator" : "Kamino",
      valueQuote: 25,
    }));
    const evidence = GoldRushAdapter.normalizeWalletSnapshot({
      chainName: "solana-mainnet",
      balances: [{ contractTickerSymbol: "SOL", quote: 2_000 }],
      transactions,
    });

    expect(evidence.features.wallet_maturity).to.be.greaterThan(80);
    expect(evidence.features.activity_consistency).to.be.greaterThan(30);
    expect(evidence.features.protocol_quality).to.be.greaterThan(75);
    expect(evidence.riskPenalties).to.deep.equal([]);
  });

  it("fetches and parses Dune SIM balances and raw Solana transactions", async () => {
    const wallet = web3.Keypair.generate().publicKey;
    const calls: string[] = [];
    const snapshot = await DuneSimAdapter.fetchWalletSnapshot(wallet, {
      apiKey: "sim-key",
      chains: "solana",
      fetchFn: async (url, init) => {
        calls.push(url);
        expect(init.headers["X-Sim-Api-Key"]).to.equal("sim-key");

        if (url.includes("/transactions/")) {
          if (url.includes("offset=next-transactions")) {
            return {
              ok: true,
              text: async () => JSON.stringify({
                next_offset: null,
                transactions: [
                  {
                    address: wallet.toBase58(),
                    block_slot: "300",
                    block_time: "2026-03-01T00:00:00Z",
                    chain: "solana",
                    raw_transaction: {
                      blockTime: 1_772_496_000,
                      meta: { err: null, innerInstructions: [], logMessages: [] },
                      transaction: {
                        message: {
                          accountKeys: [
                            wallet.toBase58(),
                            "11111111111111111111111111111111",
                            "whirLbMiicVdio4qvUfM5KAg6Ct4cVZaPV9XwFQ4Yuc",
                          ],
                          instructions: [{ programIdIndex: 2 }],
                        },
                        signatures: ["sim-tx-3"],
                      },
                    },
                  },
                ],
              }),
            };
          }

          return {
            ok: true,
            text: async () => JSON.stringify({
              next_offset: "next-transactions",
              transactions: [
                {
                  address: wallet.toBase58(),
                  block_slot: 100,
                  block_time: "1735689600000000",
                  chain: "solana",
                  raw_transaction: {
                    meta: { err: null, innerInstructions: [], logMessages: [] },
                    transaction: {
                      message: {
                        accountKeys: [
                          wallet.toBase58(),
                          "11111111111111111111111111111111",
                          "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4",
                        ],
                        instructions: [{ programIdIndex: 2 }],
                      },
                      signatures: ["sim-tx-1"],
                    },
                  },
                },
                {
                  address: wallet.toBase58(),
                  block_slot: 200,
                  block_time: 1_767_225_600_000_000,
                  chain: "solana",
                  raw_transaction: {
                    blockTime: 1_767_225_600,
                    meta: {
                      err: null,
                      innerInstructions: [{ instructions: [{ programIdIndex: 2 }] }],
                      logMessages: [],
                    },
                    transaction: {
                      message: {
                        accountKeys: [
                          wallet.toBase58(),
                          "11111111111111111111111111111111",
                          "KLend2g3kZPoRKe5WgAi6jtpjTTkpsxJmeQCn5xE6Q6",
                        ],
                        instructions: [],
                      },
                      signatures: ["sim-tx-2"],
                    },
                  },
                },
              ],
            }),
          };
        }

        return {
          ok: true,
          text: async () => JSON.stringify({
            wallet_address: wallet.toBase58(),
            next_offset: null,
            balances: [
              {
                chain: "solana",
                address: "native",
                balance: "100",
                value_usd: 10_000,
                symbol: "SOL",
              },
              {
                chain: "solana",
                address: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
                balance: "5000",
                value_usd: 5_000,
                symbol: "USDC",
              },
            ],
          }),
        };
      },
    });
    const evidence = DuneSimAdapter.normalizeWalletSnapshot(snapshot);

    expect(calls.some((call) => call.includes("/beta/svm/balances/"))).to.equal(true);
    expect(calls.some((call) => call.includes("/beta/svm/transactions/"))).to.equal(true);
    expect(calls.some((call) => call.includes("offset=next-transactions"))).to.equal(true);
    expect(snapshot.nextTransactionOffset).to.equal(null);
    expect(snapshot.transactions?.length).to.equal(3);
    expect(evidence.features.capital_depth).to.be.greaterThan(80);
    expect(evidence.features.wallet_maturity).to.be.greaterThan(50);
    expect(evidence.features.protocol_quality).to.be.greaterThan(75);
    expect(evidence.dataSources[0]).to.deep.include({ name: "dune-sim", version: "svm-beta" });
    expect(evidence.dataSources[0]).to.deep.include({ query_window: "426d" });
  });

  it("does not penalize large Dune SIM samples for a low failed transaction ratio", () => {
    const successful = Array.from({ length: 95 }, (_, index) => ({
      blockTime: 1_735_689_600 + index * 86_400,
      rawTransaction: {
        blockTime: 1_735_689_600 + index * 86_400,
        meta: { err: null },
        transaction: {
          message: {
            accountKeys: ["owner", "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4"],
            instructions: [{ programIdIndex: 1 }],
          },
          signatures: [`dune-success-${index}`],
        },
      },
    }));
    const failed = Array.from({ length: 5 }, (_, index) => ({
      blockTime: 1_743_897_600 + index * 86_400,
      rawTransaction: {
        blockTime: 1_743_897_600 + index * 86_400,
        meta: { err: { InstructionError: [0, "Custom"] } },
        transaction: {
          message: {
            accountKeys: ["owner", "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4"],
            instructions: [{ programIdIndex: 1 }],
          },
          signatures: [`dune-failed-${index}`],
        },
      },
    }));
    const evidence = DuneSimAdapter.normalizeWalletSnapshot({
      chains: "solana",
      balances: [{ symbol: "SOL", valueUsd: 1000 }],
      transactions: [...successful, ...failed],
    });

    expect(evidence.riskPenalties?.map((penalty) => penalty.code))
      .not.to.include("failed_transaction_pattern");
    expect(evidence.features.protocol_quality).to.be.greaterThan(70);
  });

  it("derives time-series activity buckets from Dune SIM transaction history", () => {
    const latest = 1_780_000_000;
    const snapshot = {
      chains: "solana",
      transactions: [
        {
          blockTime: latest,
          rawTransaction: {
            blockTime: latest,
            meta: { err: null },
            transaction: {
              message: {
                accountKeys: ["owner", "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4"],
                instructions: [{ programIdIndex: 1 }],
              },
              signatures: ["bucket-recent"],
            },
          },
        },
        {
          blockTime: latest - 90 * 86_400,
          rawTransaction: {
            blockTime: latest - 90 * 86_400,
            meta: { err: { InstructionError: [0, "Custom"] } },
            transaction: {
              message: {
                accountKeys: ["owner", "KLend2g3kZPoRKe5WgAi6jtpjTTkpsxJmeQCn5xE6Q6"],
                instructions: [{ programIdIndex: 1 }],
              },
              signatures: ["bucket-mid"],
            },
          },
        },
        {
          blockTime: latest - 420 * 86_400,
          rawTransaction: {
            blockTime: latest - 420 * 86_400,
            meta: { err: null },
            transaction: {
              message: {
                accountKeys: ["owner", "whirLbMiicVdio4qvUfM5KAg6Ct4cVZaPV9XwFQ4Yuc"],
                instructions: [{ programIdIndex: 1 }],
              },
              signatures: ["bucket-old"],
            },
          },
        },
      ],
    };
    const diagnostics = DuneSimAdapter.walletDiagnostics(snapshot);
    const evidence = DuneSimAdapter.normalizeWalletSnapshot(snapshot);

    expect(diagnostics.timeSeries["0_30d"].transactions).to.equal(1);
    expect(diagnostics.timeSeries["31_180d"].failed_transactions).to.equal(1);
    expect(diagnostics.timeSeries["365d_plus"].protocol_interactions).to.equal(1);
    expect(evidence.scoringDepth?.time_series_activity).to.equal("live");
  });

  it("fails closed when Dune SIM transaction history is unavailable", async () => {
    const wallet = web3.Keypair.generate().publicKey;
    const snapshot = await DuneSimAdapter.fetchWalletSnapshot(wallet, {
      apiKey: "sim-key",
      fetchFn: async (url) => {
        if (url.includes("/transactions/")) {
          return {
            ok: false,
            status: 429,
            text: async () => "rate limited",
          };
        }

        return {
          ok: true,
          text: async () => JSON.stringify({
            balances: [{ chain: "solana", address: "native", value_usd: 1000, symbol: "SOL" }],
          }),
        };
      },
    });
    const evidence = DuneSimAdapter.normalizeWalletSnapshot(snapshot);

    expect(snapshot.transactionFetchFailed).to.equal(true);
    expect(snapshot.transactionErrors?.[0]).to.include("429");
    expect(evidence.riskPenalties?.map((penalty) => penalty.code))
      .to.include("dune_sim_transaction_history_unavailable");
  });

  it("fetches and normalizes Helius enhanced transaction semantics", async () => {
    const wallet = web3.Keypair.generate().publicKey;
    const calls: string[] = [];
    const snapshot = await HeliusAdapter.fetchWalletSnapshot(wallet, {
      apiKey: "helius-key",
      cluster: "mainnet-beta",
      limit: 2,
      pages: 2,
      fetchFn: async (url) => {
        calls.push(url);

        if (url.includes("before-signature=swap-failed")) {
          return {
            ok: true,
            text: async () => JSON.stringify([
              {
                type: "TRANSFER",
                source: "SYSTEM_PROGRAM",
                signature: "transfer-ok",
                timestamp: 1_772_496_000,
                nativeTransfers: [{ amount: 1000 }],
              },
            ]),
          };
        }

        return {
          ok: true,
          text: async () => JSON.stringify([
            {
              type: "SWAP",
              source: "JUPITER",
              signature: "swap-ok",
              timestamp: 1_735_689_600,
              tokenTransfers: [{ tokenAmount: 1 }],
            },
            {
              type: "SWAP",
              source: "JUPITER",
              signature: "swap-failed",
              timestamp: 1_767_225_600,
              transactionError: { error: "custom program error" },
            },
          ]),
        };
      },
    });
    const evidence = HeliusAdapter.normalizeWalletSnapshot(snapshot);
    const diagnostics = HeliusAdapter.walletDiagnostics(snapshot);

    expect(calls[0]).to.include("/v0/addresses/");
    expect(calls[0]).to.include("api-key=helius-key");
    expect(calls[1]).to.include("before-signature=swap-failed");
    expect(snapshot.transactions?.length).to.equal(3);
    expect(diagnostics.topTypes).to.include("swap");
    expect(diagnostics.topSources).to.include("jupiter");
    expect(diagnostics.swapCount).to.equal(2);
    expect(diagnostics.failedTransactionCount).to.equal(1);
    expect(evidence.features.protocol_quality).to.be.greaterThan(30);
    expect(evidence.dataSources[0]).to.deep.include({ name: "helius", version: "enhanced-transactions-v0" });
  });

  it("normalizes Solana RPC snapshots into native account evidence", () => {
    const currentBlockTime = 1_735_689_600;
    const evidence = SolanaRpcAdapter.normalizeSnapshot({
      lamports: 20 * web3.LAMPORTS_PER_SOL,
      signatureCount: 600,
      tokenAccountCount: 12,
      knownProgramInteractionCount: 8,
      firstSignatureBlockTime: currentBlockTime - 240 * 86_400,
      currentBlockTime,
    });

    expect(evidence.features.capital_depth).to.equal(70);
    expect(evidence.features.wallet_maturity).to.be.at.least(60);
    expect(evidence.features.protocol_quality).to.be.greaterThan(70);
    expect(evidence.riskPenalties).to.deep.equal([]);
  });

  it("normalizes Solana staking snapshots into current stake evidence", () => {
    const evidence = SolanaRpcAdapter.normalizeStakingSnapshot({
      currentEpoch: 800,
      stakeAccounts: [
        {
          pubkey: "stake-1",
          delegatedStakeLamports: 10 * web3.LAMPORTS_PER_SOL,
          activationEpoch: 500,
          deactivationEpoch: Number.MAX_SAFE_INTEGER,
          voter: "validator-a",
        },
        {
          pubkey: "stake-2",
          delegatedStakeLamports: 5 * web3.LAMPORTS_PER_SOL,
          activationEpoch: 700,
          deactivationEpoch: Number.MAX_SAFE_INTEGER,
          voter: "validator-b",
        },
      ],
    });

    expect(evidence.features.capital_depth).to.equal(70);
    expect(evidence.features.wallet_maturity).to.be.greaterThan(60);
    expect(evidence.features.protocol_quality).to.be.greaterThan(65);
    expect(evidence.scoringDepth?.staking_snapshot).to.equal("live");
  });

  it("normalizes Ori history into accountability evidence and penalties", () => {
    const evidence = OriHistoryAdapter.normalizeHistory({
      credential: {
        status: 0,
        positiveCount: { toNumber: () => 4 },
        negativeCount: { toNumber: () => 1 },
        slashCount: { toNumber: () => 1 },
      },
      nullifier: {
        slashCount: 1,
      },
      revocationCount: 0,
    });

    expect(evidence.oriHistory).to.deep.equal({
      cold_start: false,
      positive_count: 4,
      negative_count: 1,
      slash_count: 1,
      revocation_count: 0,
    });
    expect(evidence.features.ori_accountability).to.equal(34);
    expect(evidence.riskPenalties?.map((penalty) => penalty.code)).to.include("slash_history");
  });

  it("fetches Ori history snapshots from client account readers", async () => {
    const snapshot = await OriHistoryAdapter.fetchHistorySnapshot(
      {
        fetchCredential: async () => ({
          status: 0,
          positiveCount: 2,
          negativeCount: 1,
          slashCount: 0,
        }),
        fetchNullifier: async () => ({
          slashCount: 1,
        }),
        fetchProtocolStats: async () => ({
          positiveCount: 3,
          negativeCount: 1,
          slashCount: 1,
        }),
      },
      {
        credentialId: bytes32(1),
        scopeNullifier: bytes32(2),
        protocolId: bytes32(3),
      }
    );
    const evidence = OriHistoryAdapter.normalizeHistory(snapshot);

    expect(evidence.oriHistory?.positive_count).to.equal(3);
    expect(evidence.oriHistory?.slash_count).to.equal(1);
    expect(evidence.riskPenalties?.map((penalty) => penalty.code)).to.include("slash_history");
  });

  it("merges adapter evidence into a valid OARS report input", () => {
    const currentBlockTime = 1_735_689_600;
    const goldrush = GoldRushAdapter.normalizeWalletSnapshot({
      chainName: "solana-mainnet",
      balances: [
        { contractTickerSymbol: "SOL", quote: 25_000 },
        { contractTickerSymbol: "USDC", quote: 10_000 },
      ],
      transactionCount: 1_200,
      activeDays: 200,
      firstSeenAt: "2024-01-01T00:00:00Z",
      lastSeenAt: "2026-01-01T00:00:00Z",
      protocolInteractions: [
        { name: "staking", transactionCount: 30, qualityScore: 90 },
        { name: "governance", transactionCount: 4, qualityScore: 85 },
      ],
    });
    const rpc = SolanaRpcAdapter.normalizeSnapshot({
      lamports: 50 * web3.LAMPORTS_PER_SOL,
      signatureCount: 900,
      tokenAccountCount: 15,
      knownProgramInteractionCount: 10,
      firstSignatureBlockTime: currentBlockTime - 365 * 86_400,
      currentBlockTime,
    });
    const dune = DuneSimAdapter.normalizeWalletSnapshot({
      chains: "solana",
      balances: [
        { symbol: "SOL", valueUsd: 30_000 },
        { symbol: "USDC", valueUsd: 5_000 },
      ],
      transactions: [
        {
          blockTime: currentBlockTime - 300 * 86_400,
          rawTransaction: {
            meta: { err: null },
            transaction: {
              message: {
                accountKeys: ["owner", "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4"],
                instructions: [{ programIdIndex: 1 }],
              },
              signatures: ["merged-dune-tx"],
            },
          },
        },
      ],
    });
    const history = OriHistoryAdapter.normalizeHistory({
      credential: {
        status: 0,
        positiveCount: 6,
        negativeCount: 0,
        slashCount: 0,
      },
    });
    const merged = mergeAdapterEvidence([dune, goldrush, rpc, history]);
    const output = buildOarsReport({
      agentWallet: web3.Keypair.generate().publicKey,
      credentialNonce: bytes32(1),
      scopeHash: bytes32(2),
      mandateHash: bytes32(3),
      algorithmHash: bytes32(4),
      salt: bytes32(5),
      issuedAt: 1_700_000_000,
      expiresAt: 1_700_604_800,
      mandateContextMode: "private_disclosed",
      features: merged.features,
      riskPenalties: merged.riskPenalties,
      oriHistory: merged.oriHistory,
      dataSources: merged.dataSources,
      scoringDepth: merged.scoringDepth,
    });

    expect(validateOarsReport(output.report)).to.deep.equal([]);
    expect(output.report.features.capital_depth).to.be.greaterThan(70);
    expect(output.report.features.ori_accountability).to.be.greaterThan(50);
    expect(output.report.data_sources.map((source) => typeof source === "string" ? source : source.name))
      .to.include.members(["dune-sim", "goldrush", "solana-rpc", "ori-history"]);
    expect(output.report.scoring_depth?.time_series_activity).to.equal("live");
    expect(output.report.scoring_depth?.staking_history).to.equal("planned");
  });

  it("rejects invalid merged evidence weights and scores", () => {
    expect(() =>
      mergeAdapterEvidence([
        {
          features: { capital_depth: 50 },
          dataSources: ["test"],
          weight: 0,
        },
      ])
    ).to.throw("adapter evidence weight must be positive");

    expect(() =>
      mergeAdapterEvidence([
        {
          features: { capital_depth: 101 },
          dataSources: ["test"],
        },
      ])
    ).to.throw("features.capital_depth must be an integer from 0 to 100");
  });
});
