import { createInterface } from "readline";
import { stdin as input, stdout as output } from "process";
import { AnchorProvider, BN, web3 } from "@coral-xyz/anchor";

import { OriClient } from "../sdk/src/client";
import { ORI_PROGRAM_ID } from "../sdk/src/constants";
import { bytes32, bytesToHex } from "../sdk/src/crypto";
import {
  deriveAuthorityReputationPda,
  deriveCredentialPda,
  deriveNullifierPda,
} from "../sdk/src/pdas";

interface CliOptions {
  cluster: "localnet" | "devnet";
  rpcUrl?: string;
  dryRun: boolean;
  send: boolean;
  help: boolean;
  credentialId?: string;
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
  const rpcUrl = options.rpcUrl ?? defaultRpcUrl(options.cluster);
  const provider = options.send ? AnchorProvider.local(rpcUrl, { commitment: "confirmed" }) : undefined;
  const client = provider ? OriClient.fromProvider(provider) : undefined;
  const parent = provider?.wallet.publicKey ?? web3.Keypair.generate().publicKey;
  const credentialPda = deriveCredentialPda(credentialId)[0];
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
    parent_signer: parent.toBase58(),
    parent_source: options.send ? "ANCHOR_WALLET" : "generated_demo_pubkey",
    instruction_summary: {
      name: "revokeCredential",
      credential_id: bytesToHex(credentialId),
      scope_nullifier: scopeNullifier ? bytesToHex(scopeNullifier) : "fetches from credential in send mode",
      accounts: {
        credential: credentialPda.toBase58(),
        nullifier: nullifierPda?.toBase58() ?? "fetches from credential in send mode",
        authority_rep: authorityRepPda?.toBase58() ?? "fetches from credential in send mode",
        parent: parent.toBase58(),
      },
    },
    expected_effect: "credential status becomes ParentRevoked and verifyCredential.is_valid becomes false",
  }, null, 2));

  if (!options.send) {
    console.log("\nDry run only. No transaction was signed or sent.");
    return;
  }

  await simulateConfirmAndSend({
    name: "revokeCredential",
    builder: client!.revokeCredential({
      credentialId,
      parent,
      scopeNullifier: scopeNullifier!,
      authorityHash,
    }),
    provider: provider!,
    cluster: options.cluster,
  });

  const credential = await client!.fetchCredential(credentialId) as any;
  console.log(JSON.stringify({
    post_state: {
      credential: credentialPda.toBase58(),
      status: credential.status,
      performance_count: bnToNumber(credential.performanceCount),
      positive_count: bnToNumber(credential.positiveCount),
      negative_count: bnToNumber(credential.negativeCount),
      slash_count: bnToNumber(credential.slashCount),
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
  };
}

function validateOptions(options: CliOptions) {
  if (options.send && options.dryRun) {
    throw new Error("--send and --dry-run cannot be used together");
  }

  if (!options.credentialId) {
    throw new Error("--credential-id is required");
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
  console.log(`Ori parent revocation demo

Usage:
  npm run demo:revoke -- --cluster localnet --send --credential-id <hex32>

Options:
  --cluster localnet|devnet
  --rpc-url <url>
  --credential-id <hex32>

Dry-run is the default. Send mode uses ANCHOR_WALLET as parent signer, simulates first, and
requires typing SEND before submission.
`);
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

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
