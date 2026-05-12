import { web3 } from "@coral-xyz/anchor";

import {
  Bytes32Input,
  OarsActivityTimeBucket,
  OarsActivityTimeBucketKey,
  OarsActivityTimeSeries,
  OarsDataSource,
  OarsFeatureKey,
  OarsHistorySummary,
  OarsPenaltyItem,
  OarsScoringDepth,
  PublicKeyInput,
} from "./types";
import { OarsScoringFeaturesInput } from "./scoring";
import type { OriClient } from "./client";

type FeatureInput = Partial<OarsScoringFeaturesInput>;
const TOKEN_PROGRAM_ID = new web3.PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
const STAKE_PROGRAM_ID = new web3.PublicKey("Stake11111111111111111111111111111111111111");
const STAKE_AUTHORIZED_STAKER_OFFSET = 12;
const STAKE_AUTHORIZED_WITHDRAWER_OFFSET = 44;

export interface AdapterEvidence {
  features: FeatureInput;
  riskPenalties?: OarsPenaltyItem[];
  dataSources: Array<string | OarsDataSource>;
  oriHistory?: Partial<OarsHistorySummary>;
  scoringDepth?: Partial<OarsScoringDepth>;
  weight?: number;
}

export interface MergedAdapterEvidence {
  features: OarsScoringFeaturesInput;
  riskPenalties: OarsPenaltyItem[];
  dataSources: Array<string | OarsDataSource>;
  oriHistory?: Partial<OarsHistorySummary>;
  scoringDepth: OarsScoringDepth;
}

export interface GoldRushTokenBalanceSnapshot {
  balance?: string | number;
  quote?: string | number | null;
  contractTickerSymbol?: string;
  contract_ticker_symbol?: string;
  contractDecimals?: number;
  contract_decimals?: number;
  spam?: boolean;
  is_spam?: boolean;
  type?: string;
}

export interface GoldRushProtocolInteractionSnapshot {
  name: string;
  transactionCount?: number;
  qualityScore?: number;
  suspicious?: boolean;
}

export interface GoldRushTransactionSnapshot {
  blockSignedAt?: string | number | Date;
  block_signed_at?: string | number | Date;
  txHash?: string;
  tx_hash?: string;
  successful?: boolean;
  fromAddress?: string;
  from_address?: string;
  fromAddressLabel?: string;
  from_address_label?: string;
  toAddress?: string;
  to_address?: string;
  toAddressLabel?: string;
  to_address_label?: string;
  valueQuote?: string | number | null;
  value_quote?: string | number | null;
}

export interface GoldRushTransactionSummarySnapshot {
  totalCount?: number;
  total_count?: number;
  transferCount?: number;
  transfer_count?: number;
  earliestTransaction?: GoldRushTransactionSnapshot;
  earliest_transaction?: GoldRushTransactionSnapshot;
  latestTransaction?: GoldRushTransactionSnapshot;
  latest_transaction?: GoldRushTransactionSnapshot;
}

export interface GoldRushWalletSnapshot {
  chainName?: string;
  balances?: GoldRushTokenBalanceSnapshot[];
  transactions?: GoldRushTransactionSnapshot[];
  transactionSummary?: GoldRushTransactionSummarySnapshot;
  transactionCount?: number;
  activeDays?: number;
  firstSeenAt?: string | number | Date;
  lastSeenAt?: string | number | Date;
  protocolInteractions?: GoldRushProtocolInteractionSnapshot[];
  suspiciousInteractionCount?: number;
  transactionFetchFailed?: boolean;
  transactionHistoryStatus?: "live_rows" | "summary_only" | "unavailable" | "disabled";
  transactionHistoryErrors?: string[];
}

export interface GoldRushFetchOptions {
  apiKey: string;
  chainName?: string;
  baseUrl?: string;
  quoteCurrency?: string;
  includeTransactions?: boolean;
  fetchFn?: HttpFetch;
}

export interface DuneSimBalanceSnapshot {
  chain?: string;
  address?: string;
  amount?: string | number;
  balance?: string | number;
  raw_balance?: string | number;
  rawBalance?: string | number;
  value_usd?: string | number | null;
  valueUsd?: string | number | null;
  program_id?: string | null;
  programId?: string | null;
  decimals?: number;
  name?: string | null;
  symbol?: string | null;
  price_usd?: string | number | null;
  priceUsd?: string | number | null;
  liquidity_usd?: string | number | null;
  liquidityUsd?: string | number | null;
}

export interface DuneSimTransactionSnapshot {
  address?: string;
  block_slot?: number;
  blockSlot?: number;
  block_time?: string | number | Date;
  blockTime?: string | number | Date;
  chain?: string;
  raw_transaction?: unknown;
  rawTransaction?: unknown;
}

export interface DuneSimWalletSnapshot {
  walletAddress?: string;
  wallet_address?: string;
  chains?: string;
  balances?: DuneSimBalanceSnapshot[];
  transactions?: DuneSimTransactionSnapshot[];
  balanceFetchFailed?: boolean;
  transactionFetchFailed?: boolean;
  balanceErrors?: string[];
  transactionErrors?: string[];
  nextBalanceOffset?: string | null;
  nextTransactionOffset?: string | null;
}

export interface DuneSimWalletDiagnostics {
  transactionCount: number;
  timestampCount: number;
  activeDays: number;
  queryWindow: string;
  failedTransactionCount: number;
  failedTransactionRatioBps: number;
  protocolInteractionCount: number;
  timeSeries: OarsActivityTimeSeries;
}

export interface DuneSimFetchOptions {
  apiKey: string;
  baseUrl?: string;
  chains?: string;
  balanceLimit?: number;
  transactionLimit?: number;
  transactionPages?: number;
  transactionOffset?: string;
  includeBalances?: boolean;
  includeTransactions?: boolean;
  fetchFn?: HttpFetch;
}

export interface HeliusTransactionSnapshot {
  description?: string;
  type?: string;
  source?: string;
  fee?: number;
  feePayer?: string;
  feePayerAddress?: string;
  signature?: string;
  slot?: number;
  timestamp?: number;
  transactionError?: unknown;
  nativeTransfers?: unknown[];
  tokenTransfers?: unknown[];
  events?: Record<string, unknown>;
}

export interface HeliusWalletSnapshot {
  cluster?: string;
  transactions?: HeliusTransactionSnapshot[];
  transactionFetchFailed?: boolean;
  transactionErrors?: string[];
  nextBeforeSignature?: string | null;
}

export interface HeliusWalletDiagnostics {
  transactionCount: number;
  timestampCount: number;
  activeDays: number;
  queryWindow: string;
  failedTransactionCount: number;
  failedTransactionRatioBps: number;
  topTypes: string[];
  topSources: string[];
  swapCount: number;
  transferCount: number;
  nftCount: number;
  timeSeries: OarsActivityTimeSeries;
}

export interface HeliusFetchOptions {
  apiKey: string;
  baseUrl?: string;
  cluster?: "mainnet-beta" | "devnet";
  limit?: number;
  pages?: number;
  beforeSignature?: string;
  fetchFn?: HttpFetch;
}

export interface HttpResponseLike {
  ok?: boolean;
  status?: number;
  statusText?: string;
  text(): Promise<string>;
}

export type HttpFetch = (
  url: string,
  init: { headers: Record<string, string> }
) => Promise<HttpResponseLike>;

export interface SolanaRpcWalletSnapshot {
  lamports?: number;
  signatureCount?: number;
  tokenAccountCount?: number;
  knownProgramInteractionCount?: number;
  suspiciousProgramInteractionCount?: number;
  firstSignatureBlockTime?: number;
  currentBlockTime?: number;
}

export interface SolanaStakeAccountSnapshot {
  pubkey?: string;
  lamports?: number;
  state?: string;
  staker?: string;
  withdrawer?: string;
  voter?: string;
  delegatedStakeLamports?: number;
  activationEpoch?: number;
  deactivationEpoch?: number;
}

export interface SolanaStakingSnapshot {
  walletAddress?: string;
  stakeAccounts?: SolanaStakeAccountSnapshot[];
  currentEpoch?: number;
  fetchFailed?: boolean;
  errors?: string[];
}

export interface SolanaRpcFetchOptions {
  signatureLimit?: number;
  currentBlockTime?: number;
}

export interface SolanaStakingFetchOptions {
  currentEpoch?: number;
}

export interface OriCredentialSnapshot {
  status?: unknown;
  performanceCount?: unknown;
  positiveCount?: unknown;
  negativeCount?: unknown;
  slashCount?: unknown;
}

export interface OriNullifierSnapshot {
  credentialsActive?: unknown;
  slashCount?: unknown;
  reputationScore?: unknown;
}

export interface OriProtocolStatsSnapshot {
  positiveCount?: unknown;
  negativeCount?: unknown;
  slashCount?: unknown;
}

export interface OriHistorySnapshot {
  credential?: OriCredentialSnapshot;
  nullifier?: OriNullifierSnapshot;
  stats?: OriProtocolStatsSnapshot;
  revocationCount?: number;
}

export interface OriHistoryFetchOptions {
  credentialId?: Bytes32Input;
  scopeNullifier?: Bytes32Input;
  protocolId?: Bytes32Input;
}

export class GoldRushAdapter {
  static async fetchWalletSnapshot(
    wallet: PublicKeyInput,
    options: GoldRushFetchOptions
  ): Promise<GoldRushWalletSnapshot> {
    const owner = publicKey(wallet);
    const chainName = options.chainName ?? "solana-mainnet";
    const baseUrl = options.baseUrl ?? "https://api.covalenthq.com";
    const quoteCurrency = options.quoteCurrency ?? "USD";
    const fetchFn = options.fetchFn ?? (globalThis as unknown as { fetch?: HttpFetch }).fetch;

    if (!options.apiKey) {
      throw new Error("GoldRush API key is required");
    }

    if (!fetchFn) {
      throw new Error("global fetch is unavailable; provide GoldRushFetchOptions.fetchFn");
    }

    const authHeaders = {
      Authorization: `Bearer ${options.apiKey}`,
      Accept: "application/json",
    };
    const balances = await fetchGoldRushBalances({
      baseUrl,
      chainName,
      wallet: owner.toBase58(),
      quoteCurrency,
      fetchFn,
      headers: authHeaders,
    });

    if (options.includeTransactions === false) {
      return {
        ...balances,
        transactionHistoryStatus: "disabled",
      };
    }

    const [earliestTransactions, recentTransactions] = await Promise.all([
      fetchOptionalWithError(() => fetchGoldRushTransactions({
        baseUrl,
        chainName,
        wallet: owner.toBase58(),
        quoteCurrency,
        page: 0,
        fetchFn,
        headers: authHeaders,
      })),
      fetchOptionalWithError(() => fetchGoldRushTransactions({
        baseUrl,
        chainName,
        wallet: owner.toBase58(),
        quoteCurrency,
        fetchFn,
        headers: authHeaders,
      })),
    ]);
    const transactions = dedupeTransactions([
      ...(earliestTransactions.value ?? []),
      ...(recentTransactions.value ?? []),
    ]);
    const transactionErrors = [
      earliestTransactions.error,
      recentTransactions.error,
    ].filter((error): error is string => Boolean(error));
    const summary = transactions.length === 0
      ? await fetchOptionalWithError(() => fetchGoldRushTransactionSummary({
        baseUrl,
        chainName,
        wallet: owner.toBase58(),
        quoteCurrency,
        fetchFn,
        headers: authHeaders,
      }))
      : { value: undefined, error: undefined };
    const transactionSummary = summary.value;
    const transactionHistoryStatus = transactions.length > 0
      ? "live_rows"
      : transactionSummary
        ? "summary_only"
        : "unavailable";

    return {
      ...balances,
      transactions,
      transactionSummary,
      transactionCount: balances.transactionCount ?? transactionCountFromSummary(transactionSummary) ?? transactions.length,
      transactionFetchFailed: transactionHistoryStatus === "unavailable",
      transactionHistoryStatus,
      transactionHistoryErrors: [
        ...transactionErrors,
        ...(summary.error ? [summary.error] : []),
      ],
    };
  }

