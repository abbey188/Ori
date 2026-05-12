import { createInterface } from "readline";
import { stdin as input, stdout as output } from "process";
import { AnchorProvider, BN, web3 } from "@coral-xyz/anchor";

import { OriClient } from "../sdk/src/client";
import { ORI_PROGRAM_ID, SLASH_FREEZE, SLASH_RISK, SLASH_WARNING } from "../sdk/src/constants";
import { bytes32, bytesToHex, sha256Bytes } from "../sdk/src/crypto";
import {
  deriveCredentialPda,
  deriveAuthorityReputationPda,
  deriveNullifierPda,
  deriveProtocolPda,
  deriveProtocolStatsPda,
} from "../sdk/src/pdas";

interface CliOptions {
  cluster: "localnet" | "devnet";
  rpcUrl?: string;
  dryRun: boolean;
  send: boolean;
  help: boolean;
  credentialId?: string;
  protocolId?: string;
  severity: number;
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

  validateOptions(options);

  const credentialId = bytes32(options.credentialId!, "credentialId");
  const protocolId = bytes32Option(options.protocolId, "ori-default-agent-context-protocol-v0.1");
  const rpcUrl = options.rpcUrl ?? defaultRpcUrl(options.cluster);
  const provider = options.send ? AnchorProvider.local(rpcUrl, { commitment: "confirmed" }) : undefined;
  const client = provider ? OriClient.fromProvider(provider) : undefined;
  const authority = provider?.wallet.publicKey ?? web3.Keypair.generate().publicKey;
  const credentialPda = deriveCredentialPda(credentialId)[0];
  const protocolPda = deriveProtocolPda(protocolId)[0];
  const statsPda = deriveProtocolStatsPda(protocolId, credentialId)[0];
  const fetchedCredential = client ? await client.fetchCredentialAt(credentialPda) as any : undefined;
  const scopeNullifier = fetchedCredential
    ? Uint8Array.from(fetchedCredential.scopeNullifier)
    : undefined;
  const authorityHash = fetchedCredential
    ? Uint8Array.from(fetchedCredential.authorityHash)
    : undefined;
  const nullifierPda = scopeNullifier
    ? deriveNullifierPda(scopeNullifier)[0]
    : undefined;
  const authorityRepPda = authorityHash
    ? deriveAuthorityReputationPda(authorityHash)[0]
    : undefined;

  console.log(JSON.stringify({
    dry_run: !options.send,
    send_requested: options.send,
    cluster: options.cluster,
    rpc_url: rpcUrl,
    program_id: ORI_PROGRAM_ID.toBase58(),
    authority: authority.toBase58(),
    authority_source: options.send ? "ANCHOR_WALLET" : "generated_demo_pubkey",
    instruction_summary: {
      name: "slashCredential",
      severity: options.severity,
      severity_label: severityLabel(options.severity),
      credential_id: bytesToHex(credentialId),
      protocol_id: bytesToHex(protocolId),
      scope_nullifier: scopeNullifier ? bytesToHex(scopeNullifier) : "fetches from credential in send mode",
      accounts: {
        credential: credentialPda.toBase58(),
        nullifier: nullifierPda?.toBase58() ?? "fetches from credential in send mode",
        protocol: protocolPda.toBase58(),
        stats: statsPda.toBase58(),
        authority_rep: authorityRepPda?.toBase58() ?? "fetches from credential in send mode",
        authority: authority.toBase58(),
        payer: authority.toBase58(),
        system_program: web3.SystemProgram.programId.toBase58(),
      },
    },
  }, null, 2));

  if (!options.send) {
    console.log("\nDry run only. No transaction was signed or sent.");
    return;
  }

  await simulateConfirmAndSend({
    name: "slashCredential",
    builder: client!.slashCredential({
      credentialId,
      protocolId,
      severity: options.severity,
      authority,
      scopeNullifier: scopeNullifier!,
      authorityHash,
    }),
    provider: provider!,
    cluster: options.cluster,
  });

