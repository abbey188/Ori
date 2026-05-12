import { randomBytes } from "crypto";
import { existsSync, readFileSync } from "fs";
import { createInterface } from "readline";
import { stdin as input, stdout as output } from "process";
import { AnchorProvider, web3 } from "@coral-xyz/anchor";

import {
  AdapterEvidence,
  GoldRushAdapter,
  GoldRushWalletSnapshot,
  OriHistoryAdapter,
  OriHistorySnapshot,
  SolanaRpcAdapter,
  SolanaRpcWalletSnapshot,
  mergeAdapterEvidence,
} from "../sdk/src/adapters";
import type { IssueCredentialInput } from "../sdk/src/client";
import { ORI_PROGRAM_ID } from "../sdk/src/constants";
import {
  CommitmentInput,
  bytesToHex,
  deriveMandateHash,
  deriveScopeHash,
  sha256Bytes,
} from "../sdk/src/crypto";
import {
  deriveConfigPda,
  deriveCredentialPda,
  deriveNullifierPda,
  deriveScoringEnginePda,
} from "../sdk/src/pdas";
import { buildOarsCredential } from "../sdk/src/scoring";
import { OarsMandateContextMode } from "../sdk/src/types";

interface CliOptions {
  cluster: "localnet" | "devnet";
  rpcUrl?: string;
  dryRun: boolean;
  send: boolean;
  help: boolean;
  parent?: string;
  agent?: string;
  issuer?: string;
  payer?: string;
  scope?: string;
  mandate?: string;
  mandateJson?: string;
  mandateMode: OarsMandateContextMode;
  goldrushJson?: string;
  solanaRpcJson?: string;
  oriHistoryJson?: string;
  engineId?: string;
  algorithmHash?: string;
  issuedAt: number;
  expiresInSeconds: number;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));

  if (options.help) {
    printUsage();
    return;
  }

  const parent = parsePublicKeyOrGenerate(options.parent);
  const agent = parsePublicKeyOrGenerate(options.agent);
  const rpcUrl = options.rpcUrl ?? defaultRpcUrl(options.cluster);
  const provider = options.send ? AnchorProvider.local(rpcUrl, { commitment: "confirmed" }) : undefined;
  const issuer = options.send
    ? { publicKey: provider!.wallet.publicKey, generated: false }
    : parsePublicKeyOrGenerate(options.issuer);
  const payer = options.send
    ? provider!.wallet.publicKey
    : options.payer ? new web3.PublicKey(options.payer) : issuer.publicKey;

  validateSendInputs(options, parent, agent, issuer, payer);

  const issuedAt = options.issuedAt;
  const expiresAt = issuedAt + options.expiresInSeconds;
  const scopeDescriptor = parseJsonOrString(options.scope ?? "ori-demo:rebalance-agent:v1");
  const scopeHash = deriveScopeHash(scopeDescriptor);
  const mandateDocument = loadMandate(options, scopeHash);
  const mandateHash = deriveMandateHash(mandateDocument);
  const engineId = bytes32Option(options.engineId, "ori-reference-oars-engine-v0.1");
  const algorithmHash = bytes32Option(options.algorithmHash, "ori-oars-v0.1-reference-formula");
  const evidence = loadAdapterEvidence(options);
  const merged = mergeAdapterEvidence(evidence);
  const built = buildOarsCredential({
    parentWallet: parent.publicKey,
    agentWallet: agent.publicKey,
    issuer: issuer.publicKey,
    payer,
    engineId,
    algorithmHash,
    credentialNonce: random32(),
    scopeNullifierSecret: random32(),
    scopeHash,
    mandateHash,
    salt: random32(),
    issuedAt,
    expiresAt,
    mandateContextMode: options.mandateMode,
    features: merged.features,
    riskPenalties: merged.riskPenalties,
    oriHistory: merged.oriHistory,
    dataSources: merged.dataSources,
  });
  const credentialPda = deriveCredentialPda(built.credentialId)[0];
  const nullifierPda = deriveNullifierPda(built.scopeNullifier)[0];
  const scoringEnginePda = deriveScoringEnginePda(engineId)[0];
  const summary = {
    dry_run: !options.send,
    send_requested: options.send,
    cluster: options.cluster,
    rpc_url: rpcUrl,
    program_id: ORI_PROGRAM_ID.toBase58(),
    generated_demo_keys: {
      parent: parent.generated,
      agent: agent.generated,
      issuer: issuer.generated,
    },
    operator_inputs: {
      parent_wallet: parent.publicKey.toBase58(),
      agent_wallet: agent.publicKey.toBase58(),
      issuer: issuer.publicKey.toBase58(),
      payer: payer.toBase58(),
      mandate_context_mode: options.mandateMode,
      scope_hash: bytesToHex(scopeHash),
      mandate_hash: bytesToHex(mandateHash),
    },
    oars_result: {
      score: built.report.score,
      score_tier: built.report.score_tier,
      risk_band: built.report.risk_band,
      confidence: built.report.confidence,
      capability_profile: built.report.capability_profile,
      accountability_state: built.report.accountability_state.current_state,
      risk_envelope: built.report.risk_envelope,
      report_hash: built.reportHash,
      score_commitment: bytesToHex(built.scoreCommitment),
      sas_attestation: built.sasAttestation,
    },
    privacy_checks: {
      parent_wallet_in_report: JSON.stringify(built.report).includes(parent.publicKey.toBase58()),
      parent_wallet_stored_on_chain: false,
    },
    derived_accounts: {
      config: deriveConfigPda()[0].toBase58(),
      scoring_engine: scoringEnginePda.toBase58(),
      credential: credentialPda.toBase58(),
      nullifier: nullifierPda.toBase58(),
    },
    instruction_summary: {
      name: "issueCredential",
      signers_required: ["issuer", "payer"],
      accounts: {
        config: deriveConfigPda()[0].toBase58(),
        credential: credentialPda.toBase58(),
        nullifier: nullifierPda.toBase58(),
        scoring_engine: scoringEnginePda.toBase58(),
        issuer: issuer.publicKey.toBase58(),
        payer: payer.toBase58(),
        system_program: web3.SystemProgram.programId.toBase58(),
      },
      params: {
        credential_id: bytesToHex(built.credentialId),
        agent_wallet: agent.publicKey.toBase58(),
        authority_hash: bytesToHex(built.authorityHash),
        scope_nullifier: bytesToHex(built.scopeNullifier),
        score_tier: built.report.score_tier,
        risk_band: built.report.risk_band,
        mandate_hash: bytesToHex(mandateHash),
        scope_hash: bytesToHex(scopeHash),
        score_commitment: bytesToHex(built.scoreCommitment),
        expires_at: built.report.expires_at,
      },
    },
    data_sources: built.report.data_sources,
  };

  console.log(JSON.stringify(summary, null, 2));

  if (!options.send) {
    console.log("\nDry run only. No transaction was signed or sent.");
    return;
  }

  await simulateConfirmAndSend(provider!, built.issueCredentialInput, options.cluster);
}