  static normalizeWalletSnapshot(snapshot: GoldRushWalletSnapshot): AdapterEvidence {
    const balances = snapshot.balances ?? [];
    const transactions = snapshot.transactions ?? [];
    const usefulBalances = balances.filter((item) => !item.spam && numeric(item.quote) > 0);
    const portfolioValueUsd = usefulBalances.reduce((sum, item) => sum + numeric(item.quote), 0);
    const stableValueUsd = usefulBalances
      .filter((item) => isStableTicker(ticker(item)))
      .reduce((sum, item) => sum + numeric(item.quote), 0);
    const transactionTimes = transactions
      .map(transactionTime)
      .filter((time): time is number => time !== undefined);
    const summaryTimes = transactionSummaryTimes(snapshot.transactionSummary);
    const allKnownTransactionTimes = [...transactionTimes, ...summaryTimes];
    const firstSeen = unixSeconds(snapshot.firstSeenAt) ??
      (allKnownTransactionTimes.length > 0 ? Math.min(...allKnownTransactionTimes) : undefined);
    const lastSeen = unixSeconds(snapshot.lastSeenAt) ??
      (allKnownTransactionTimes.length > 0 ? Math.max(...allKnownTransactionTimes) : undefined) ??
      Math.floor(Date.now() / 1000);
    const ageDays = firstSeen === undefined ? 0 : Math.max(0, Math.floor((lastSeen - firstSeen) / 86_400));
    const transactionCount =
      snapshot.transactionCount ??
      transactionCountFromSummary(snapshot.transactionSummary) ??
      uniqueTransactionCount(transactions);
    const activeDays =
      snapshot.activeDays ??
      (transactions.length > 0
        ? uniqueActiveDays(transactions)
        : estimateActiveDaysFromSummary(transactionCount, ageDays));
    const interactions = snapshot.protocolInteractions ?? protocolInteractionsFromTransactions(transactions);
    const failedTransactionCount = transactions.filter((transaction) => transaction.successful === false).length;
    const suspiciousCount =
      snapshot.suspiciousInteractionCount ??
      interactions.filter((interaction) => interaction.suspicious).length +
      (failedTransactionCount >= 5 ? 1 : 0);

    return {
      features: {
        capital_depth: clampScore(
          portfolioValueScore(portfolioValueUsd) +
          Math.min(10, usefulBalances.length * 2) +
          Math.min(10, Math.floor(stableValueUsd / 1_000))
        ),
        wallet_maturity: clampScore(
          Math.floor(Math.min(60, ageDays / 6)) +
          Math.floor(Math.min(30, activeDays / 3)) +
          Math.floor(Math.min(10, transactionCount / 100))
        ),
        activity_consistency: activityConsistencyScore(ageDays, activeDays, transactionCount),
        protocol_quality: protocolQualityScore(interactions, suspiciousCount),
      },
      riskPenalties: goldRushPenalties(
        balances,
        suspiciousCount,
        Boolean(snapshot.transactionFetchFailed),
        failedTransactionCount
      ),
      dataSources: [
        {
          name: "goldrush",
          version: "foundational-api",
          cluster: snapshot.chainName ?? "solana-mainnet",
          query_window: ageDays > 0 ? `${ageDays}d` : "unknown",
        },
      ],
    };
  }
}

export class DuneSimAdapter {
  static async fetchWalletSnapshot(
    wallet: PublicKeyInput,
    options: DuneSimFetchOptions
  ): Promise<DuneSimWalletSnapshot> {
    const owner = publicKey(wallet);
    const baseUrl = options.baseUrl ?? "https://api.sim.dune.com";
    const chains = options.chains ?? "solana";
    const balanceLimit = options.balanceLimit ?? 1000;
    const transactionLimit = options.transactionLimit ?? 1000;
    const transactionPages = options.transactionPages ?? 3;
    const fetchFn = options.fetchFn ?? (globalThis as unknown as { fetch?: HttpFetch }).fetch;

    if (!options.apiKey) {
      throw new Error("Dune SIM API key is required");
    }

    if (!fetchFn) {
      throw new Error("global fetch is unavailable; provide DuneSimFetchOptions.fetchFn");
    }

    const headers = {
      "X-Sim-Api-Key": options.apiKey,
      Accept: "application/json",
    };
    const [balances, transactions] = await Promise.all([
      options.includeBalances === false
        ? Promise.resolve({ value: undefined, error: undefined })
        : fetchOptionalWithError(() => fetchDuneSimBalances({
          baseUrl,
          wallet: owner.toBase58(),
          chains,
          limit: balanceLimit,
          fetchFn,
          headers,
        })),
      options.includeTransactions === false
        ? Promise.resolve({ value: undefined, error: undefined })
        : fetchOptionalWithError(() => fetchDuneSimTransactionPages({
          baseUrl,
          wallet: owner.toBase58(),
          limit: transactionLimit,
          pages: transactionPages,
          offset: options.transactionOffset,
          fetchFn,
          headers,
        })),
    ]);

    return {
      walletAddress: owner.toBase58(),
      chains,
      balances: balances.value?.balances ?? [],
      transactions: transactions.value?.transactions ?? [],
      balanceFetchFailed: options.includeBalances !== false && !balances.value,
      transactionFetchFailed: options.includeTransactions !== false &&
        (!transactions.value ||
          ((transactions.value.transactions?.length ?? 0) === 0 && (transactions.value.errors?.length ?? 0) > 0)),
      balanceErrors: balances.error ? [balances.error] : [],
      transactionErrors: [
        ...(transactions.value?.errors ?? []),
        ...(transactions.error ? [transactions.error] : []),
      ],
      nextBalanceOffset: balances.value?.nextOffset,
      nextTransactionOffset: transactions.value?.nextOffset,
    };
  }

  static normalizeWalletSnapshot(snapshot: DuneSimWalletSnapshot): AdapterEvidence {
    const balances = snapshot.balances ?? [];
    const transactions = snapshot.transactions ?? [];
    const usefulBalances = balances.filter((item) => duneBalanceValueUsd(item) > 0);
    const portfolioValueUsd = usefulBalances.reduce((sum, item) => sum + duneBalanceValueUsd(item), 0);
    const stableValueUsd = usefulBalances
      .filter((item) => isStableTicker((item.symbol ?? "").toUpperCase()))
      .reduce((sum, item) => sum + duneBalanceValueUsd(item), 0);
    const transactionTimes = transactions
      .map(duneTransactionTime)
      .filter((time): time is number => time !== undefined);
    const firstSeen = transactionTimes.length > 0 ? Math.min(...transactionTimes) : undefined;
    const lastSeen = transactionTimes.length > 0 ? Math.max(...transactionTimes) : Math.floor(Date.now() / 1000);
    const ageDays = firstSeen === undefined ? 0 : Math.max(0, Math.floor((lastSeen - firstSeen) / 86_400));
    const transactionCount = uniqueDuneTransactionCount(transactions);
    const activeDays = uniqueDuneActiveDays(transactions);
    const interactions = protocolInteractionsFromDuneTransactions(transactions);
    const failedTransactionCount = transactions.filter(duneTransactionFailed).length;
    const suspiciousCount = hasDuneFailedTransactionPattern(failedTransactionCount, transactionCount) ? 1 : 0;

    return {
      features: {
        capital_depth: clampScore(
          portfolioValueScore(portfolioValueUsd) +
          Math.min(10, usefulBalances.length * 2) +
          Math.min(10, Math.floor(stableValueUsd / 1_000))
        ),
        wallet_maturity: clampScore(
          Math.floor(Math.min(60, ageDays / 6)) +
          Math.floor(Math.min(30, activeDays / 3)) +
          Math.floor(Math.min(10, transactionCount / 100))
        ),
        activity_consistency: activityConsistencyScore(ageDays, activeDays, transactionCount),
        protocol_quality: protocolQualityScore(interactions, suspiciousCount),
      },
      riskPenalties: duneSimPenalties(
        Boolean(snapshot.balanceFetchFailed),
        Boolean(snapshot.transactionFetchFailed),
        failedTransactionCount,
        transactionCount
      ),
      dataSources: [
        {
          name: "dune-sim",
          version: "svm-beta",
          cluster: snapshot.chains ?? "solana",
          query_window: ageDays > 0 ? `${ageDays}d` : "unknown",
        },
      ],
      scoringDepth: {
        time_series_activity: transactionTimes.length > 0
          ? transactionTimes.length === transactionCount ? "live" : "partial"
          : "missing",
      },
    };
  }

  static walletDiagnostics(snapshot: DuneSimWalletSnapshot): DuneSimWalletDiagnostics {
    const transactions = snapshot.transactions ?? [];
    const transactionTimes = transactions
      .map(duneTransactionTime)
      .filter((time): time is number => time !== undefined);
    const firstSeen = transactionTimes.length > 0 ? Math.min(...transactionTimes) : undefined;
    const lastSeen = transactionTimes.length > 0 ? Math.max(...transactionTimes) : Math.floor(Date.now() / 1000);
    const ageDays = firstSeen === undefined ? 0 : Math.max(0, Math.floor((lastSeen - firstSeen) / 86_400));
    const transactionCount = uniqueDuneTransactionCount(transactions);
    const failedTransactionCount = transactions.filter(duneTransactionFailed).length;
    const timeSeries = buildActivityTimeSeries(
      transactions,
      duneTransactionTime,
      duneTransactionFailed,
      duneTransactionProgramNames
    );

    return {
      transactionCount,
      timestampCount: transactionTimes.length,
      activeDays: uniqueDuneActiveDays(transactions),
      queryWindow: ageDays > 0 ? `${ageDays}d` : "unknown",
      failedTransactionCount,
      failedTransactionRatioBps: transactionCount > 0
        ? Math.round((failedTransactionCount / transactionCount) * 10_000)
        : 0,
      protocolInteractionCount: protocolInteractionsFromDuneTransactions(transactions).length,
      timeSeries,
    };
  }
}

