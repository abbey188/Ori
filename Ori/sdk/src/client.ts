import { AnchorProvider, BN, Program, web3 } from "@coral-xyz/anchor";
import { existsSync } from "fs";
import { join } from "path";

import type { Ori } from "../../target/types/ori";
import {
  ORI_PROGRAM_ID,
  RISK_BAND_MAX,
  RISK_BAND_MIN,
  SCORE_TIER_MAX,
  SCORE_TIER_MIN,
  SLASH_FREEZE,
  SLASH_WARNING,
} from "./constants";
import { bytes32 } from "./crypto";
import {
  deriveAuthorityReputationPda,
  deriveConfigPda,
  deriveCredentialPda,
  deriveNullifierPda,
  deriveProtocolPda,
  deriveProtocolStatsPda,
  deriveScoringEnginePda,
} from "./pdas";
import { Bytes32Input, PublicKeyInput } from "./types";

const ORI_IDL = loadOriIdl();

export type OriProgram = Program<Ori>;
export type I64Input = BN | number | string;

export interface InitializeConfigInput {
  admin: PublicKeyInput;
  maxActiveCredentials?: number;
  config?: PublicKeyInput;
}

export interface UpdateConfigAdminInput {
  admin: PublicKeyInput;
  newAdmin: PublicKeyInput;
  config?: PublicKeyInput;
}

export interface RegisterScoringEngineInput {
  engineId: Bytes32Input;
  authority: PublicKeyInput;
  algorithmHash: Bytes32Input;
  metadataUriHash: Bytes32Input;
  version: number;
  admin: PublicKeyInput;
  payer?: PublicKeyInput;
  config?: PublicKeyInput;
  scoringEngine?: PublicKeyInput;
}

export interface DeprecateScoringEngineInput {
  engineId: Bytes32Input;
  admin: PublicKeyInput;
  config?: PublicKeyInput;
  scoringEngine?: PublicKeyInput;
}

export interface RegisterProtocolInput {
  protocolId: Bytes32Input;
  authority: PublicKeyInput;
  scopeHash: Bytes32Input;
  nameHash: Bytes32Input;
  protocol?: PublicKeyInput;
}

export interface SetProtocolActiveInput {
  protocolId: Bytes32Input;
  authority: PublicKeyInput;
  isActive: boolean;
  config?: PublicKeyInput;
  protocol?: PublicKeyInput;
}

export interface IssueCredentialInput {
  engineId: Bytes32Input;
  issuer: PublicKeyInput;
  payer?: PublicKeyInput;
  credentialId: Bytes32Input;
  agentWallet: PublicKeyInput;
  authorityHash: Bytes32Input;
  scopeNullifier: Bytes32Input;
  scoreTier: number;
  riskBand: number;
  mandateHash: Bytes32Input;
  scopeHash: Bytes32Input;
  scoreCommitment: Bytes32Input;
  expiresAt: I64Input;
  config?: PublicKeyInput;
  credential?: PublicKeyInput;
  nullifier?: PublicKeyInput;
  scoringEngine?: PublicKeyInput;
  authorityRep?: PublicKeyInput;
}

export interface VerifyCredentialInput {
  credentialId: Bytes32Input;
  agentWallet: PublicKeyInput;
  authorityHash?: Bytes32Input;
  credential?: PublicKeyInput;
  authorityRep?: PublicKeyInput;
}

export interface RecordOutcomeInput {
  credentialId: Bytes32Input;
  protocolId: Bytes32Input;
  positive: boolean;
  authority: PublicKeyInput;
  payer?: PublicKeyInput;
  config?: PublicKeyInput;
  credential?: PublicKeyInput;
  protocol?: PublicKeyInput;
  stats?: PublicKeyInput;
  authorityHash?: Bytes32Input;
  authorityRep?: PublicKeyInput;
}

export interface SlashCredentialInput {
  credentialId: Bytes32Input;
  protocolId: Bytes32Input;
  severity: number;
  authority: PublicKeyInput;
  payer?: PublicKeyInput;
  scopeNullifier?: Bytes32Input;
  credential?: PublicKeyInput;
  nullifier?: PublicKeyInput;
  protocol?: PublicKeyInput;
  stats?: PublicKeyInput;
  authorityHash?: Bytes32Input;
  authorityRep?: PublicKeyInput;
}

export interface RevokeCredentialInput {
  credentialId: Bytes32Input;
  parent: PublicKeyInput;
  scopeNullifier?: Bytes32Input;
  credential?: PublicKeyInput;
  nullifier?: PublicKeyInput;
  authorityHash?: Bytes32Input;
  authorityRep?: PublicKeyInput;
}

export class OriClient {
  readonly program: OriProgram;

  constructor(program: OriProgram) {
    this.program = program;
  }

