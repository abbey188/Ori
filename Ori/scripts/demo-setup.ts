import { createInterface } from "readline";
import { stdin as input, stdout as output } from "process";
import { AnchorProvider, web3 } from "@coral-xyz/anchor";

import { OriClient } from "../sdk/src/client";
import { ORI_PROGRAM_ID } from "../sdk/src/constants";
import { CommitmentInput, bytesToHex, deriveScopeHash, sha256Bytes } from "../sdk/src/crypto";
import { deriveConfigPda, deriveProtocolPda, deriveScoringEnginePda } from "../sdk/src/pdas";

interface CliOptions {
  cluster: "localnet" | "devnet";
  rpcUrl?: string;
  dryRun: boolean;
  send: boolean;
  help: boolean;
  engineId?: string;
  algorithmHash?: string;
  metadataUriHash?: string;
  engineVersion: number;
  scope?: string;
  protocolId?: string;
  protocolNameHash?: string;
  maxActiveCredentials: number;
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

  const rpcUrl = options.rpcUrl ?? defaultRpcUrl(options.cluster);
  const engineId = bytes32Option(options.engineId, "ori-reference-oars-engine-v0.1");
  const algorithmHash = bytes32Option(options.algorithmHash, "ori-oars-v0.1-reference-formula");
  const metadataUriHash = bytes32Option(options.metadataUriHash, "ori-oars-v0.1-metadata");
  const scopeDescriptor = parseJsonOrString(options.scope ?? "ori-default-agent-context:v1");
  const scopeHash = deriveScopeHash(scopeDescriptor);
  const protocolId = bytes32Option(options.protocolId, "ori-default-agent-context-protocol-v0.1");
  const protocolNameHash = bytes32Option(options.protocolNameHash, "ori-demo-protocol");
  const configPda = deriveConfigPda()[0];
  const scoringEnginePda = deriveScoringEnginePda(engineId)[0];
  const protocolPda = deriveProtocolPda(protocolId)[0];
  const provider = options.send ? AnchorProvider.local(rpcUrl, { commitment: "confirmed" }) : undefined;
  const authority = provider?.wallet.publicKey ?? web3.Keypair.generate().publicKey;

  const summary = {
    dry_run: !options.send,
    send_requested: options.send,
    cluster: options.cluster,
    rpc_url: rpcUrl,
    program_id: ORI_PROGRAM_ID.toBase58(),
    authority: authority.toBase58(),
    authority_source: options.send ? "ANCHOR_WALLET" : "generated_demo_pubkey",
    derived_accounts: {
      config: configPda.toBase58(),
      scoring_engine: scoringEnginePda.toBase58(),
      protocol: protocolPda.toBase58(),
    },
    setup_plan: {
      initialize_config: {
        admin: authority.toBase58(),
        max_active_credentials: options.maxActiveCredentials,
      },
      register_scoring_engine: {
        engine_id: bytesToHex(engineId),
        authority: authority.toBase58(),
        algorithm_hash: bytesToHex(algorithmHash),
        metadata_uri_hash: bytesToHex(metadataUriHash),
        version: options.engineVersion,
      },
      register_protocol: {
        protocol_id: bytesToHex(protocolId),
        authority: authority.toBase58(),
        scope_hash: bytesToHex(scopeHash),
        name_hash: bytesToHex(protocolNameHash),
      },
    },
  };

  console.log(JSON.stringify(summary, null, 2));

  if (!options.send) {
    console.log("\nDry run only. No transaction was signed or sent.");
    return;
  }

  await setupRegistry({
    provider: provider!,
    options,
    engineId,
    algorithmHash,
    metadataUriHash,
    protocolId,
    scopeHash,
    protocolNameHash,
  });
}