export class HeliusAdapter {
  static async fetchWalletSnapshot(
    wallet: PublicKeyInput,
    options: HeliusFetchOptions
  ): Promise<HeliusWalletSnapshot> {
    const owner = publicKey(wallet);
    const cluster = options.cluster ?? "mainnet-beta";
    const baseUrl = options.baseUrl ?? (cluster === "devnet"
      ? "https://api-devnet.helius-rpc.com"
      : "https://api-mainnet.helius-rpc.com");
    const limit = options.limit ?? 100;
    const pages = options.pages ?? 2;
    const fetchFn = options.fetchFn ?? (globalThis as unknown as { fetch?: HttpFetch }).fetch;

    if (!options.apiKey) {
      throw new Error("Helius API key is required");
    }

    if (!fetchFn) {
      throw new Error("global fetch is unavailable; provide HeliusFetchOptions.fetchFn");
    }

    const result = await fetchHeliusTransactionPages({
      baseUrl,
      wallet: owner.toBase58(),
      apiKey: options.apiKey,
      limit,
      pages,
      beforeSignature: options.beforeSignature,
      fetchFn,
    });

    return {
      cluster,
      transactions: result.transactions,
      transactionFetchFailed: result.transactions.length === 0 && result.errors.length > 0,
      transactionErrors: result.errors,
      nextBeforeSignature: result.nextBeforeSignature,
    };
  }

  static normalizeWalletSnapshot(snapshot: HeliusWalletSnapshot): AdapterEvidence {
    const transactions = snapshot.transactions ?? [];
    const diagnostics = HeliusAdapter.walletDiagnostics(snapshot);
    const interactions = protocolInteractionsFromHeliusTransactions(transactions);
    const suspiciousCount = diagnostics.failedTransactionRatioBps >= 3000 ? 1 : 0;

    return {
      features: {
        activity_consistency: activityConsistencyScore(
          diagnostics.queryWindow === "unknown" ? 0 : Number(diagnostics.queryWindow.replace(/d$/, "")),
          diagnostics.activeDays,
          diagnostics.transactionCount
        ),
        protocol_quality: protocolQualityScore(interactions, suspiciousCount),
      },
      riskPenalties: heliusPenalties(
        Boolean(snapshot.transactionFetchFailed),
        diagnostics.failedTransactionCount,
        diagnostics.transactionCount
      ),
      dataSources: [
        {
          name: "helius",
          version: "enhanced-transactions-v0",
          cluster: snapshot.cluster ?? "mainnet-beta",
          query_window: diagnostics.queryWindow,
        },
      ],
      scoringDepth: {
        time_series_activity: diagnostics.timestampCount > 0
          ? diagnostics.timestampCount === diagnostics.transactionCount ? "live" : "partial"
          : "missing",
      },
      weight: 0.7,
    };
  }

  static walletDiagnostics(snapshot: HeliusWalletSnapshot): HeliusWalletDiagnostics {
    const transactions = snapshot.transactions ?? [];
    const transactionTimes = transactions
      .map(heliusTransactionTime)
      .filter((time): time is number => time !== undefined);
    const firstSeen = transactionTimes.length > 0 ? Math.min(...transactionTimes) : undefined;
    const lastSeen = transactionTimes.length > 0 ? Math.max(...transactionTimes) : Math.floor(Date.now() / 1000);
    const ageDays = firstSeen === undefined ? 0 : Math.max(0, Math.floor((lastSeen - firstSeen) / 86_400));
    const failedTransactionCount = transactions.filter(heliusTransactionFailed).length;
    const typeCounts = countStrings(transactions.map((transaction) => transaction.type));
    const sourceCounts = countStrings(transactions.map((transaction) => transaction.source));
    const timeSeries = buildActivityTimeSeries(
      transactions,
      heliusTransactionTime,
      heliusTransactionFailed,
      (transaction) => {
        const source = cleanProtocolName(transaction.source);
        const type = cleanProtocolName(transaction.type);
        return [source, type].filter((item): item is string => Boolean(item));
      }
    );

    return {
      transactionCount: uniqueHeliusTransactionCount(transactions),
      timestampCount: transactionTimes.length,
      activeDays: uniqueHeliusActiveDays(transactions),
      queryWindow: ageDays > 0 ? `${ageDays}d` : "unknown",
      failedTransactionCount,
      failedTransactionRatioBps: transactions.length > 0
        ? Math.round((failedTransactionCount / transactions.length) * 10_000)
        : 0,
      topTypes: topCountKeys(typeCounts, 5),
      topSources: topCountKeys(sourceCounts, 5),
      swapCount: typeCountMatching(typeCounts, /swap/i),
      transferCount: typeCountMatching(typeCounts, /transfer/i),
      nftCount: typeCountMatching(typeCounts, /nft|compressed/i),
      timeSeries,
    };
  }
}

export class SolanaRpcAdapter {
  static normalizeSnapshot(snapshot: SolanaRpcWalletSnapshot): AdapterEvidence {
    const currentBlockTime = snapshot.currentBlockTime ?? Math.floor(Date.now() / 1000);
    const ageDays = snapshot.firstSignatureBlockTime === undefined
      ? 0
      : Math.max(0, Math.floor((currentBlockTime - snapshot.firstSignatureBlockTime) / 86_400));
    const signatureCount = snapshot.signatureCount ?? 0;
    const tokenAccountCount = snapshot.tokenAccountCount ?? 0;
    const suspiciousCount = snapshot.suspiciousProgramInteractionCount ?? 0;

    return {
      features: {
        capital_depth: nativeSolDepthScore(snapshot.lamports ?? 0),
        wallet_maturity: clampScore(
          Math.floor(Math.min(70, ageDays / 5)) +
          Math.floor(Math.min(30, signatureCount / 50))
        ),
        activity_consistency: activityConsistencyScore(ageDays, Math.min(ageDays, signatureCount), signatureCount),
        protocol_quality: clampScore(
          35 +
          Math.min(35, (snapshot.knownProgramInteractionCount ?? 0) * 5) +
          Math.min(15, tokenAccountCount) -
          suspiciousCount * 15
        ),
      },
      riskPenalties: suspiciousCount > 0
        ? [{ code: "exploit_linked_or_suspicious_program_interactions", value: Math.min(30, suspiciousCount * 10) }]
        : [],
      dataSources: [
        {
          name: "solana-rpc",
          version: "web3.js",
          cluster: "localnet-or-configured-rpc",
          query_window: ageDays > 0 ? `${ageDays}d` : "unknown",
        },
      ],
    };
  }

  static async fetchWalletSnapshot(
    connection: Pick<web3.Connection, "getBalance" | "getSignaturesForAddress" | "getParsedTokenAccountsByOwner">,
    wallet: PublicKeyInput,
    options: SolanaRpcFetchOptions = {}
  ): Promise<SolanaRpcWalletSnapshot> {
    const owner = publicKey(wallet);
    const signatureLimit = options.signatureLimit ?? 1000;
    const [lamports, signatures, tokenAccounts] = await Promise.all([
      connection.getBalance(owner),
      connection.getSignaturesForAddress(owner, { limit: signatureLimit }),
      connection.getParsedTokenAccountsByOwner(owner, { programId: TOKEN_PROGRAM_ID }),
    ]);
    const blockTimes = signatures
      .map((signature) => signature.blockTime)
      .filter((blockTime): blockTime is number => typeof blockTime === "number");

    return {
      lamports,
      signatureCount: signatures.length,
      tokenAccountCount: tokenAccounts.value.length,
      firstSignatureBlockTime: blockTimes.length > 0 ? Math.min(...blockTimes) : undefined,
      currentBlockTime: options.currentBlockTime,
    };
  }

  static normalizeStakingSnapshot(snapshot: SolanaStakingSnapshot): AdapterEvidence {
    const stakeAccounts = snapshot.stakeAccounts ?? [];
    const activeStakeAccounts = stakeAccounts.filter((account) => activeStakeLamports(account) > 0);
    const totalDelegatedStakeLamports = activeStakeAccounts
      .reduce((sum, account) => sum + activeStakeLamports(account), 0);
    const validatorDiversity = new Set(activeStakeAccounts.map((account) => account.voter).filter(Boolean)).size;
    const currentEpoch = snapshot.currentEpoch ?? 0;
    const activationEpochs = activeStakeAccounts
      .map((account) => account.activationEpoch)
      .filter((epoch): epoch is number => typeof epoch === "number" && Number.isSafeInteger(epoch) && epoch >= 0);
    const oldestStakeAgeEpochs = activationEpochs.length > 0 && currentEpoch > 0
      ? Math.max(0, currentEpoch - Math.min(...activationEpochs))
      : 0;
    const inactiveOrChurnedCount = stakeAccounts.filter((account) => {
      const deactivationEpoch = account.deactivationEpoch;
      return Number.isSafeInteger(deactivationEpoch) && deactivationEpoch !== undefined && deactivationEpoch < Number.MAX_SAFE_INTEGER;
    }).length;
    const fetchFailed = Boolean(snapshot.fetchFailed);

    return {
      features: {
        capital_depth: nativeSolDepthScore(totalDelegatedStakeLamports),
        wallet_maturity: clampScore(
          Math.min(55, oldestStakeAgeEpochs * 2) +
          Math.min(25, activeStakeAccounts.length * 8) +
          Math.min(20, validatorDiversity * 6)
        ),
        protocol_quality: clampScore(
          activeStakeAccounts.length === 0
            ? 30
            : 60 + Math.min(25, validatorDiversity * 5) - Math.min(25, inactiveOrChurnedCount * 5)
        ),
      },
      riskPenalties: fetchFailed
        ? [{ code: "staking_snapshot_unavailable", value: 3 }]
        : [],
      dataSources: [
        {
          name: "solana-staking-snapshot",
          version: "stake-program-parsed",
          cluster: "localnet-or-configured-rpc",
          query_window: "current",
        },
      ],
      scoringDepth: {
        staking_snapshot: fetchFailed ? "unavailable" : activeStakeAccounts.length > 0 ? "live" : "missing",
      },
      weight: activeStakeAccounts.length > 0 ? 0.6 : 0.25,
    };
  }