  static fromProvider(provider: AnchorProvider, programId = ORI_PROGRAM_ID): OriClient {
    const idl = { ...ORI_IDL, address: programId.toBase58() } as Ori;
    return new OriClient(new Program<Ori>(idl, provider));
  }

  get programId(): web3.PublicKey {
    return this.program.programId;
  }

  configPda(): web3.PublicKey {
    return deriveConfigPda(this.programId)[0];
  }

  scoringEnginePda(engineId: Bytes32Input): web3.PublicKey {
    return deriveScoringEnginePda(engineId, this.programId)[0];
  }

  protocolPda(protocolId: Bytes32Input): web3.PublicKey {
    return deriveProtocolPda(protocolId, this.programId)[0];
  }

  credentialPda(credentialId: Bytes32Input): web3.PublicKey {
    return deriveCredentialPda(credentialId, this.programId)[0];
  }

  nullifierPda(scopeNullifier: Bytes32Input): web3.PublicKey {
    return deriveNullifierPda(scopeNullifier, this.programId)[0];
  }

  protocolStatsPda(protocolId: Bytes32Input, credentialId: Bytes32Input): web3.PublicKey {
    return deriveProtocolStatsPda(protocolId, credentialId, this.programId)[0];
  }

  authorityReputationPda(authorityHash: Bytes32Input): web3.PublicKey {
    return deriveAuthorityReputationPda(authorityHash, this.programId)[0];
  }

  initializeConfig(input: InitializeConfigInput) {
    const maxActiveCredentials = input.maxActiveCredentials ?? 3;
    assertRange(maxActiveCredentials, 1, 255, "maxActiveCredentials");

    return this.program.methods
      .initializeConfig(maxActiveCredentials)
      .accountsPartial({
        config: optionalPublicKey(input.config) ?? this.configPda(),
        admin: publicKey(input.admin, "admin"),
        systemProgram: web3.SystemProgram.programId,
      } as any);
  }

  updateConfigAdmin(input: UpdateConfigAdminInput) {
    return this.program.methods
      .updateConfigAdmin(publicKey(input.newAdmin, "newAdmin"))
      .accountsPartial({
        config: optionalPublicKey(input.config) ?? this.configPda(),
        admin: publicKey(input.admin, "admin"),
      } as any);
  }

  registerScoringEngine(input: RegisterScoringEngineInput) {
    assertU8(input.version, "version");
    const engineId = bytes32Array(input.engineId, "engineId");
    const admin = publicKey(input.admin, "admin");

    return this.program.methods
      .registerScoringEngine({
        engineId,
        authority: publicKey(input.authority, "authority"),
        algorithmHash: bytes32Array(input.algorithmHash, "algorithmHash"),
        metadataUriHash: bytes32Array(input.metadataUriHash, "metadataUriHash"),
        version: input.version,
      } as any)
      .accountsPartial({
        config: optionalPublicKey(input.config) ?? this.configPda(),
        scoringEngine: optionalPublicKey(input.scoringEngine) ?? this.scoringEnginePda(engineId),
        admin,
        payer: optionalPublicKey(input.payer) ?? admin,
        systemProgram: web3.SystemProgram.programId,
      } as any);
  }

  deprecateScoringEngine(input: DeprecateScoringEngineInput) {
    return this.program.methods
      .deprecateScoringEngine()
      .accountsPartial({
        config: optionalPublicKey(input.config) ?? this.configPda(),
        scoringEngine: optionalPublicKey(input.scoringEngine) ?? this.scoringEnginePda(input.engineId),
        admin: publicKey(input.admin, "admin"),
      } as any);
  }

  registerProtocol(input: RegisterProtocolInput) {
    const protocolId = bytes32Array(input.protocolId, "protocolId");

    return this.program.methods
      .registerProtocol({
        protocolId,
        scopeHash: bytes32Array(input.scopeHash, "scopeHash"),
        nameHash: bytes32Array(input.nameHash, "nameHash"),
      } as any)
      .accountsPartial({
        protocol: optionalPublicKey(input.protocol) ?? this.protocolPda(protocolId),
        authority: publicKey(input.authority, "authority"),
        systemProgram: web3.SystemProgram.programId,
      } as any);
  }

  setProtocolActive(input: SetProtocolActiveInput) {
    return this.program.methods
      .setProtocolActive(input.isActive)
      .accountsPartial({
        config: optionalPublicKey(input.config) ?? this.configPda(),
        protocol: optionalPublicKey(input.protocol) ?? this.protocolPda(input.protocolId),
        authority: publicKey(input.authority, "authority"),
      } as any);
  }

