import { randomBytes } from "crypto";
import { createInterface } from "readline";
import { stdin as input, stdout as output } from "process";
import { AnchorProvider, BN, web3 } from "@coral-xyz/anchor";

import { OriClient } from "../sdk/src/client";
import { ORI_PROGRAM_ID, SLASH_FREEZE } from "../sdk/src/constants";
import { bytes32, bytesToHex, sha256Bytes } from "../sdk/src/crypto";
import {
  deriveAuthorityReputationPda,
  deriveCredentialPda,
  deriveNullifierPda,
  deriveProtocolPda,
  deriveProtocolStatsPda,
} from "../sdk/src/pdas";
import { loadLocalEnv } from "./local-env";

loadLocalEnv();

interface CliOptions {
  cluster: "localnet" | "devnet";
  rpcUrl?: string;
  credentialId?: string;
  protocolId?: string;
  send: boolean;
  help: boolean;
}

interface SafeSendBuilder {
  pubkeys(): Promise<unknown>;
  simulate(options?: { commitment?: "confirmed" }): Promise<{ raw: unknown }>;
  rpc(options?: { commitment?: "confirmed" }): Promise<string>;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    printUsage();
    return;
  }
  if (!options.credentialId) {
    throw new Error("--credential-id is required");
  }
  if (!options.send) {
    throw new Error("demo:authority-rep requires --send because it proves on-chain state transition");
  }

  const credentialId = bytes32(options.credentialId, "credentialId");
  const protocolId = bytes32Option(options.protocolId, "ori-default-agent-context-protocol-v0.1");
  const rpcUrl = options.rpcUrl ?? defaultRpcUrl(options.cluster);
  const provider = AnchorProvider.local(rpcUrl, { commitment: "confirmed" });
  const client = OriClient.fromProvider(provider);
  const authority = provider.wallet.publicKey;
  const credentialPda = deriveCredentialPda(credentialId)[0];
  const credentialBefore = await client.fetchCredentialAt(credentialPda) as any;
  const authorityHash = Uint8Array.from(credentialBefore.authorityHash);
  const scopeNullifier = Uint8Array.from(credentialBefore.scopeNullifier);
  const scopeHash = Uint8Array.from(credentialBefore.scopeHash);
  const mandateHash = Uint8Array.from(credentialBefore.mandateHash);
  const scoringEngine = credentialBefore.scoringEngine as web3.PublicKey;
  const authorityRepPda = deriveAuthorityReputationPda(authorityHash)[0];
  const statsPda = deriveProtocolStatsPda(protocolId, credentialId)[0];
  const authorityRepBefore = await client.fetchAuthorityReputation(authorityHash) as any;
  const expectedCredentialSlashCount = bnToNumber(credentialBefore.slashCount) + 1;
  const expectedAuthoritySlashCount = bnToNumber(authorityRepBefore.totalSlashes) + 1;

  console.log(JSON.stringify({
    cluster: options.cluster,
    rpc_url: rpcUrl,
    program_id: ORI_PROGRAM_ID.toBase58(),
    proof: "credential slash propagates to anonymous authority reputation and blocks high-tier reissue",
    input_credential: {
      credential_id: bytesToHex(credentialId),
      credential_pda: credentialPda.toBase58(),
      status_before: credentialBefore.status,
      score_tier_before: credentialBefore.scoreTier,
      authority_hash: bytesToHex(authorityHash),
      authority_rep: authorityRepPda.toBase58(),
    },
    slash_accounts: {
      credential: credentialPda.toBase58(),
      nullifier: deriveNullifierPda(scopeNullifier)[0].toBase58(),
      protocol: deriveProtocolPda(protocolId)[0].toBase58(),
      stats: statsPda.toBase58(),
      authority_rep: authorityRepPda.toBase58(),
      authority: authority.toBase58(),
    },
  }, null, 2));

  await simulateConfirmAndSend({
    name: "slashCredential(FREEZE)",
    builder: client.slashCredential({
      credentialId,
      protocolId,
      severity: SLASH_FREEZE,
      authority,
      scopeNullifier,
      authorityHash,
    }),
    provider,
    cluster: options.cluster,
  });

  const { credentialAfter, authorityRep } = await waitForSlashState({
    client,
    credentialPda,
    authorityHash,
    expectedCredentialSlashCount,
    expectedAuthoritySlashCount,
  });

  const attemptedCredentialId = random32();
  const attemptedScopeNullifier = sha256Bytes(Buffer.concat([
    Buffer.from("ori-authority-rep-demo-reissue:v1", "utf8"),
    Buffer.from(authorityHash),
    Buffer.from(attemptedCredentialId),
  ]));
  const highTierIssue = client.issueCredential({
    engineId: bytes32Option(undefined, "ori-reference-oars-engine-v0.1"),
    issuer: authority,
    payer: authority,
    credentialId: attemptedCredentialId,
    agentWallet: credentialBefore.agentWallet as web3.PublicKey,
    authorityHash,
    scopeNullifier: attemptedScopeNullifier,
    scoreTier: 3,
    riskBand: 0,
    mandateHash,
    scopeHash,
    scoreCommitment: sha256Bytes(Buffer.concat([
      Buffer.from("blocked-high-tier-reissue", "utf8"),
      Buffer.from(attemptedCredentialId),
    ])),
    expiresAt: Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60,
    scoringEngine,
  });

  let highTierBlocked = false;
  let highTierError = "";
  try {
    await highTierIssue.simulate({ commitment: "confirmed" });
  } catch (error) {
    highTierBlocked = true;
    highTierError = extractError(error);
  }

  console.log(JSON.stringify({
    post_slash_state: {
      credential_status: credentialAfter.status,
      credential_slash_count: bnToNumber(credentialAfter.slashCount),
      authority_reputation: {
        authority_rep: authorityRepPda.toBase58(),
        authority_status: authorityRep.authorityStatus,
        total_credentials_issued: bnToNumber(authorityRep.totalCredentialsIssued),
        active_credentials: bnToNumber(authorityRep.activeCredentials),
        total_slashes: bnToNumber(authorityRep.totalSlashes),
        severe_slashes: bnToNumber(authorityRep.severeSlashes),
      },
    },
    high_tier_reissue_probe: {
      attempted_credential_id: bytesToHex(attemptedCredentialId),
      attempted_score_tier: 3,
      expected_result: "AuthorityFlaggedTierExceeded",
      blocked: highTierBlocked,
      error_summary: highTierError,
    },
    conclusion: highTierBlocked
      ? "authority accountability is enforced: the anonymous backing authority is flagged and cannot issue high-tier credentials"
      : "unexpected: high-tier issuance simulation succeeded for a flagged authority",
  }, null, 2));
}