  static async fetchStakingSnapshot(
    connection: Pick<web3.Connection, "getParsedProgramAccounts" | "getEpochInfo">,
    wallet: PublicKeyInput,
    options: SolanaStakingFetchOptions = {}
  ): Promise<SolanaStakingSnapshot> {
    const owner = publicKey(wallet);
    try {
      const [epochInfo, stakerAccounts, withdrawerAccounts] = await Promise.all([
        options.currentEpoch === undefined ? connection.getEpochInfo() : Promise.resolve({ epoch: options.currentEpoch }),
        connection.getParsedProgramAccounts(STAKE_PROGRAM_ID, {
          filters: [{ memcmp: { offset: STAKE_AUTHORIZED_STAKER_OFFSET, bytes: owner.toBase58() } }],
        }),
        connection.getParsedProgramAccounts(STAKE_PROGRAM_ID, {
          filters: [{ memcmp: { offset: STAKE_AUTHORIZED_WITHDRAWER_OFFSET, bytes: owner.toBase58() } }],
        }),
      ]);
      const byPubkey = new Map<string, SolanaStakeAccountSnapshot>();
      for (const account of [...stakerAccounts, ...withdrawerAccounts]) {
        const pubkey = account.pubkey.toBase58();
        byPubkey.set(pubkey, parsedStakeAccountSnapshot(pubkey, account.account));
      }

      return {
        walletAddress: owner.toBase58(),
        currentEpoch: epochInfo.epoch,
        stakeAccounts: Array.from(byPubkey.values()),
      };
    } catch (error) {
      return {
        walletAddress: owner.toBase58(),
        currentEpoch: options.currentEpoch,
        stakeAccounts: [],
        fetchFailed: true,
        errors: [error instanceof Error ? error.message : String(error)],
      };
    }
  }
}

export class OriHistoryAdapter {
  static async fetchHistorySnapshot(
    client: Pick<OriClient, "fetchCredential" | "fetchNullifier" | "fetchProtocolStats">,
    options: OriHistoryFetchOptions
  ): Promise<OriHistorySnapshot> {
    const [credential, nullifier, stats] = await Promise.all([
      options.credentialId ? fetchOptional(() => client.fetchCredential(options.credentialId!)) : undefined,
      options.scopeNullifier ? fetchOptional(() => client.fetchNullifier(options.scopeNullifier!)) : undefined,
      options.protocolId && options.credentialId
        ? fetchOptional(() => client.fetchProtocolStats(options.protocolId!, options.credentialId!))
        : undefined,
    ]);

    return {
      ...(credential ? { credential: credential as OriCredentialSnapshot } : {}),
      ...(nullifier ? { nullifier: nullifier as OriNullifierSnapshot } : {}),
      ...(stats ? { stats: stats as OriProtocolStatsSnapshot } : {}),
    };
  }

  static normalizeHistory(snapshot: OriHistorySnapshot): AdapterEvidence {
    const credential = snapshot.credential;
    const stats = snapshot.stats;
    const nullifier = snapshot.nullifier;
    const positiveCount = numeric(stats?.positiveCount ?? credential?.positiveCount);
    const negativeCount = numeric(stats?.negativeCount ?? credential?.negativeCount);
    const credentialSlashCount = numeric(credential?.slashCount);
    const statsSlashCount = numeric(stats?.slashCount);
    const nullifierSlashCount = numeric(nullifier?.slashCount);
    const slashCount = Math.max(credentialSlashCount, statsSlashCount, nullifierSlashCount);
    const revocationCount = snapshot.revocationCount ?? (numeric(credential?.status) === 1 ? 1 : 0);
    const coldStart = positiveCount + negativeCount + slashCount + revocationCount === 0;
    const status = numeric(credential?.status);
    const oriAccountability = clampScore(
      50 + positiveCount * 3 - negativeCount * 8 - slashCount * 20 - revocationCount * 5
    );
    const penalties = oriHistoryPenalties(negativeCount, slashCount, revocationCount, status);

    return {
      features: {
        ori_accountability: oriAccountability,
      },
      riskPenalties: penalties,
      oriHistory: {
        cold_start: coldStart,
        positive_count: positiveCount,
        negative_count: negativeCount,
        slash_count: slashCount,
        revocation_count: revocationCount,
      },
      dataSources: [
        {
          name: "ori-history",
          version: "v0",
          cluster: "localnet-or-configured-rpc",
          query_window: "all",
        },
      ],
    };
  }
}

export function mergeAdapterEvidence(parts: AdapterEvidence[]): MergedAdapterEvidence {
  const totals = new Map<OarsFeatureKey, number>();
  const weights = new Map<OarsFeatureKey, number>();
  const riskPenalties = new Map<string, number>();
  const dataSources: Array<string | OarsDataSource> = [];
  let oriHistory: Partial<OarsHistorySummary> | undefined;
  let scoringDepth: OarsScoringDepth = defaultScoringDepth();

  for (const part of parts) {
    const weight = part.weight ?? 1;
    if (weight <= 0) {
      throw new Error("adapter evidence weight must be positive");
    }

    for (const [key, value] of Object.entries(part.features) as Array<[OarsFeatureKey, number | undefined]>) {
      if (value === undefined) {
        continue;
      }
      assertScore(value, `features.${key}`);
      totals.set(key, (totals.get(key) ?? 0) + value * weight);
      weights.set(key, (weights.get(key) ?? 0) + weight);
    }

    for (const penalty of part.riskPenalties ?? []) {
      if (!penalty.code) {
        throw new Error("risk penalty code must be a non-empty string");
      }
      assertScore(penalty.value, `risk penalty ${penalty.code}`);
      riskPenalties.set(penalty.code, Math.min(100, (riskPenalties.get(penalty.code) ?? 0) + penalty.value));
    }

    dataSources.push(...part.dataSources);

    if (part.oriHistory) {
      oriHistory = mergeOriHistory(oriHistory, part.oriHistory);
    }

    scoringDepth = mergeScoringDepth(scoringDepth, part.scoringDepth);
  }

  return {
    features: {
      capital_depth: averageFeature(totals, weights, "capital_depth", 0),
      wallet_maturity: averageFeature(totals, weights, "wallet_maturity", 0),
      activity_consistency: averageFeature(totals, weights, "activity_consistency", 0),
      protocol_quality: averageFeature(totals, weights, "protocol_quality", 0),
      ...(weights.has("mandate_context")
        ? { mandate_context: averageFeature(totals, weights, "mandate_context", 0) }
        : {}),
      ...(weights.has("ori_accountability")
        ? { ori_accountability: averageFeature(totals, weights, "ori_accountability", 50) }
        : {}),
    },
    riskPenalties: Array.from(riskPenalties.entries())
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([code, value]) => ({ code, value })),
    dataSources,
    oriHistory,
    scoringDepth,
  };
}

function goldRushPenalties(
  balances: GoldRushTokenBalanceSnapshot[],
  suspiciousInteractionCount: number,
  transactionFetchFailed = false,
  failedTransactionCount = 0
): OarsPenaltyItem[] {
  const penalties: OarsPenaltyItem[] = [];
  const spamCount = balances.filter((item) => item.spam).length;

  if (spamCount >= 10) {
    penalties.push({ code: "data_quality_gap", value: Math.min(10, spamCount) });
  }

  if (suspiciousInteractionCount > 0) {
    penalties.push({
      code: "exploit_linked_interactions",
      value: Math.min(30, suspiciousInteractionCount * 10),
    });
  }

  if (transactionFetchFailed) {
    penalties.push({ code: "goldrush_transaction_history_unavailable", value: 5 });
  }

  if (failedTransactionCount >= 5) {
    penalties.push({
      code: "failed_transaction_pattern",
      value: Math.min(15, Math.floor(failedTransactionCount / 2)),
    });
  }

  return penalties;
}

function duneSimPenalties(
  balanceFetchFailed: boolean,
  transactionFetchFailed: boolean,
  failedTransactionCount: number,
  transactionCount: number
): OarsPenaltyItem[] {
  const penalties: OarsPenaltyItem[] = [];

  if (balanceFetchFailed) {
    penalties.push({ code: "dune_sim_balance_unavailable", value: 5 });
  }

  if (transactionFetchFailed) {
    penalties.push({ code: "dune_sim_transaction_history_unavailable", value: 10 });
  }

  if (hasDuneFailedTransactionPattern(failedTransactionCount, transactionCount)) {
    const failedRatio = failedTransactionCount / Math.max(1, transactionCount);
    penalties.push({
      code: "failed_transaction_pattern",
      value: Math.min(15, Math.max(5, Math.round(failedRatio * 50))),
    });
  }

  return penalties;
}

function heliusPenalties(
  transactionFetchFailed: boolean,
  failedTransactionCount: number,
  transactionCount: number
): OarsPenaltyItem[] {
  const penalties: OarsPenaltyItem[] = [];

  if (transactionFetchFailed) {
    penalties.push({ code: "helius_transaction_history_unavailable", value: 5 });
  }

  if (transactionCount > 0 && failedTransactionCount / transactionCount >= 0.3) {
    penalties.push({
      code: "semantic_failed_transaction_pattern",
      value: Math.min(12, Math.max(4, Math.round((failedTransactionCount / transactionCount) * 30))),
    });
  }

  return penalties;
}

function oriHistoryPenalties(
  negativeCount: number,
  slashCount: number,
  revocationCount: number,
  status: number
): OarsPenaltyItem[] {
  const penalties: OarsPenaltyItem[] = [];

  if (negativeCount > 0) {
    penalties.push({ code: "recent_negative_outcomes", value: Math.min(30, negativeCount * 6) });
  }

  if (slashCount > 0) {
    penalties.push({ code: "slash_history", value: Math.min(50, slashCount * 15) });
  }

  if (revocationCount >= 2) {
    penalties.push({ code: "revocation_churn", value: Math.min(20, revocationCount * 5) });
  }

  if (status === 2) {
    penalties.push({ code: "frozen_credential_history", value: 40 });
  }

  return penalties;
}

function portfolioValueScore(valueUsd: number): number {
  if (valueUsd <= 0) {
    return 0;
  }
  if (valueUsd < 100) {
    return 20;
  }
  if (valueUsd < 1_000) {
    return 40;
  }
  if (valueUsd < 10_000) {
    return 60;
  }
  if (valueUsd < 50_000) {
    return 75;
  }
  if (valueUsd < 250_000) {
    return 85;
  }
  return 95;
}

