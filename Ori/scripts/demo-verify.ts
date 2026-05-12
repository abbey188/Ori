import { AnchorProvider, BN, web3 } from "@coral-xyz/anchor";

import { OriClient } from "../sdk/src/client";
import {
  ORI_PROGRAM_ID,
  STATUS_PARENT_REVOKED,
  STATUS_PROTOCOL_SLASHED,
} from "../sdk/src/constants";
import { bytes32, bytesToHex } from "../sdk/src/crypto";
import { deriveAuthorityReputationPda } from "../sdk/src/pdas";

interface CliOptions {
  cluster: "localnet" | "devnet";
  rpcUrl?: string;
  help: boolean;
  credentialId?: string;
  agent?: string;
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

  if (!options.agent) {
    throw new Error("--agent is required");
  }

  const rpcUrl = options.rpcUrl ?? defaultRpcUrl(options.cluster);
  const provider = AnchorProvider.local(rpcUrl, { commitment: "confirmed" });
  const client = OriClient.fromProvider(provider);
  const credentialId = bytes32(options.credentialId, "credentialId");
  const agentWallet = new web3.PublicKey(options.agent);
  const credentialPda = client.credentialPda(credentialId);
  const credential = await client.fetchCredentialAt(credentialPda) as any;
  const authorityHash = Uint8Array.from(credential.authorityHash);
  const authorityRepPda = deriveAuthorityReputationPda(authorityHash)[0];
  const authorityRep = await client.fetchAuthorityReputationNullable(authorityHash) as any;
  const chainNow = await currentUnixTimestamp(provider);
  const expiresAt = bnToNumber(credential.expiresAt);
  const slashCount = bnToNumber(credential.slashCount);
  const agentMatch = credential.agentWallet.equals(agentWallet);
  const notRevoked = credential.status !== STATUS_PARENT_REVOKED;
  const notFrozen = credential.status !== STATUS_PROTOCOL_SLASHED;
  const notExpired = expiresAt === 0 || expiresAt > chainNow;
  const notSlashed = slashCount === 0;
  const isValid = agentMatch && notRevoked && notExpired && notFrozen;

  const simulation = await client.verifyCredential({
    credentialId,
    agentWallet,
    authorityHash,
    credential: credentialPda,
  }).simulate({ commitment: "confirmed" });

  console.log(JSON.stringify({
    cluster: options.cluster,
    rpc_url: rpcUrl,
    program_id: ORI_PROGRAM_ID.toBase58(),
    simulation_only: true,
    credential_pda: credentialPda.toBase58(),
    verification: {
      credential_id: bytesToHex(credentialId),
      agent_wallet: agentWallet.toBase58(),
      agent_match: agentMatch,
      not_revoked: notRevoked,
      not_expired: notExpired,
      not_frozen: notFrozen,
      not_slashed: notSlashed,
      is_valid: isValid,
      score_tier: credential.scoreTier,
      risk_band: credential.riskBand,
      performance_count: bnToNumber(credential.performanceCount),
      positive_count: bnToNumber(credential.positiveCount),
      negative_count: bnToNumber(credential.negativeCount),
      slash_count: slashCount,
      authority_status: authorityRep?.authorityStatus ?? "missing_authority_reputation_account",
    },
    account: {
      agent_wallet: credential.agentWallet.toBase58(),
      authority_hash: bytesToHex(Uint8Array.from(credential.authorityHash)),
      scope_nullifier: bytesToHex(Uint8Array.from(credential.scopeNullifier)),
      mandate_hash: bytesToHex(Uint8Array.from(credential.mandateHash)),
      scope_hash: bytesToHex(Uint8Array.from(credential.scopeHash)),
      score_commitment: bytesToHex(Uint8Array.from(credential.scoreCommitment)),
      scoring_engine: credential.scoringEngine.toBase58(),
      issued_at: bnToNumber(credential.issuedAt),
      expires_at: expiresAt,
      status: credential.status,
      authority_reputation: {
        authority_rep: authorityRepPda.toBase58(),
        authority_status: authorityRep?.authorityStatus ?? "missing",
        total_credentials_issued: authorityRep ? bnToNumber(authorityRep.totalCredentialsIssued) : 0,
        total_slashes: authorityRep ? bnToNumber(authorityRep.totalSlashes) : 0,
        severe_slashes: authorityRep ? bnToNumber(authorityRep.severeSlashes) : 0,
      },
    },
    verify_instruction_simulation: {
      ok: true,
      logs: simulation.raw,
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
    if (flag === "help") {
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
    help: Boolean(raw.get("help") ?? false),
    credentialId: stringValue(raw, "credential-id"),
    agent: stringValue(raw, "agent"),
  };
}

function printUsage() {
  console.log(`Ori credential verification

Usage:
  npm run demo:verify -- --cluster localnet --credential-id <hex32> --agent <pubkey>

Options:
  --cluster localnet|devnet
  --rpc-url <url>
  --credential-id <hex32>
  --agent <public-key>

This script fetches the credential account and simulates verifyCredential. It does not submit
a transaction.
`);
}

function defaultRpcUrl(cluster: "localnet" | "devnet"): string {
  return cluster === "localnet" ? "http://127.0.0.1:8899" : "https://api.devnet.solana.com";
}

function stringValue(raw: Map<string, string | boolean>, key: string): string | undefined {
  const value = raw.get(key);
  return typeof value === "string" ? value : undefined;
}

async function currentUnixTimestamp(provider: AnchorProvider): Promise<number> {
  const slot = await provider.connection.getSlot("confirmed");
  const blockTime = await provider.connection.getBlockTime(slot);
  return blockTime ?? Math.floor(Date.now() / 1000);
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