function parseArgs(args: string[]): CliOptions {
  const raw = new Map<string, string | boolean>();

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (!arg.startsWith("--")) {
      throw new Error(`unexpected positional argument: ${arg}`);
    }

    const [flag, inlineValue] = arg.slice(2).split("=", 2);
    if (["dry-run", "send", "help"].includes(flag)) {
      raw.set(flag, true);
      continue;
    }

    const value = inlineValue ?? args[index + 1];
    if (value === undefined || value.startsWith("--")) {
      throw new Error(`missing value for --${flag}`);
    }
    raw.set(flag, value);

    if (inlineValue === undefined) {
      index += 1;
    }
  }

  const cluster = stringValue(raw, "cluster") ?? "localnet";
  if (cluster !== "localnet" && cluster !== "devnet") {
    throw new Error("--cluster must be localnet or devnet");
  }

  const mandateMode = stringValue(raw, "mandate-mode") ?? "private_disclosed";
  if (!isMandateMode(mandateMode)) {
    throw new Error("--mandate-mode is invalid");
  }

  return {
    cluster,
    rpcUrl: stringValue(raw, "rpc-url"),
    dryRun: Boolean(raw.get("dry-run") ?? !raw.get("send")),
    send: Boolean(raw.get("send") ?? false),
    help: Boolean(raw.get("help") ?? false),
    parent: stringValue(raw, "parent"),
    agent: stringValue(raw, "agent"),
    issuer: stringValue(raw, "issuer"),
    payer: stringValue(raw, "payer"),
    scope: stringValue(raw, "scope"),
    mandate: stringValue(raw, "mandate"),
    mandateJson: stringValue(raw, "mandate-json"),
    mandateMode,
    goldrushJson: stringValue(raw, "goldrush-json"),
    solanaRpcJson: stringValue(raw, "solana-rpc-json"),
    oriHistoryJson: stringValue(raw, "ori-history-json"),
    engineId: stringValue(raw, "engine-id"),
    algorithmHash: stringValue(raw, "algorithm-hash"),
    issuedAt: integerValue(raw, "issued-at") ?? Math.floor(Date.now() / 1000),
    expiresInSeconds: integerValue(raw, "expires-in-seconds") ?? 7 * 24 * 60 * 60,
  };
}