function nativeSolDepthScore(lamports: number): number {
  const sol = lamports / web3.LAMPORTS_PER_SOL;
  if (sol <= 0) {
    return 0;
  }
  if (sol < 0.1) {
    return 10;
  }
  if (sol < 1) {
    return 25;
  }
  if (sol < 10) {
    return 50;
  }
  if (sol < 100) {
    return 70;
  }
  return 85;
}

function activityConsistencyScore(ageDays: number, activeDays: number, transactionCount: number): number {
  if (ageDays <= 0 || transactionCount <= 0) {
    return 0;
  }

  const activeRatio = Math.min(1, activeDays / Math.max(1, ageDays));
  const cadenceScore = Math.min(35, Math.floor(transactionCount / Math.max(1, ageDays) * 10));
  return clampScore(Math.floor(activeRatio * 55) + cadenceScore + Math.min(10, Math.floor(activeDays / 30)));
}

function protocolQualityScore(
  interactions: GoldRushProtocolInteractionSnapshot[],
  suspiciousCount: number
): number {
  if (interactions.length === 0) {
    return suspiciousCount > 0 ? 10 : 30;
  }

  const weightedQuality = interactions.reduce((sum, interaction) => {
    const quality = interaction.qualityScore ?? (interaction.suspicious ? 10 : 60);
    const count = interaction.transactionCount ?? 1;
    return sum + quality * Math.max(1, count);
  }, 0);
  const totalWeight = interactions.reduce((sum, interaction) => sum + Math.max(1, interaction.transactionCount ?? 1), 0);

  return clampScore(Math.round(weightedQuality / totalWeight) - suspiciousCount * 20);
}

function protocolInteractionsFromTransactions(
  transactions: GoldRushTransactionSnapshot[]
): GoldRushProtocolInteractionSnapshot[] {
  const groups = new Map<string, { count: number; failed: number; qualityTotal: number }>();

  for (const transaction of transactions) {
    const protocol = protocolNameForTransaction(transaction);
    if (!protocol) {
      continue;
    }

    const quality = transaction.successful === false
      ? 15
      : protocolBaseQuality(protocol, hasProtocolLabel(transaction));
    const current = groups.get(protocol) ?? { count: 0, failed: 0, qualityTotal: 0 };
    current.count += 1;
    current.failed += transaction.successful === false ? 1 : 0;
    current.qualityTotal += quality;
    groups.set(protocol, current);
  }

  return Array.from(groups.entries())
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([name, group]) => ({
      name,
      transactionCount: group.count,
      qualityScore: clampScore(group.qualityTotal / Math.max(1, group.count)),
      suspicious: group.count >= 5 && group.failed / group.count > 0.25,
    }));
}

function protocolInteractionsFromDuneTransactions(
  transactions: DuneSimTransactionSnapshot[]
): GoldRushProtocolInteractionSnapshot[] {
  const groups = new Map<string, { count: number; failed: number; qualityTotal: number }>();

  for (const transaction of transactions) {
    const protocols = duneTransactionProgramNames(transaction);
    for (const protocol of protocols) {
      const quality = duneTransactionFailed(transaction) ? 15 : protocolBaseQuality(protocol, true);
      const current = groups.get(protocol) ?? { count: 0, failed: 0, qualityTotal: 0 };
      current.count += 1;
      current.failed += duneTransactionFailed(transaction) ? 1 : 0;
      current.qualityTotal += quality;
      groups.set(protocol, current);
    }
  }

  return Array.from(groups.entries())
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([name, group]) => ({
      name,
      transactionCount: group.count,
      qualityScore: clampScore(group.qualityTotal / Math.max(1, group.count)),
      suspicious: group.count >= 5 && group.failed / group.count > 0.25,
    }));
}

function protocolInteractionsFromHeliusTransactions(
  transactions: HeliusTransactionSnapshot[]
): GoldRushProtocolInteractionSnapshot[] {
  const groups = new Map<string, { count: number; failed: number; qualityTotal: number }>();

  for (const transaction of transactions) {
    const protocol = cleanProtocolName(transaction.source) ?? cleanProtocolName(transaction.type);
    if (!protocol) {
      continue;
    }

    const failed = heliusTransactionFailed(transaction);
    const quality = failed ? 20 : protocolBaseQuality(protocol, true);
    const current = groups.get(protocol) ?? { count: 0, failed: 0, qualityTotal: 0 };
    current.count += 1;
    current.failed += failed ? 1 : 0;
    current.qualityTotal += quality;
    groups.set(protocol, current);
  }

  return Array.from(groups.entries())
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([name, group]) => ({
      name,
      transactionCount: group.count,
      qualityScore: clampScore(group.qualityTotal / Math.max(1, group.count)),
      suspicious: group.count >= 5 && group.failed / group.count > 0.25,
    }));
}

function averageFeature(
  totals: Map<OarsFeatureKey, number>,
  weights: Map<OarsFeatureKey, number>,
  key: OarsFeatureKey,
  fallback: number
): number {
  const weight = weights.get(key);
  if (!weight) {
    return fallback;
  }

  return clampScore(Math.round((totals.get(key) ?? 0) / weight));
}

function mergeOriHistory(
  current: Partial<OarsHistorySummary> | undefined,
  incoming: Partial<OarsHistorySummary>
): Partial<OarsHistorySummary> {
  return {
    cold_start: Boolean(current?.cold_start ?? true) && Boolean(incoming.cold_start ?? true),
    positive_count: (current?.positive_count ?? 0) + (incoming.positive_count ?? 0),
    negative_count: (current?.negative_count ?? 0) + (incoming.negative_count ?? 0),
    slash_count: Math.max(current?.slash_count ?? 0, incoming.slash_count ?? 0),
    revocation_count: (current?.revocation_count ?? 0) + (incoming.revocation_count ?? 0),
  };
}

function buildActivityTimeSeries<T>(
  transactions: T[],
  timeFn: (transaction: T) => number | undefined,
  failedFn: (transaction: T) => boolean,
  protocolFn: (transaction: T) => string[]
): OarsActivityTimeSeries {
  const empty = (): OarsActivityTimeBucket => ({
    transactions: 0,
    timestamped_transactions: 0,
    active_days: 0,
    failed_transactions: 0,
    failed_ratio_bps: 0,
    protocol_interactions: 0,
  });
  const buckets: Record<OarsActivityTimeBucketKey, OarsActivityTimeBucket & { days: Set<string>; protocols: Set<string> }> = {
    "0_30d": { ...empty(), days: new Set(), protocols: new Set() },
    "31_180d": { ...empty(), days: new Set(), protocols: new Set() },
    "181_365d": { ...empty(), days: new Set(), protocols: new Set() },
    "365d_plus": { ...empty(), days: new Set(), protocols: new Set() },
  };
  const times = transactions.map(timeFn).filter((time): time is number => time !== undefined);
  const referenceTime = times.length > 0 ? Math.max(...times) : Math.floor(Date.now() / 1000);

  for (const transaction of transactions) {
    const time = timeFn(transaction);
    if (time === undefined) {
      continue;
    }

    const ageDays = Math.max(0, Math.floor((referenceTime - time) / 86_400));
    const key = activityTimeBucket(ageDays);
    const bucket = buckets[key];
    bucket.transactions += 1;
    bucket.timestamped_transactions += 1;
    bucket.failed_transactions += failedFn(transaction) ? 1 : 0;
    bucket.days.add(dayKey(time));
    for (const protocol of protocolFn(transaction)) {
      bucket.protocols.add(protocol);
    }
  }

  return Object.fromEntries(
    (Object.keys(buckets) as OarsActivityTimeBucketKey[]).map((key) => {
      const bucket = buckets[key];
      return [key, {
        transactions: bucket.transactions,
        timestamped_transactions: bucket.timestamped_transactions,
        active_days: bucket.days.size,
        failed_transactions: bucket.failed_transactions,
        failed_ratio_bps: bucket.transactions > 0
          ? Math.round((bucket.failed_transactions / bucket.transactions) * 10_000)
          : 0,
        protocol_interactions: bucket.protocols.size,
      }];
    })
  ) as OarsActivityTimeSeries;
}

function activityTimeBucket(ageDays: number): OarsActivityTimeBucketKey {
  if (ageDays <= 30) {
    return "0_30d";
  }
  if (ageDays <= 180) {
    return "31_180d";
  }
  if (ageDays <= 365) {
    return "181_365d";
  }
  return "365d_plus";
}

function parsedStakeAccountSnapshot(pubkey: string, account: web3.AccountInfo<Buffer | web3.ParsedAccountData>): SolanaStakeAccountSnapshot {
  const parsed = "parsed" in account.data ? account.data.parsed : undefined;
  const info = isRecord(parsed) && isRecord(parsed.info) ? parsed.info : {};
  const meta = isRecord(info.meta) ? info.meta : {};
  const stake = isRecord(info.stake) ? info.stake : {};
  const authorized = isRecord(meta.authorized) ? meta.authorized : {};
  const delegation = isRecord(stake.delegation) ? stake.delegation : {};

  return {
    pubkey,
    lamports: account.lamports,
    state: stringOrUndefined(info.state ?? (isRecord(parsed) ? parsed.type : undefined)),
    staker: stringOrUndefined(authorized.staker),
    withdrawer: stringOrUndefined(authorized.withdrawer),
    voter: stringOrUndefined(delegation.voter ?? delegation.voterPubkey ?? delegation.voter_pubkey),
    delegatedStakeLamports: integerLikeOrUndefined(delegation.stake),
    activationEpoch: integerLikeOrUndefined(delegation.activationEpoch ?? delegation.activation_epoch),
    deactivationEpoch: integerLikeOrUndefined(delegation.deactivationEpoch ?? delegation.deactivation_epoch),
  };
}

function activeStakeLamports(account: SolanaStakeAccountSnapshot): number {
  const stakeLamports = account.delegatedStakeLamports ?? 0;
  if (stakeLamports <= 0) {
    return 0;
  }

  const deactivationEpoch = account.deactivationEpoch;
  if (deactivationEpoch !== undefined && deactivationEpoch < Number.MAX_SAFE_INTEGER) {
    return 0;
  }

  return stakeLamports;
}

function defaultScoringDepth(): OarsScoringDepth {
  return {
    time_series_activity: "missing",
    staking_snapshot: "missing",
    staking_history: "planned",
    governance_history: "planned",
    defi_position_history: "planned",
    notes: [
      "staking_history_requires_indexed_stake_account_lifecycle",
      "governance_history_requires_realms_vote_record_indexing",
      "defi_position_history_requires_protocol_position_lifecycle_indexing",
    ],
  };
}