  issueCredential(input: IssueCredentialInput) {
    const credentialId = bytes32Array(input.credentialId, "credentialId");
    const scopeNullifier = bytes32Array(input.scopeNullifier, "scopeNullifier");
    const authorityHash = bytes32Array(input.authorityHash, "authorityHash");
    assertRange(input.scoreTier, SCORE_TIER_MIN, SCORE_TIER_MAX, "scoreTier");
    assertRange(input.riskBand, RISK_BAND_MIN, RISK_BAND_MAX, "riskBand");
    const issuer = publicKey(input.issuer, "issuer");

    return this.program.methods
      .issueCredential({
        credentialId,
        agentWallet: publicKey(input.agentWallet, "agentWallet"),
        authorityHash,
        scopeNullifier,
        scoreTier: input.scoreTier,
        riskBand: input.riskBand,
        mandateHash: bytes32Array(input.mandateHash, "mandateHash"),
        scopeHash: bytes32Array(input.scopeHash, "scopeHash"),
        scoreCommitment: bytes32Array(input.scoreCommitment, "scoreCommitment"),
        expiresAt: i64(input.expiresAt, "expiresAt"),
      } as any)
      .accountsPartial({
        config: optionalPublicKey(input.config) ?? this.configPda(),
        credential: optionalPublicKey(input.credential) ?? this.credentialPda(credentialId),
        nullifier: optionalPublicKey(input.nullifier) ?? this.nullifierPda(scopeNullifier),
        authorityRep: optionalPublicKey(input.authorityRep) ?? this.authorityReputationPda(authorityHash),
        scoringEngine: optionalPublicKey(input.scoringEngine) ?? this.scoringEnginePda(input.engineId),
        issuer,
        payer: optionalPublicKey(input.payer) ?? issuer,
        systemProgram: web3.SystemProgram.programId,
      } as any);
  }

  verifyCredential(input: VerifyCredentialInput) {
    const credentialId = bytes32Array(input.credentialId, "credentialId");

    return this.program.methods
      .verifyCredential({
        credentialId,
        agentWallet: publicKey(input.agentWallet, "agentWallet"),
      } as any)
      .accountsPartial({
        credential: optionalPublicKey(input.credential) ?? this.credentialPda(credentialId),
        authorityRep: this.resolveAuthorityRep(input.authorityRep, input.authorityHash),
      } as any);
  }

  recordOutcome(input: RecordOutcomeInput) {
    const credentialId = bytes32Array(input.credentialId, "credentialId");
    const protocolId = bytes32Array(input.protocolId, "protocolId");
    const authority = publicKey(input.authority, "authority");

    return this.program.methods
      .recordOutcome({
        credentialId,
        protocolId,
        positive: input.positive,
      } as any)
      .accountsPartial({
        config: optionalPublicKey(input.config) ?? this.configPda(),
        credential: optionalPublicKey(input.credential) ?? this.credentialPda(credentialId),
        protocol: optionalPublicKey(input.protocol) ?? this.protocolPda(protocolId),
        stats: optionalPublicKey(input.stats) ?? this.protocolStatsPda(protocolId, credentialId),
        authorityRep: this.resolveAuthorityRep(input.authorityRep, input.authorityHash),
        authority,
        payer: optionalPublicKey(input.payer) ?? authority,
        systemProgram: web3.SystemProgram.programId,
      } as any);
  }

  slashCredential(input: SlashCredentialInput) {
    const credentialId = bytes32Array(input.credentialId, "credentialId");
    const protocolId = bytes32Array(input.protocolId, "protocolId");
    const authority = publicKey(input.authority, "authority");
    assertRange(input.severity, SLASH_WARNING, SLASH_FREEZE, "severity");

    return this.program.methods
      .slashCredential({
        credentialId,
        protocolId,
        severity: input.severity,
      } as any)
      .accountsPartial({
        credential: optionalPublicKey(input.credential) ?? this.credentialPda(credentialId),
        nullifier: this.resolveNullifier(input.nullifier, input.scopeNullifier),
        protocol: optionalPublicKey(input.protocol) ?? this.protocolPda(protocolId),
        stats: optionalPublicKey(input.stats) ?? this.protocolStatsPda(protocolId, credentialId),
        authorityRep: this.resolveAuthorityRep(input.authorityRep, input.authorityHash),
        authority,
        payer: optionalPublicKey(input.payer) ?? authority,
        systemProgram: web3.SystemProgram.programId,
      } as any);
  }

  revokeCredential(input: RevokeCredentialInput) {
    const credentialId = bytes32Array(input.credentialId, "credentialId");

    return this.program.methods
      .revokeCredential({ credentialId } as any)
      .accountsPartial({
        credential: optionalPublicKey(input.credential) ?? this.credentialPda(credentialId),
        nullifier: this.resolveNullifier(input.nullifier, input.scopeNullifier),
        authorityRep: this.resolveAuthorityRep(input.authorityRep, input.authorityHash),
        parent: publicKey(input.parent, "parent"),
      } as any);
  }