function loadAdapterEvidence(options: CliOptions): AdapterEvidence[] {
  const goldrush = options.goldrushJson
    ? GoldRushAdapter.normalizeWalletSnapshot(readJson<GoldRushWalletSnapshot>(options.goldrushJson))
    : GoldRushAdapter.normalizeWalletSnapshot(sampleGoldRushSnapshot());
  const solanaRpc = options.solanaRpcJson
    ? SolanaRpcAdapter.normalizeSnapshot(readJson<SolanaRpcWalletSnapshot>(options.solanaRpcJson))
    : SolanaRpcAdapter.normalizeSnapshot(sampleSolanaRpcSnapshot());
  const oriHistory = options.oriHistoryJson
    ? OriHistoryAdapter.normalizeHistory(readJson<OriHistorySnapshot>(options.oriHistoryJson))
    : OriHistoryAdapter.normalizeHistory({});

  return [goldrush, solanaRpc, oriHistory];
}

function loadMandate(options: CliOptions, scopeHash: Uint8Array): CommitmentInput {
  if (options.mandateJson) {
    return readJson<CommitmentInput>(options.mandateJson);
  }

  return {
    standard: "ori-mandate-v0",
    version: "0.1",
    mandate_context_mode: options.mandateMode,
    scope_hash: bytesToHex(scopeHash),
    allowed_action_classes: ["read", "quote", "propose", "rebalance_small"],
    policy_commitment: options.mandate ?? "demo bounded rebalance mandate",
    created_at: options.issuedAt,
  };
}

function sampleGoldRushSnapshot(): GoldRushWalletSnapshot {
  return {
    chainName: "solana-mainnet",
    balances: [
      { contractTickerSymbol: "SOL", quote: 18_000 },
      { contractTickerSymbol: "USDC", quote: 6_500 },
      { contractTickerSymbol: "JITO", quote: 1_200 },
    ],
    transactionCount: 950,
    activeDays: 180,
    firstSeenAt: "2024-01-01T00:00:00Z",
    lastSeenAt: "2026-01-01T00:00:00Z",
    protocolInteractions: [
      { name: "staking", transactionCount: 25, qualityScore: 85 },
      { name: "lending", transactionCount: 10, qualityScore: 80 },
      { name: "governance", transactionCount: 3, qualityScore: 75 },
    ],
  };
}

function sampleSolanaRpcSnapshot(): SolanaRpcWalletSnapshot {
  const currentBlockTime = 1_735_689_600;
  return {
    lamports: 25 * web3.LAMPORTS_PER_SOL,
    signatureCount: 700,
    tokenAccountCount: 12,
    knownProgramInteractionCount: 9,
    firstSignatureBlockTime: currentBlockTime - 365 * 86_400,
    currentBlockTime,
  };
}

function printUsage() {
  console.log(`Ori dry-run issuance

Usage:
  npm run demo:issue -- --cluster localnet --dry-run
  npm run demo:issue -- --cluster localnet --send --parent <pubkey> --agent <pubkey>

Options:
  --cluster localnet|devnet
  --parent <public-key>
  --agent <public-key>
  --issuer <public-key>
  --payer <public-key>
  --scope <string-or-json>
  --mandate <string-or-json>
  --mandate-json <path>
  --mandate-mode public_declared|private_disclosed|commitment_only|missing_or_unstable
  --goldrush-json <path>
  --solana-rpc-json <path>
  --ori-history-json <path>
  --engine-id <hex32-or-label>
  --algorithm-hash <hex32-or-label>
  --issued-at <unix-seconds>
  --expires-in-seconds <seconds>

Dry-run is the default. Send mode requires ANCHOR_WALLET, localnet/devnet, simulation success,
and an interactive confirmation phrase before the transaction is submitted.
`);
}

function parsePublicKeyOrGenerate(value: string | undefined): { publicKey: web3.PublicKey; generated: boolean } {
  if (value) {
    return { publicKey: new web3.PublicKey(value), generated: false };
  }

  return { publicKey: web3.Keypair.generate().publicKey, generated: true };
}

function bytes32Option(value: string | undefined, fallbackLabel: string): Uint8Array {
  const source = value ?? fallbackLabel;
  if (/^(0x)?[0-9a-fA-F]{64}$/.test(source)) {
    return new Uint8Array(Buffer.from(source.startsWith("0x") ? source.slice(2) : source, "hex"));
  }

  return sha256Bytes(Buffer.from(source, "utf8"));
}

function random32(): Uint8Array {
  return new Uint8Array(randomBytes(32));
}