function mergeScoringDepth(
  current: OarsScoringDepth,
  incoming: Partial<OarsScoringDepth> | undefined
): OarsScoringDepth {
  if (!incoming) {
    return current;
  }

  return {
    time_series_activity: bestTimeSeriesDepth(current.time_series_activity, incoming.time_series_activity),
    staking_snapshot: bestStakingDepth(current.staking_snapshot, incoming.staking_snapshot),
    staking_history: "planned",
    governance_history: "planned",
    defi_position_history: "planned",
    notes: uniqueStrings([...(current.notes ?? []), ...(incoming.notes ?? [])]),
  };
}

function bestTimeSeriesDepth(
  current: OarsScoringDepth["time_series_activity"],
  incoming: OarsScoringDepth["time_series_activity"] | undefined
): OarsScoringDepth["time_series_activity"] {
  const rank = { missing: 0, partial: 1, live: 2 } as const;
  return incoming && rank[incoming] > rank[current] ? incoming : current;
}

function bestStakingDepth(
  current: OarsScoringDepth["staking_snapshot"],
  incoming: OarsScoringDepth["staking_snapshot"] | undefined
): OarsScoringDepth["staking_snapshot"] {
  const rank = { missing: 0, unavailable: 1, live: 2 } as const;
  return incoming && rank[incoming] > rank[current] ? incoming : current;
}

function uniqueStrings(values: string[]): string[] {
  return Array.from(new Set(values.filter((value) => value.length > 0))).sort();
}

function parseGoldRushBalancesResponse(payload: unknown, chainName: string): GoldRushWalletSnapshot {
  if (!isRecord(payload)) {
    throw new Error("GoldRush response must be an object");
  }

  const data = payload.data;
  if (!isRecord(data)) {
    throw new Error("GoldRush response data must be an object");
  }

  const items = data.items;
  if (!Array.isArray(items)) {
    throw new Error("GoldRush response data.items must be an array");
  }

  return {
    chainName,
    balances: items
      .filter(isRecord)
      .map((item) => ({
        balance: item.balance as string | number | undefined,
        quote: item.quote as string | number | null | undefined,
        contractTickerSymbol: stringOrUndefined(item.contract_ticker_symbol ?? item.contractTickerSymbol),
        contractDecimals: integerOrUndefined(item.contract_decimals ?? item.contractDecimals),
        spam: Boolean(item.spam ?? item.is_spam),
        type: stringOrUndefined(item.type),
      })),
    lastSeenAt: stringOrUndefined(data.updated_at),
  };
}

async function fetchGoldRushBalances(input: {
  baseUrl: string;
  chainName: string;
  wallet: string;
  quoteCurrency: string;
  fetchFn: HttpFetch;
  headers: Record<string, string>;
}): Promise<GoldRushWalletSnapshot> {
  const url = new URL(
    `/v1/${encodeURIComponent(input.chainName)}/address/${input.wallet}/balances_v2/`,
    input.baseUrl
  );
  url.searchParams.set("quote-currency", input.quoteCurrency);
  url.searchParams.set("nft", "false");
  url.searchParams.set("no-nft-fetch", "true");
  url.searchParams.set("no-spam", "true");

  const body = await fetchGoldRushJson(url, input.fetchFn, input.headers);
  return parseGoldRushBalancesResponse(body, input.chainName);
}

async function fetchGoldRushTransactions(input: {
  baseUrl: string;
  chainName: string;
  wallet: string;
  quoteCurrency: string;
  page?: number;
  fetchFn: HttpFetch;
  headers: Record<string, string>;
}): Promise<GoldRushTransactionSnapshot[]> {
  const path = input.page === undefined
    ? `/v1/${encodeURIComponent(input.chainName)}/address/${input.wallet}/transactions_v3/`
    : `/v1/${encodeURIComponent(input.chainName)}/address/${input.wallet}/transactions_v3/page/${input.page}/`;
  const url = new URL(path, input.baseUrl);
  url.searchParams.set("quote-currency", input.quoteCurrency);
  url.searchParams.set("no-logs", "true");
  url.searchParams.set("block-signed-at-asc", input.page === undefined ? "false" : "true");

  const body = await fetchGoldRushJson(url, input.fetchFn, input.headers);
  return parseGoldRushTransactionsResponse(body);
}

async function fetchGoldRushTransactionSummary(input: {
  baseUrl: string;
  chainName: string;
  wallet: string;
  quoteCurrency: string;
  fetchFn: HttpFetch;
  headers: Record<string, string>;
}): Promise<GoldRushTransactionSummarySnapshot> {
  const url = new URL(
    `/v1/${encodeURIComponent(input.chainName)}/address/${input.wallet}/transactions_summary/`,
    input.baseUrl
  );
  url.searchParams.set("quote-currency", input.quoteCurrency);
  url.searchParams.set("with-gas", "false");
  url.searchParams.set("with-transfer-count", "false");

  const body = await fetchGoldRushJson(url, input.fetchFn, input.headers);
  return parseGoldRushTransactionSummaryResponse(body);
}

async function fetchGoldRushJson(
  url: URL,
  fetchFn: HttpFetch,
  headers: Record<string, string>
): Promise<unknown> {
  const response = await fetchFn(url.toString(), { headers });
  const body = await response.text();

  if (response.ok === false) {
    throw new Error(`GoldRush request failed with ${response.status ?? "unknown"}: ${body.slice(0, 300)}`);
  }

  return JSON.parse(body);
}

async function fetchDuneSimBalances(input: {
  baseUrl: string;
  wallet: string;
  chains: string;
  limit: number;
  fetchFn: HttpFetch;
  headers: Record<string, string>;
}): Promise<{ balances: DuneSimBalanceSnapshot[]; nextOffset?: string | null }> {
  const url = new URL(`/beta/svm/balances/${input.wallet}`, input.baseUrl);
  url.searchParams.set("chains", input.chains);
  url.searchParams.set("limit", String(input.limit));

  const body = await fetchJson(url, input.fetchFn, input.headers, "Dune SIM");
  return parseDuneSimBalancesResponse(body);
}

async function fetchDuneSimTransactions(input: {
  baseUrl: string;
  wallet: string;
  limit: number;
  offset?: string;
  fetchFn: HttpFetch;
  headers: Record<string, string>;
}): Promise<{ transactions: DuneSimTransactionSnapshot[]; nextOffset?: string | null }> {
  const url = new URL(`/beta/svm/transactions/${input.wallet}`, input.baseUrl);
  url.searchParams.set("limit", String(input.limit));
  if (input.offset) {
    url.searchParams.set("offset", input.offset);
  }

  const body = await fetchJson(url, input.fetchFn, input.headers, "Dune SIM");
  return parseDuneSimTransactionsResponse(body);
}

async function fetchDuneSimTransactionPages(input: {
  baseUrl: string;
  wallet: string;
  limit: number;
  pages: number;
  offset?: string;
  fetchFn: HttpFetch;
  headers: Record<string, string>;
}): Promise<{
  transactions: DuneSimTransactionSnapshot[];
  nextOffset?: string | null;
  errors: string[];
}> {
  const allTransactions: DuneSimTransactionSnapshot[] = [];
  const errors: string[] = [];
  let nextOffset: string | null | undefined = input.offset;
  const pageCount = Math.max(1, input.pages);

  for (let page = 0; page < pageCount; page += 1) {
    const result = await fetchOptionalWithError(() => fetchDuneSimTransactions({
      baseUrl: input.baseUrl,
      wallet: input.wallet,
      limit: input.limit,
      offset: nextOffset ?? undefined,
      fetchFn: input.fetchFn,
      headers: input.headers,
    }));

    if (result.error) {
      errors.push(result.error);
      break;
    }

    allTransactions.push(...(result.value?.transactions ?? []));
    nextOffset = result.value?.nextOffset;
    if (!nextOffset) {
      break;
    }
  }

  return {
    transactions: dedupeDuneTransactions(allTransactions),
    nextOffset,
    errors,
  };
}

async function fetchHeliusTransactions(input: {
  baseUrl: string;
  wallet: string;
  apiKey: string;
  limit: number;
  beforeSignature?: string;
  fetchFn: HttpFetch;
}): Promise<HeliusTransactionSnapshot[]> {
  const url = new URL(`/v0/addresses/${input.wallet}/transactions`, input.baseUrl);
  url.searchParams.set("api-key", input.apiKey);
  url.searchParams.set("limit", String(input.limit));
  if (input.beforeSignature) {
    url.searchParams.set("before-signature", input.beforeSignature);
  }

  const body = await fetchJson(url, input.fetchFn, { Accept: "application/json" }, "Helius");
  return parseHeliusTransactionsResponse(body);
}

async function fetchHeliusTransactionPages(input: {
  baseUrl: string;
  wallet: string;
  apiKey: string;
  limit: number;
  pages: number;
  beforeSignature?: string;
  fetchFn: HttpFetch;
}): Promise<{
  transactions: HeliusTransactionSnapshot[];
  nextBeforeSignature?: string | null;
  errors: string[];
}> {
  const allTransactions: HeliusTransactionSnapshot[] = [];
  const errors: string[] = [];
  let beforeSignature: string | undefined = input.beforeSignature;
  const pageCount = Math.max(1, input.pages);

  for (let page = 0; page < pageCount; page += 1) {
    const result = await fetchOptionalWithError(() => fetchHeliusTransactions({
      baseUrl: input.baseUrl,
      wallet: input.wallet,
      apiKey: input.apiKey,
      limit: input.limit,
      beforeSignature,
      fetchFn: input.fetchFn,
    }));

    if (result.error) {
      errors.push(result.error);
      break;
    }

    const transactions = result.value ?? [];
    allTransactions.push(...transactions);
    beforeSignature = transactions[transactions.length - 1]?.signature;
    if (transactions.length < input.limit || !beforeSignature) {
      break;
    }
  }

  return {
    transactions: dedupeHeliusTransactions(allTransactions),
    nextBeforeSignature: beforeSignature ?? null,
    errors,
  };
}

async function fetchJson(
  url: URL,
  fetchFn: HttpFetch,
  headers: Record<string, string>,
  sourceName: string
): Promise<unknown> {
  const response = await fetchFn(url.toString(), { headers });
  const body = await response.text();

  if (response.ok === false) {
    throw new Error(`${sourceName} request failed with ${response.status ?? "unknown"}: ${body.slice(0, 300)}`);
  }

  return JSON.parse(body);
}

function parseGoldRushTransactionsResponse(payload: unknown): GoldRushTransactionSnapshot[] {
  if (!isRecord(payload)) {
    throw new Error("GoldRush transaction response must be an object");
  }

  const data = payload.data;
  if (!isRecord(data)) {
    throw new Error("GoldRush transaction response data must be an object");
  }

  const items = data.items;
  if (!Array.isArray(items)) {
    throw new Error("GoldRush transaction response data.items must be an array");
  }

  return items
    .filter(isRecord)
    .map(parseGoldRushTransactionRecord);
}