  fetchConfig(config?: PublicKeyInput) {
    return this.program.account.configAccount.fetch(optionalPublicKey(config) ?? this.configPda());
  }

  fetchScoringEngine(engineId: Bytes32Input) {
    return this.program.account.scoringEngineAccount.fetch(this.scoringEnginePda(engineId));
  }

  fetchScoringEngineAt(scoringEngine: PublicKeyInput) {
    return this.program.account.scoringEngineAccount.fetch(publicKey(scoringEngine, "scoringEngine"));
  }

  fetchProtocol(protocolId: Bytes32Input) {
    return this.program.account.protocolAccount.fetch(this.protocolPda(protocolId));
  }

  fetchProtocolAt(protocol: PublicKeyInput) {
    return this.program.account.protocolAccount.fetch(publicKey(protocol, "protocol"));
  }

  fetchCredential(credentialId: Bytes32Input) {
    return this.program.account.credentialAccount.fetch(this.credentialPda(credentialId));
  }

  fetchCredentialAt(credential: PublicKeyInput) {
    return this.program.account.credentialAccount.fetch(publicKey(credential, "credential"));
  }

  fetchNullifier(scopeNullifier: Bytes32Input) {
    return this.program.account.nullifierAccount.fetch(this.nullifierPda(scopeNullifier));
  }

  fetchNullifierAt(nullifier: PublicKeyInput) {
    return this.program.account.nullifierAccount.fetch(publicKey(nullifier, "nullifier"));
  }

  fetchAuthorityReputation(authorityHash: Bytes32Input) {
    return (this.program.account as any).authorityReputationAccount.fetch(
      this.authorityReputationPda(authorityHash)
    );
  }

  fetchAuthorityReputationNullable(authorityHash: Bytes32Input) {
    return (this.program.account as any).authorityReputationAccount.fetchNullable(
      this.authorityReputationPda(authorityHash)
    );
  }

  fetchProtocolStats(protocolId: Bytes32Input, credentialId: Bytes32Input) {
    return this.program.account.protocolCredentialStats.fetch(
      this.protocolStatsPda(protocolId, credentialId)
    );
  }

  fetchProtocolStatsAt(stats: PublicKeyInput) {
    return this.program.account.protocolCredentialStats.fetch(publicKey(stats, "stats"));
  }

  private resolveNullifier(
    nullifier?: PublicKeyInput,
    scopeNullifier?: Bytes32Input
  ): web3.PublicKey {
    const explicitNullifier = optionalPublicKey(nullifier);
    if (explicitNullifier) {
      return explicitNullifier;
    }

    if (scopeNullifier) {
      return this.nullifierPda(scopeNullifier);
    }

    throw new Error("scopeNullifier or nullifier is required for this instruction");
  }

  private resolveAuthorityRep(
    authorityRep?: PublicKeyInput,
    authorityHash?: Bytes32Input
  ): web3.PublicKey {
    const explicit = optionalPublicKey(authorityRep);
    if (explicit) {
      return explicit;
    }

    if (authorityHash) {
      return this.authorityReputationPda(authorityHash);
    }

    throw new Error("authorityHash or authorityRep is required for this instruction");
  }
}

export function publicKey(input: PublicKeyInput, fieldName = "publicKey"): web3.PublicKey {
  try {
    if (typeof input === "string") {
      return new web3.PublicKey(input);
    }

    if (input instanceof web3.PublicKey) {
      return input;
    }

    return new web3.PublicKey(input.toBytes());
  } catch {
    throw new Error(`${fieldName} must be a valid public key`);
  }
}

function optionalPublicKey(input?: PublicKeyInput): web3.PublicKey | undefined {
  return input === undefined ? undefined : publicKey(input);
}

function bytes32Array(input: Bytes32Input, fieldName: string): number[] {
  return Array.from(bytes32(input, fieldName));
}

function i64(input: I64Input, fieldName: string): BN {
  if (BN.isBN(input)) {
    return input;
  }

  if (typeof input === "number") {
    if (!Number.isSafeInteger(input) || input < 0) {
      throw new Error(`${fieldName} must be a non-negative safe integer`);
    }

    return new BN(input);
  }

  if (!/^\d+$/.test(input)) {
    throw new Error(`${fieldName} must be a non-negative integer string`);
  }

  return new BN(input);
}

function assertU8(value: number, fieldName: string) {
  assertRange(value, 0, 255, fieldName);
}

function assertRange(value: number, min: number, max: number, fieldName: string) {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${fieldName} must be an integer from ${min} to ${max}`);
  }
}

function loadOriIdl(): Ori {
  const candidates = [
    join(process.cwd(), "target", "idl", "ori.json"),
    join(__dirname, "..", "..", "target", "idl", "ori.json"),
  ];

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return require(candidate) as Ori;
    }
  }

  throw new Error("Ori IDL not found. Run anchor build before using OriClient.");
}