async function simulateConfirmAndSend(input: {
  name: string;
  builder: SafeSendBuilder;
  provider: AnchorProvider;
  cluster: "localnet" | "devnet";
}) {
  const pubkeys = await input.builder.pubkeys();
  console.log(`\nPreflight transaction pubkeys for ${input.name}:`);
  console.log(JSON.stringify(toBase58Record(pubkeys), null, 2));
  console.log(`\nSimulating ${input.name} transaction...`);

  let simulation: Awaited<ReturnType<SafeSendBuilder["simulate"]>>;
  try {
    simulation = await input.builder.simulate({ commitment: "confirmed" });
  } catch (error) {
    console.error(`\n${input.name} simulation failed before submission.`);
    printDetailedError(error);
    throw error;
  }
  console.log(JSON.stringify({
    instruction: input.name,
    simulation_ok: true,
    logs: simulation.raw,
  }, null, 2));

  const confirmation = await promptForConfirmation(
    input.name,
    input.cluster,
    input.provider.wallet.publicKey.toBase58()
  );
  if (confirmation !== "SEND") {
    throw new Error("confirmation failed; transaction was not sent");
  }

  const signature = await input.builder.rpc({ commitment: "confirmed" });
  await confirmSignature(input.provider, signature);
  console.log(JSON.stringify({
    sent: true,
    instruction: input.name,
    cluster: input.cluster,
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

async function waitForSlashState(input: {
  client: OriClient;
  credentialPda: web3.PublicKey;
  authorityHash: Uint8Array;
  expectedCredentialSlashCount: number;
  expectedAuthoritySlashCount: number;
}) {
  let credentialAfter: any;
  let authorityRep: any;

  for (let attempt = 0; attempt < 12; attempt += 1) {
    credentialAfter = await input.client.fetchCredentialAt(input.credentialPda) as any;
    authorityRep = await input.client.fetchAuthorityReputation(input.authorityHash) as any;

    if (
      bnToNumber(credentialAfter.slashCount) >= input.expectedCredentialSlashCount &&
      bnToNumber(authorityRep.totalSlashes) >= input.expectedAuthoritySlashCount
    ) {
      return { credentialAfter, authorityRep };
    }

    await sleep(1000);
  }

  return { credentialAfter, authorityRep };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseArgs(args: string[]): CliOptions {
  const raw = new Map<string, string | boolean>();

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (!arg.startsWith("--")) {
      throw new Error(`unexpected positional argument: ${arg}`);
    }

    const [flag, inlineValue] = arg.slice(2).split("=", 2);
    if (["send", "help"].includes(flag)) {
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

  return {
    cluster,
    rpcUrl: stringValue(raw, "rpc-url"),
    credentialId: stringValue(raw, "credential-id"),
    protocolId: stringValue(raw, "protocol-id"),
    send: Boolean(raw.get("send") ?? false),
    help: Boolean(raw.get("help") ?? false),
  };
}

function printUsage() {
  console.log(`Ori authority reputation demo

Usage:
  npm run demo:authority-rep -- --cluster devnet --credential-id <hex32> --send

This script freezes a credential, fetches the authority reputation account, then simulates
a tier-3 reissue from the same anonymous authority and expects it to be blocked.
`);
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

function defaultRpcUrl(cluster: "localnet" | "devnet"): string {
  return cluster === "localnet" ? "http://127.0.0.1:8899" : "https://api.devnet.solana.com";
}

function stringValue(raw: Map<string, string | boolean>, key: string): string | undefined {
  const value = raw.get(key);
  return typeof value === "string" ? value : undefined;
}

async function promptForConfirmation(
  instructionName: string,
  cluster: "localnet" | "devnet",
  wallet: string
): Promise<string> {
  if (!process.stdin.isTTY) {
    throw new Error("interactive terminal required for --send confirmation");
  }

  const rl = createInterface({ input, output });
  try {
    console.log(`\nReady to submit ${instructionName} on ${cluster} with wallet ${wallet}.`);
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

function bnToNumber(value: BN | number): number {
  if (BN.isBN(value)) {
    return value.toNumber();
  }

  return value;
}

function extractError(error: unknown): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }

  const details = error as Record<string, unknown>;
  const simulationResponse = details?.simulationResponse;
  if (isRecord(simulationResponse)) {
    const logs = Array.isArray(simulationResponse.logs)
      ? simulationResponse.logs.map((entry) => String(entry))
      : [];
    const anchorLog = logs.find((entry) => entry.includes("AnchorError"));
    if (anchorLog) {
      return anchorLog.replace(/^Program log:\s*/, "");
    }

    if (simulationResponse.err !== undefined) {
      return `simulation failed: ${JSON.stringify(simulationResponse.err)}`;
    }
  }

  return String(error);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

main().catch((error) => {
  printDetailedError(error);
  process.exit(1);
});

function printDetailedError(error: unknown) {
  if (error instanceof Error) {
    console.error(error.message || error.name || "Unknown Error");
    if (error.stack) {
      console.error(error.stack);
    }
  } else {
    console.error(error);
  }

  const details = error as Record<string, unknown>;
  for (const key of ["logs", "errorLogs", "simulationResponse", "transactionMessage"]) {
    if (details && details[key] !== undefined) {
      console.error(`${key}: ${JSON.stringify(details[key], null, 2)}`);
    }
  }
}