async function setupRegistry(input: {
  provider: AnchorProvider;
  options: CliOptions;
  engineId: Uint8Array;
  algorithmHash: Uint8Array;
  metadataUriHash: Uint8Array;
  protocolId: Uint8Array;
  scopeHash: Uint8Array;
  protocolNameHash: Uint8Array;
}) {
  const client = OriClient.fromProvider(input.provider);
  const authority = input.provider.wallet.publicKey;
  const config = client.configPda();
  const scoringEngine = client.scoringEnginePda(input.engineId);
  const protocol = client.protocolPda(input.protocolId);

  const configExists = await anchorAccountExists(
    input.provider,
    config,
    () => client.fetchConfig(config),
    "ConfigAccount"
  );
  if (configExists) {
    console.log(`\nSkipping initializeConfig; config exists at ${config.toBase58()}.`);
  } else {
    await simulateConfirmAndSend({
      name: "initializeConfig",
      builder: client.initializeConfig({
        admin: authority,
        maxActiveCredentials: input.options.maxActiveCredentials,
      }),
      provider: input.provider,
      cluster: input.options.cluster,
    });
  }

  const scoringEngineExists = await anchorAccountExists(
    input.provider,
    scoringEngine,
    () => client.fetchScoringEngineAt(scoringEngine),
    "ScoringEngineAccount"
  );
  if (scoringEngineExists) {
    console.log(`\nSkipping registerScoringEngine; engine exists at ${scoringEngine.toBase58()}.`);
  } else {
    await simulateConfirmAndSend({
      name: "registerScoringEngine",
      builder: client.registerScoringEngine({
        engineId: input.engineId,
        authority,
        algorithmHash: input.algorithmHash,
        metadataUriHash: input.metadataUriHash,
        version: input.options.engineVersion,
        admin: authority,
      }),
      provider: input.provider,
      cluster: input.options.cluster,
    });
  }

  const protocolExists = await anchorAccountExists(
    input.provider,
    protocol,
    () => client.fetchProtocolAt(protocol),
    "ProtocolAccount"
  );
  if (protocolExists) {
    console.log(`\nSkipping registerProtocol; protocol exists at ${protocol.toBase58()}.`);
  } else {
    await simulateConfirmAndSend({
      name: "registerProtocol",
      builder: client.registerProtocol({
        protocolId: input.protocolId,
        authority,
        scopeHash: input.scopeHash,
        nameHash: input.protocolNameHash,
      }),
      provider: input.provider,
      cluster: input.options.cluster,
    });
  }

  console.log(JSON.stringify({
    setup_complete: true,
    cluster: input.options.cluster,
    config: config.toBase58(),
    scoring_engine: scoringEngine.toBase58(),
    protocol: protocol.toBase58(),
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
    engineId: stringValue(raw, "engine-id"),
    algorithmHash: stringValue(raw, "algorithm-hash"),
    metadataUriHash: stringValue(raw, "metadata-uri-hash"),
    engineVersion: integerValue(raw, "engine-version") ?? 1,
    scope: stringValue(raw, "scope"),
    protocolId: stringValue(raw, "protocol-id"),
    protocolNameHash: stringValue(raw, "protocol-name-hash"),
    maxActiveCredentials: integerValue(raw, "max-active-credentials") ?? 3,
  };
}

function validateOptions(options: CliOptions) {
  if (options.send && options.dryRun) {
    throw new Error("--send and --dry-run cannot be used together");
  }

  if (!Number.isInteger(options.engineVersion) || options.engineVersion < 0 || options.engineVersion > 255) {
    throw new Error("--engine-version must be an integer from 0 to 255");
  }

  if (
    !Number.isInteger(options.maxActiveCredentials) ||
    options.maxActiveCredentials < 1 ||
    options.maxActiveCredentials > 255
  ) {
    throw new Error("--max-active-credentials must be an integer from 1 to 255");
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

async function anchorAccountExists(
  provider: AnchorProvider,
  account: web3.PublicKey,
  fetcher: () => Promise<unknown>,
  label: string
): Promise<boolean> {
  const info = await provider.connection.getAccountInfo(account, "confirmed");
  if (info === null) {
    return false;
  }

  try {
    await fetcher();
    return true;
  } catch (error) {
    throw new Error(
      `${label} PDA ${account.toBase58()} has account data but cannot be decoded as ${label}: ${
        error instanceof Error ? error.message : String(error)
      }`
    );
  }
}

function printUsage() {
  console.log(`Ori localnet/devnet setup

Usage:
  npm run demo:setup -- --cluster localnet --dry-run
  npm run demo:setup -- --cluster localnet --send

Options:
  --cluster localnet|devnet
  --rpc-url <url>
  --engine-id <hex32-or-label>
  --algorithm-hash <hex32-or-label>
  --metadata-uri-hash <hex32-or-label>
  --engine-version <0-255>
  --scope <string-or-json>
  --protocol-id <hex32-or-label>
  --protocol-name-hash <hex32-or-label>
  --max-active-credentials <1-255>

Dry-run is the default. Send mode uses ANCHOR_WALLET as admin, scoring-engine authority,
protocol authority, and fee payer. It skips existing setup accounts, simulates each missing
transaction, and requires typing SEND before submission.
`);
}

function bytes32Option(value: string | undefined, fallbackLabel: string): Uint8Array {
  const source = value ?? fallbackLabel;
  if (/^(0x)?[0-9a-fA-F]{64}$/.test(source)) {
    return new Uint8Array(Buffer.from(source.startsWith("0x") ? source.slice(2) : source, "hex"));
  }

  return sha256Bytes(Buffer.from(source, "utf8"));
}

function parseJsonOrString(value: string): CommitmentInput {
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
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

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