function parseJsonOrString(value: string): CommitmentInput {
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

function readJson<T>(path: string): T {
  if (!existsSync(path)) {
    throw new Error(`JSON file not found: ${path}`);
  }

  return JSON.parse(readFileSync(path, "utf8")) as T;
}

function stringValue(raw: Map<string, string | boolean>, key: string): string | undefined {
  const value = raw.get(key);
  return typeof value === "string" ? value : undefined;
}

function integerValue(raw: Map<string, string | boolean>, key: string): number | undefined {
  const value = stringValue(raw, key);
  if (value === undefined) {
    return undefined;
  }

  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    throw new Error(`--${key} must be a non-negative integer`);
  }

  return parsed;
}

function defaultRpcUrl(cluster: "localnet" | "devnet"): string {
  return cluster === "localnet" ? "http://127.0.0.1:8899" : "https://api.devnet.solana.com";
}

function isMandateMode(value: string): value is OarsMandateContextMode {
  return [
    "public_declared",
    "private_disclosed",
    "commitment_only",
    "missing_or_unstable",
  ].includes(value);
}

function validateSendInputs(
  options: CliOptions,
  parent: { publicKey: web3.PublicKey; generated: boolean },
  agent: { publicKey: web3.PublicKey; generated: boolean },
  issuer: { publicKey: web3.PublicKey; generated: boolean },
  payer: web3.PublicKey
) {
  if (!options.send) {
    return;
  }

  if (options.dryRun) {
    throw new Error("--send and --dry-run cannot be used together");
  }

  if (parent.generated || agent.generated) {
    throw new Error("--send requires explicit --parent and --agent public keys");
  }

  if (options.issuer && options.issuer !== issuer.publicKey.toBase58()) {
    throw new Error("--send uses ANCHOR_WALLET as issuer; remove --issuer or set it to the wallet public key");
  }

  if (options.payer && options.payer !== payer.toBase58()) {
    throw new Error("--send uses ANCHOR_WALLET as payer; remove --payer or set it to the wallet public key");
  }
}

async function simulateConfirmAndSend(
  provider: AnchorProvider,
  issueCredentialInput: IssueCredentialInput,
  cluster: "localnet" | "devnet"
) {
  const { OriClient } = await import("../sdk/src/client");
  const client = OriClient.fromProvider(provider);
  const builder = client.issueCredential(issueCredentialInput);
  const pubkeys = await builder.pubkeys();

  console.log("\nPreflight transaction pubkeys:");
  console.log(JSON.stringify(toBase58Record(pubkeys), null, 2));
  console.log("\nSimulating issueCredential transaction...");

  const simulation = await builder.simulate({ commitment: "confirmed" });
  console.log(JSON.stringify({
    simulation_ok: true,
    logs: simulation.raw,
  }, null, 2));

  const confirmation = await promptForConfirmation(cluster, provider.wallet.publicKey.toBase58());
  if (confirmation !== "SEND") {
    throw new Error("confirmation failed; transaction was not sent");
  }

  const signature = await builder.rpc({ commitment: "confirmed" });
  await confirmSignature(provider, signature);
  console.log(JSON.stringify({
    sent: true,
    cluster,
    signature,
  }, null, 2));
}

async function confirmSignature(provider: AnchorProvider, signature: string) {
  const latestBlockhash = await provider.connection.getLatestBlockhash("confirmed");
  const confirmation = await provider.connection.confirmTransaction({
    signature,
    blockhash: latestBlockhash.blockhash,
    lastValidBlockHeight: latestBlockhash.lastValidBlockHeight,
  }, "confirmed");

  if (confirmation.value.err) {
    throw new Error(`transaction failed confirmation: ${JSON.stringify(confirmation.value.err)}`);
  }
}

async function promptForConfirmation(cluster: "localnet" | "devnet", wallet: string): Promise<string> {
  if (!process.stdin.isTTY) {
    throw new Error("interactive terminal required for --send confirmation");
  }

  const rl = createInterface({ input, output });
  try {
    console.log(`\nReady to submit on ${cluster} with wallet ${wallet}.`);
    return (await question(rl, 'Type "SEND" to sign and submit this transaction: ')).trim();
  } finally {
    rl.close();
  }
}

function question(rl: ReturnType<typeof createInterface>, prompt: string): Promise<string> {
  return new Promise((resolve) => {
    rl.question(prompt, resolve);
  });
}

function toBase58Record(value: unknown): unknown {
  if (value instanceof web3.PublicKey) {
    return value.toBase58();
  }

  if (Array.isArray(value)) {
    return value.map(toBase58Record);
  }

  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(
      Object.entries(value).map(([key, child]) => [key, toBase58Record(child)])
    );
  }

  return value;
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