function parseGoldRushTransactionSummaryResponse(payload: unknown): GoldRushTransactionSummarySnapshot {
  if (!isRecord(payload)) {
    throw new Error("GoldRush transaction summary response must be an object");
  }

  const data = payload.data;
  if (!isRecord(data)) {
    throw new Error("GoldRush transaction summary response data must be an object");
  }

  const items = data.items;
  if (!Array.isArray(items)) {
    throw new Error("GoldRush transaction summary response data.items must be an array");
  }

  const item = items.find(isRecord);
  if (!item) {
    return {};
  }

  const earliest = item.earliest_transaction ?? item.earliestTransaction;
  const latest = item.latest_transaction ?? item.latestTransaction;

  return {
    totalCount: integerOrUndefined(item.total_count ?? item.totalCount),
    transferCount: integerOrUndefined(item.transfer_count ?? item.transferCount),
    earliestTransaction: isRecord(earliest)
      ? parseGoldRushTransactionRecord(earliest)
      : undefined,
    latestTransaction: isRecord(latest)
      ? parseGoldRushTransactionRecord(latest)
      : undefined,
  };
}

function parseGoldRushTransactionRecord(item: Record<string, unknown>): GoldRushTransactionSnapshot {
  return {
    blockSignedAt: stringOrUndefined(item.block_signed_at ?? item.blockSignedAt),
    txHash: stringOrUndefined(item.tx_hash ?? item.txHash),
    successful: typeof item.successful === "boolean" ? item.successful : undefined,
    fromAddress: stringOrUndefined(item.from_address ?? item.fromAddress),
    fromAddressLabel: stringOrUndefined(item.from_address_label ?? item.fromAddressLabel),
    toAddress: stringOrUndefined(item.to_address ?? item.toAddress),
    toAddressLabel: stringOrUndefined(item.to_address_label ?? item.toAddressLabel),
    valueQuote: item.value_quote as string | number | null | undefined,
  };
}

function parseDuneSimBalancesResponse(payload: unknown): {
  balances: DuneSimBalanceSnapshot[];
  nextOffset?: string | null;
} {
  if (!isRecord(payload)) {
    throw new Error("Dune SIM balances response must be an object");
  }

  const balances = payload.balances;
  if (!Array.isArray(balances)) {
    throw new Error("Dune SIM balances response balances must be an array");
  }

  return {
    balances: balances
      .filter(isRecord)
      .map((item) => ({
        chain: stringOrUndefined(item.chain),
        address: stringOrUndefined(item.address),
        amount: item.amount as string | number | undefined,
        balance: item.balance as string | number | undefined,
        rawBalance: item.raw_balance as string | number | undefined,
        valueUsd: item.value_usd as string | number | null | undefined,
        programId: stringOrUndefined(item.program_id),
        decimals: integerOrUndefined(item.decimals),
        name: stringOrUndefined(item.name),
        symbol: stringOrUndefined(item.symbol),
        priceUsd: item.price_usd as string | number | null | undefined,
        liquidityUsd: item.liquidity_usd as string | number | null | undefined,
      })),
    nextOffset: stringOrNull(payload.next_offset),
  };
}

function parseDuneSimTransactionsResponse(payload: unknown): {
  transactions: DuneSimTransactionSnapshot[];
  nextOffset?: string | null;
} {
  if (!isRecord(payload)) {
    throw new Error("Dune SIM transactions response must be an object");
  }

  const transactions = payload.transactions;
  if (!Array.isArray(transactions)) {
    throw new Error("Dune SIM transactions response transactions must be an array");
  }

  return {
    transactions: transactions
      .filter(isRecord)
      .map((item) => ({
        address: stringOrUndefined(item.address),
        blockSlot: integerLikeOrUndefined(item.block_slot ?? item.blockSlot),
        blockTime: item.block_time as string | number | Date | undefined ??
          item.blockTime as string | number | Date | undefined,
        chain: stringOrUndefined(item.chain),
        rawTransaction: item.raw_transaction ?? item.rawTransaction,
      })),
    nextOffset: stringOrNull(payload.next_offset),
  };
}

function parseHeliusTransactionsResponse(payload: unknown): HeliusTransactionSnapshot[] {
  if (!Array.isArray(payload)) {
    throw new Error("Helius transaction response must be an array");
  }

  return payload
    .filter(isRecord)
    .map((item) => ({
      description: stringOrUndefined(item.description),
      type: stringOrUndefined(item.type),
      source: stringOrUndefined(item.source),
      fee: integerOrUndefined(item.fee),
      feePayer: stringOrUndefined(item.feePayer),
      feePayerAddress: stringOrUndefined(item.feePayerAddress),
      signature: stringOrUndefined(item.signature),
      slot: integerOrUndefined(item.slot),
      timestamp: integerLikeOrUndefined(item.timestamp),
      transactionError: item.transactionError,
      nativeTransfers: Array.isArray(item.nativeTransfers) ? item.nativeTransfers : undefined,
      tokenTransfers: Array.isArray(item.tokenTransfers) ? item.tokenTransfers : undefined,
      events: isRecord(item.events) ? item.events : undefined,
    }));
}

function dedupeTransactions(transactions: GoldRushTransactionSnapshot[]): GoldRushTransactionSnapshot[] {
  const seen = new Set<string>();
  const output: GoldRushTransactionSnapshot[] = [];

  for (const transaction of transactions) {
    const key = transactionKey(transaction);
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    output.push(transaction);
  }

  return output;
}

async function fetchOptional<T>(callback: () => Promise<T>): Promise<T | undefined> {
  try {
    return await callback();
  } catch {
    return undefined;
  }
}

async function fetchOptionalWithError<T>(callback: () => Promise<T>): Promise<{ value?: T; error?: string }> {
  try {
    return { value: await callback() };
  } catch (error) {
    return { error: errorSummary(error) };
  }
}

function errorSummary(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.replace(/\s+/g, " ").slice(0, 240);
}

function ticker(item: GoldRushTokenBalanceSnapshot): string {
  return (item.contractTickerSymbol ?? item.contract_ticker_symbol ?? "").toUpperCase();
}

function isStableTicker(value: string): boolean {
  return ["USDC", "USDT", "PYUSD", "DAI", "USDS"].includes(value);
}

function numeric(value: unknown): number {
  if (value === undefined || value === null) {
    return 0;
  }

  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }

  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  if (typeof value === "object" && "toNumber" in value && typeof value.toNumber === "function") {
    return value.toNumber();
  }

  return 0;
}

function stringOrUndefined(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function stringOrNull(value: unknown): string | null | undefined {
  if (value === null) {
    return null;
  }

  return stringOrUndefined(value);
}

function integerOrUndefined(value: unknown): number | undefined {
  return Number.isInteger(value) ? value as number : undefined;
}

function integerLikeOrUndefined(value: unknown): number | undefined {
  if (Number.isInteger(value)) {
    return value as number;
  }

  if (typeof value === "string" && /^-?\d+$/.test(value)) {
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) ? parsed : undefined;
  }

  return undefined;
}

function transactionTime(transaction: GoldRushTransactionSnapshot): number | undefined {
  return unixSeconds(transaction.blockSignedAt ?? transaction.block_signed_at);
}

function transactionKey(transaction: GoldRushTransactionSnapshot): string {
  return transaction.txHash ??
    transaction.tx_hash ??
    `${transactionTime(transaction) ?? "unknown"}:${transaction.fromAddress ?? transaction.from_address ?? ""}:${
      transaction.toAddress ?? transaction.to_address ?? ""
    }:${numeric(transaction.valueQuote ?? transaction.value_quote)}`;
}

function uniqueTransactionCount(transactions: GoldRushTransactionSnapshot[]): number {
  return new Set(transactions.map(transactionKey)).size;
}

function uniqueActiveDays(transactions: GoldRushTransactionSnapshot[]): number {
  const days = new Set<string>();

  for (const transaction of transactions) {
    const time = transactionTime(transaction);
    if (time !== undefined) {
      days.add(dayKey(time));
    }
  }

  return days.size;
}

function duneBalanceValueUsd(item: DuneSimBalanceSnapshot): number {
  return numeric(item.valueUsd ?? item.value_usd);
}

function duneTransactionTime(transaction: DuneSimTransactionSnapshot): number | undefined {
  const raw = rawTransactionRecord(transaction);
  return unixSeconds(raw?.blockTime as string | number | Date | undefined) ??
    unixSeconds(raw?.block_time as string | number | Date | undefined) ??
    unixSeconds(transaction.blockTime ?? transaction.block_time);
}

function duneTransactionKey(transaction: DuneSimTransactionSnapshot): string {
  const raw = rawTransactionRecord(transaction);
  const signatures = raw ? valueAtPath(raw, ["transaction", "signatures"]) : undefined;
  if (Array.isArray(signatures) && typeof signatures[0] === "string") {
    return signatures[0];
  }

  return `${transaction.blockSlot ?? transaction.block_slot ?? "unknown"}:${duneTransactionTime(transaction) ?? "unknown"}`;
}

function uniqueDuneTransactionCount(transactions: DuneSimTransactionSnapshot[]): number {
  return new Set(transactions.map(duneTransactionKey)).size;
}

function dedupeDuneTransactions(transactions: DuneSimTransactionSnapshot[]): DuneSimTransactionSnapshot[] {
  const seen = new Set<string>();
  const output: DuneSimTransactionSnapshot[] = [];

  for (const transaction of transactions) {
    const key = duneTransactionKey(transaction);
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    output.push(transaction);
  }

  return output;
}

function uniqueDuneActiveDays(transactions: DuneSimTransactionSnapshot[]): number {
  const days = new Set<string>();

  for (const transaction of transactions) {
    const time = duneTransactionTime(transaction);
    if (time !== undefined) {
      days.add(dayKey(time));
    }
  }

  return days.size;
}

function heliusTransactionTime(transaction: HeliusTransactionSnapshot): number | undefined {
  return unixSeconds(transaction.timestamp);
}

function heliusTransactionKey(transaction: HeliusTransactionSnapshot): string {
  return transaction.signature ?? `${transaction.slot ?? "unknown"}:${heliusTransactionTime(transaction) ?? "unknown"}`;
}

function uniqueHeliusTransactionCount(transactions: HeliusTransactionSnapshot[]): number {
  return new Set(transactions.map(heliusTransactionKey)).size;
}

function dedupeHeliusTransactions(transactions: HeliusTransactionSnapshot[]): HeliusTransactionSnapshot[] {
  const seen = new Set<string>();
  const output: HeliusTransactionSnapshot[] = [];

  for (const transaction of transactions) {
    const key = heliusTransactionKey(transaction);
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    output.push(transaction);
  }

  return output;
}

