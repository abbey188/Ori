import { web3 } from "@coral-xyz/anchor";

import {
  CONFIG_SEED,
  CREDENTIAL_SEED,
  AUTHORITY_REP_SEED,
  NULLIFIER_SEED,
  ORI_PROGRAM_ID,
  PROTOCOL_SEED,
  PROTOCOL_STATS_SEED,
  SCORING_ENGINE_SEED,
} from "./constants";
import { bytes32 } from "./crypto";
import { Bytes32Input } from "./types";

export function deriveConfigPda(programId = ORI_PROGRAM_ID): [web3.PublicKey, number] {
  return web3.PublicKey.findProgramAddressSync([Buffer.from(CONFIG_SEED)], programId);
}

export function deriveScoringEnginePda(
  engineId: Bytes32Input,
  programId = ORI_PROGRAM_ID
): [web3.PublicKey, number] {
  return web3.PublicKey.findProgramAddressSync(
    [Buffer.from(SCORING_ENGINE_SEED), Buffer.from(bytes32(engineId, "engineId"))],
    programId
  );
}

export function deriveProtocolPda(
  protocolId: Bytes32Input,
  programId = ORI_PROGRAM_ID
): [web3.PublicKey, number] {
  return web3.PublicKey.findProgramAddressSync(
    [Buffer.from(PROTOCOL_SEED), Buffer.from(bytes32(protocolId, "protocolId"))],
    programId
  );
}

export function deriveCredentialPda(
  credentialId: Bytes32Input,
  programId = ORI_PROGRAM_ID
): [web3.PublicKey, number] {
  return web3.PublicKey.findProgramAddressSync(
    [Buffer.from(CREDENTIAL_SEED), Buffer.from(bytes32(credentialId, "credentialId"))],
    programId
  );
}

export function deriveNullifierPda(
  scopeNullifier: Bytes32Input,
  programId = ORI_PROGRAM_ID
): [web3.PublicKey, number] {
  return web3.PublicKey.findProgramAddressSync(
    [Buffer.from(NULLIFIER_SEED), Buffer.from(bytes32(scopeNullifier, "scopeNullifier"))],
    programId
  );
}

export function deriveProtocolStatsPda(
  protocolId: Bytes32Input,
  credentialId: Bytes32Input,
  programId = ORI_PROGRAM_ID
): [web3.PublicKey, number] {
  return web3.PublicKey.findProgramAddressSync(
    [
      Buffer.from(PROTOCOL_STATS_SEED),
      Buffer.from(bytes32(protocolId, "protocolId")),
      Buffer.from(bytes32(credentialId, "credentialId")),
    ],
    programId
  );
}

export function deriveAuthorityReputationPda(
  authorityHash: Bytes32Input,
  programId = ORI_PROGRAM_ID
): [web3.PublicKey, number] {
  return web3.PublicKey.findProgramAddressSync(
    [Buffer.from(AUTHORITY_REP_SEED), Buffer.from(bytes32(authorityHash, "authorityHash"))],
    programId
  );
}