  const credential = await client!.fetchCredential(credentialId) as any;
  const stats = await client!.fetchProtocolStats(protocolId, credentialId) as any;
  const authorityRep = await client!.fetchAuthorityReputation(authorityHash!) as any;
  console.log(JSON.stringify({
    post_state: {
      credential: credentialPda.toBase58(),
      status: credential.status,
      slash_count: bnToNumber(credential.slashCount),
      performance_count: bnToNumber(credential.performanceCount),
      positive_count: bnToNumber(credential.positiveCount),
      negative_count: bnToNumber(credential.negativeCount),
      protocol_stats: {
        stats: statsPda.toBase58(),
        positive_count: bnToNumber(stats.positiveCount),
        negative_count: bnToNumber(stats.negativeCount),
        slash_count: bnToNumber(stats.slashCount),
        last_outcome_at: bnToNumber(stats.lastOutcomeAt),
      },
      authority_reputation: {
        authority_rep: authorityRepPda?.toBase58(),
        total_slashes: bnToNumber(authorityRep.totalSlashes),
        severe_slashes: bnToNumber(authorityRep.severeSlashes),
        warning_slashes: bnToNumber(authorityRep.warningSlashes),
        risk_slashes: bnToNumber(authorityRep.riskSlashes),
        authority_status: authorityRep.authorityStatus,
      },
      verify_effect: options.severity === SLASH_FREEZE
        ? "credential is frozen and verifyCredential.is_valid becomes false"
        : "credential remains active, but verifyCredential.not_slashed becomes false",
    },
  }, null, 2));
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

  return {
    cluster,
    rpcUrl: stringValue(raw, "rpc-url"),
    dryRun: Boolean(raw.get("dry-run") ?? !raw.get("send")),
    send: Boolean(raw.get("send") ?? false),
    help: Boolean(raw.get("help") ?? false),
    credentialId: stringValue(raw, "credential-id"),
    protocolId: stringValue(raw, "protocol-id"),
    severity: integerValue(raw, "severity") ?? SLASH_WARNING,
  };
}

function validateOptions(options: CliOptions) {
  if (options.send && options.dryRun) {
    throw new Error("--send and --dry-run cannot be used together");
  }

  if (!options.credentialId) {
    throw new Error("--credential-id is required");
  }

  if (![SLASH_WARNING, SLASH_RISK, SLASH_FREEZE].includes(options.severity)) {
    throw new Error("--severity must be 0, 1, or 2");
  }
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

  const simulation = await input.builder.simulate({ commitment: "confirmed" });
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

function printUsage() {
  console.log(`Ori slash demo

Usage:
  npm run demo:slash -- --cluster localnet --send --credential-id <hex32> --severity 0
  npm run demo:slash -- --cluster localnet --send --credential-id <hex32> --severity 2

Options:
  --cluster localnet|devnet
  --rpc-url <url>
  --credential-id <hex32>
  --protocol-id <hex32-or-label>
  --severity 0|1|2

Severity:
  0 warning  increments slash counters; credential remains technically active
  1 risk     increments slash counters; credential remains technically active
  2 freeze   increments slash counters and freezes the credential

Dry-run is the default. Send mode uses ANCHOR_WALLET as protocol authority and payer, simulates
first, and requires typing SEND before submission.
`);
}

function bytes32Option(value: string | undefined, fallbackLabel: string): Uint8Array {
  const source = value ?? fallbackLabel;
  if (/^(0x)?[0-9a-fA-F]{64}$/.test(source)) {
    return new Uint8Array(Buffer.from(source.startsWith("0x") ? source.slice(2) : source, "hex"));
  }

  return sha256Bytes(Buffer.from(source, "utf8"));
}

function defaultRpcUrl(cluster: "localnet" | "devnet"): string {
  return cluster === "localnet" ? "http://127.0.0.1:8899" : "https://api.devnet.solana.com";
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

function severityLabel(severity: number): string {
  if (severity === SLASH_WARNING) {
    return "warning";
  }
  if (severity === SLASH_RISK) {
    return "risk";
  }
  return "freeze";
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

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