function uniqueHeliusActiveDays(transactions: HeliusTransactionSnapshot[]): number {
  const days = new Set<string>();

  for (const transaction of transactions) {
    const time = heliusTransactionTime(transaction);
    if (time !== undefined) {
      days.add(dayKey(time));
    }
  }

  return days.size;
}

function dayKey(unixSecondsValue: number): string {
  return new Date(unixSecondsValue * 1000).toISOString().slice(0, 10);
}

function heliusTransactionFailed(transaction: HeliusTransactionSnapshot): boolean {
  return transaction.transactionError !== undefined && transaction.transactionError !== null;
}

function countStrings(values: Array<string | undefined>): Map<string, number> {
  const counts = new Map<string, number>();

  for (const value of values) {
    const cleaned = cleanProtocolName(value);
    if (!cleaned) {
      continue;
    }

    counts.set(cleaned, (counts.get(cleaned) ?? 0) + 1);
  }

  return counts;
}

function topCountKeys(counts: Map<string, number>, limit: number): string[] {
  return Array.from(counts.entries())
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
    .slice(0, limit)
    .map(([key]) => key);
}

function typeCountMatching(counts: Map<string, number>, pattern: RegExp): number {
  return Array.from(counts.entries())
    .filter(([key]) => pattern.test(key))
    .reduce((sum, [, count]) => sum + count, 0);
}

function transactionSummaryTimes(summary: GoldRushTransactionSummarySnapshot | undefined): number[] {
  if (!summary) {
    return [];
  }

  return [
    transactionTime(summary.earliestTransaction ?? summary.earliest_transaction ?? {}),
    transactionTime(summary.latestTransaction ?? summary.latest_transaction ?? {}),
  ].filter((time): time is number => time !== undefined);
}

function transactionCountFromSummary(summary: GoldRushTransactionSummarySnapshot | undefined): number | undefined {
  if (!summary) {
    return undefined;
  }

  return integerOrUndefined(summary.totalCount ?? summary.total_count);
}

function estimateActiveDaysFromSummary(transactionCount: number, ageDays: number): number {
  if (transactionCount <= 0 || ageDays <= 0) {
    return 0;
  }

  return Math.min(
    ageDays,
    transactionCount,
    Math.max(1, Math.floor(Math.sqrt(transactionCount) * 4))
  );
}

function protocolNameForTransaction(transaction: GoldRushTransactionSnapshot): string | undefined {
  const label = cleanProtocolName(
    transaction.toAddressLabel ??
    transaction.to_address_label ??
    transaction.fromAddressLabel ??
    transaction.from_address_label
  );
  if (label) {
    return label;
  }

  return cleanProtocolName(transaction.toAddress ?? transaction.to_address);
}

function duneTransactionProgramNames(transaction: DuneSimTransactionSnapshot): string[] {
  const raw = rawTransactionRecord(transaction);
  if (!raw) {
    return [];
  }

  const message = recordAtPath(raw, ["transaction", "message"]);
  const meta = isRecord(raw.meta) ? raw.meta : undefined;
  const accountKeys = extractDuneAccountKeys(message?.accountKeys);
  const names = new Set<string>();

  for (const instruction of arrayOfRecords(message?.instructions)) {
    addDuneProgramName(names, extractDuneProgramId(instruction, accountKeys));
  }

  for (const innerGroup of arrayOfRecords(meta?.innerInstructions)) {
    for (const instruction of arrayOfRecords(innerGroup.instructions)) {
      addDuneProgramName(names, extractDuneProgramId(instruction, accountKeys));
    }
  }

  for (const log of arrayOfStrings(meta?.logMessages)) {
    const match = /^Program ([1-9A-HJ-NP-Za-km-z]{32,44}) invoke/.exec(log);
    if (match) {
      addDuneProgramName(names, match[1]);
    }
  }

  return Array.from(names).sort();
}

function addDuneProgramName(names: Set<string>, programId: string | undefined) {
  const known = knownSolanaProgramName(programId);
  const name = known ?? cleanProtocolName(programId);
  if (name) {
    names.add(name);
  }
}

function extractDuneProgramId(
  instruction: Record<string, unknown>,
  accountKeys: string[]
): string | undefined {
  const direct = stringOrUndefined(instruction.programId ?? instruction.program_id);
  if (direct) {
    return direct;
  }

  const program = stringOrUndefined(instruction.program);
  if (program) {
    return program;
  }

  const index = integerOrUndefined(instruction.programIdIndex ?? instruction.program_id_index);
  return index === undefined ? undefined : accountKeys[index];
}

function extractDuneAccountKeys(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item) => {
      if (typeof item === "string") {
        return item;
      }

      if (isRecord(item)) {
        return stringOrUndefined(item.pubkey ?? item.publicKey);
      }

      return undefined;
    })
    .filter((item): item is string => Boolean(item));
}

function duneTransactionFailed(transaction: DuneSimTransactionSnapshot): boolean {
  const raw = rawTransactionRecord(transaction);
  const meta = isRecord(raw?.meta) ? raw.meta : undefined;
  if (!meta) {
    return false;
  }

  if (meta.err !== undefined && meta.err !== null) {
    return true;
  }

  const status = meta.status;
  return isRecord(status) && status.Err !== undefined && status.Err !== null;
}

function hasDuneFailedTransactionPattern(failedTransactionCount: number, transactionCount: number): boolean {
  if (failedTransactionCount < 5 || transactionCount <= 0) {
    return false;
  }

  const failedRatio = failedTransactionCount / transactionCount;
  return failedRatio >= 0.2 || failedTransactionCount >= 50;
}

function rawTransactionRecord(transaction: DuneSimTransactionSnapshot): Record<string, unknown> | undefined {
  const raw = transaction.rawTransaction ?? transaction.raw_transaction;
  return isRecord(raw) ? raw : undefined;
}

function hasProtocolLabel(transaction: GoldRushTransactionSnapshot): boolean {
  return Boolean(
    transaction.toAddressLabel ??
    transaction.to_address_label ??
    transaction.fromAddressLabel ??
    transaction.from_address_label
  );
}

function cleanProtocolName(value: string | undefined): string | undefined {
  if (!value) {
    return undefined;
  }

  const cleaned = value.trim().toLowerCase().replace(/[^a-z0-9:_-]+/g, "_").replace(/^_+|_+$/g, "");
  return cleaned.length > 0 ? cleaned.slice(0, 64) : undefined;
}

function knownSolanaProgramName(programId: string | undefined): string | undefined {
  if (!programId) {
    return undefined;
  }

  const normalized = programId.trim();
  const lower = normalized.toLowerCase();
  if (lower === "system" || normalized === "11111111111111111111111111111111") {
    return "system_program";
  }
  if (lower === "spl-token" || normalized === "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA") {
    return "token_program";
  }
  if (lower === "spl-token-2022" || normalized === "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb") {
    return "token_2022";
  }
  if (normalized === "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL") {
    return "associated_token";
  }
  if (normalized === "ComputeBudget111111111111111111111111111111") {
    return "compute_budget";
  }
  if (normalized === "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4" ||
      normalized === "JUP4Fb2cqiRUcaTHdrPC8h2gNsA2ETXiPDD33WcGuJB") {
    return "jupiter";
  }
  if (normalized === "675kPX9MHTjS2zt1qfr1NYoY6aU8rF3NDeouVnP3TXY" ||
      normalized === "CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK") {
    return "raydium";
  }
  if (normalized === "whirLbMiicVdio4qvUfM5KAg6Ct4cVZaPV9XwFQ4Yuc") {
    return "orca";
  }
  if (normalized === "LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo") {
    return "meteora";
  }
  if (normalized === "dRiftyHA39VKiH8qng9uw5jJfsAtEW4PcbqSw5fz8NS") {
    return "drift";
  }
  if (normalized === "KLend2g3kZPoRKe5WgAi6jtpjTTkpsxJmeQCn5xE6Q6" ||
      normalized === "LendZqTs7gn5CTSJU1jWKhKuVpjJGom45nnwPb2AMTi") {
    return "kamino";
  }
  if (normalized === "MFv2hWf31Z9kbCa1snEPYctwafyhdvnV7FZnsebVacA") {
    return "marginfi";
  }
  if (normalized === "MarBmsSgKXdrN1egZf5sqe1TMai9K1rChYNDJgjq7aD") {
    return "marinade";
  }
  if (normalized === "GovER5LthS63SPP5qRZ6F3Z6pTtvfXJ1dQzKYYFf5T9") {
    return "realms";
  }
  if (normalized === "SQDS4epT3VM2W1Gz4SxZ3TY2xH5Wc6pVhD3S7D2T4jV") {
    return "squads";
  }

  return undefined;
}

function protocolBaseQuality(name: string, hasLabel: boolean): number {
  if (/jupiter|orca|raydium|meteora|drift|kamino|marginfi|marinade|jito|sanctum|realms|squads/.test(name)) {
    return 82;
  }

  if (/token_program|token_2022|associated_token|system_program|compute_budget/.test(name)) {
    return 55;
  }

  return hasLabel ? 65 : 45;
}

function recordAtPath(value: Record<string, unknown>, path: string[]): Record<string, unknown> | undefined {
  const current = valueAtPath(value, path);
  return isRecord(current) ? current : undefined;
}

function valueAtPath(value: Record<string, unknown>, path: string[]): unknown {
  let current: unknown = value;

  for (const key of path) {
    if (!isRecord(current)) {
      return undefined;
    }
    current = current[key];
  }

  return current;
}

function arrayOfRecords(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function arrayOfStrings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function unixSeconds(value: string | number | Date | undefined): number | undefined {
  if (value === undefined) {
    return undefined;
  }

  if (typeof value === "number") {
    if (value > 10_000_000_000_000) {
      return Math.floor(value / 1_000_000);
    }

    return value > 10_000_000_000 ? Math.floor(value / 1000) : value;
  }

  if (typeof value === "string" && /^-?\d+$/.test(value)) {
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) ? unixSeconds(parsed) : undefined;
  }

  const time = value instanceof Date ? value.getTime() : Date.parse(value);
  if (!Number.isFinite(time)) {
    return undefined;
  }

  return Math.floor(time / 1000);
}

function publicKey(input: PublicKeyInput): web3.PublicKey {
  if (typeof input === "string") {
    return new web3.PublicKey(input);
  }

  if (input instanceof web3.PublicKey) {
    return input;
  }

  return new web3.PublicKey(input.toBytes());
}

function assertScore(value: number, fieldName: string) {
  if (!Number.isInteger(value) || value < 0 || value > 100) {
    throw new Error(`${fieldName} must be an integer from 0 to 100`);
  }
}

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}
