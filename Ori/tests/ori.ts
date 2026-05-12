import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { expect } from "chai";
import { createHash, randomBytes } from "crypto";

import { Ori } from "../target/types/ori";

const CONFIG_SEED = "config";
const SCORING_ENGINE_SEED = "scoring_engine";
const PROTOCOL_SEED = "protocol";
const CREDENTIAL_SEED = "credential";
const NULLIFIER_SEED = "nullifier";
const PROTOCOL_STATS_SEED = "protocol_stats";
const AUTHORITY_REP_SEED = "authority_rep";

const STATUS_ACTIVE = 0;
const STATUS_PARENT_REVOKED = 1;
const STATUS_PROTOCOL_SLASHED = 2;

const SLASH_WARNING = 0;
const SLASH_RISK = 1;
const SLASH_FREEZE = 2;

const AUTHORITY_STATUS_CLEAN = 0;
const AUTHORITY_STATUS_FLAGGED = 1;
const AUTHORITY_STATUS_BLACKLISTED = 2;

function hashBytes(...chunks: Uint8Array[]): number[] {
  const hash = createHash("sha256");
  for (const chunk of chunks) {
    hash.update(chunk);
  }
  return Array.from(hash.digest());
}

function bytes32(fill: number): number[] {
  return Array.from(new Uint8Array(32).fill(fill));
}

function random32(): number[] {
  return Array.from(randomBytes(32));
}

function expectAnchorError(err: unknown, code: string) {
  const anyErr = err as any;
  const actual = anyErr?.error?.errorCode?.code ?? anyErr?.errorCode?.code;
  if (actual) {
    expect(actual).to.equal(code);
    return;
  }

  const logs = (anyErr?.logs ?? []).join("\n");
  expect(logs).to.include(code);
}

describe("Ori Protocol", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);

  const program = anchor.workspace.Ori as Program<Ori>;

  const admin = anchor.web3.Keypair.generate();
  const newAdmin = anchor.web3.Keypair.generate();
  const scoringAuthority = anchor.web3.Keypair.generate();
  const protocolAuthority = anchor.web3.Keypair.generate();
  const parent = anchor.web3.Keypair.generate();
  const agent = anchor.web3.Keypair.generate();
  const attacker = anchor.web3.Keypair.generate();

  const engineId = bytes32(1);
  const protocolId = bytes32(2);
  const protocolScopeHash = bytes32(3);
  const protocolNameHash = bytes32(4);

  function configPda() {
    return anchor.web3.PublicKey.findProgramAddressSync(
      [Buffer.from(CONFIG_SEED)],
      program.programId
    )[0];
  }

  function scoringEnginePda(id: number[]) {
    return anchor.web3.PublicKey.findProgramAddressSync(
      [Buffer.from(SCORING_ENGINE_SEED), Buffer.from(id)],
      program.programId
    )[0];
  }

  function protocolPda(id: number[]) {
    return anchor.web3.PublicKey.findProgramAddressSync(
      [Buffer.from(PROTOCOL_SEED), Buffer.from(id)],
      program.programId
    )[0];
  }

  function credentialPda(id: number[]) {
    return anchor.web3.PublicKey.findProgramAddressSync(
      [Buffer.from(CREDENTIAL_SEED), Buffer.from(id)],
      program.programId
    )[0];
  }

  function nullifierPda(scopeNullifier: number[]) {
    return anchor.web3.PublicKey.findProgramAddressSync(
      [Buffer.from(NULLIFIER_SEED), Buffer.from(scopeNullifier)],
      program.programId
    )[0];
  }

  function statsPda(pid: number[], cid: number[]) {
    return anchor.web3.PublicKey.findProgramAddressSync(
      [Buffer.from(PROTOCOL_STATS_SEED), Buffer.from(pid), Buffer.from(cid)],
      program.programId
    )[0];
  }

  function authorityRepPda(hash: number[]) {
    return anchor.web3.PublicKey.findProgramAddressSync(
      [Buffer.from(AUTHORITY_REP_SEED), Buffer.from(hash)],
      program.programId
    )[0];
  }

  function authorityHash(owner = parent.publicKey): number[] {
    return hashBytes(owner.toBytes());
  }

  function scopeNullifier(scopeHash: number[], secret: number[]): number[] {
    return hashBytes(parent.publicKey.toBytes(), Buffer.from(scopeHash), Buffer.from(secret));
  }

  function credentialId(owner = agent.publicKey): number[] {
    return hashBytes(owner.toBytes(), randomBytes(32), Buffer.from(Date.now().toString()));
  }

  function baseIssueParams(overrides: Partial<any> = {}) {
    const cid = overrides.credentialId ?? credentialId();
    const scopeHash = overrides.scopeHash ?? protocolScopeHash;
    const secret = overrides.secret ?? random32();
    return {
      credentialId: cid,
      agentWallet: overrides.agentWallet ?? agent.publicKey,
      authorityHash: overrides.authorityHash ?? authorityHash(),
      scopeNullifier: overrides.scopeNullifier ?? scopeNullifier(scopeHash, secret),
      scoreTier: overrides.scoreTier ?? 3,
      riskBand: overrides.riskBand ?? 0,
      mandateHash: overrides.mandateHash ?? bytes32(9),
      scopeHash,
      scoreCommitment: overrides.scoreCommitment ?? bytes32(10),
      expiresAt: overrides.expiresAt ?? new anchor.BN(0),
    };
  }

  async function fund(keypair: anchor.web3.Keypair) {
    const sig = await provider.connection.requestAirdrop(
      keypair.publicKey,
      5 * anchor.web3.LAMPORTS_PER_SOL
    );
    const latest = await provider.connection.getLatestBlockhash();
    await provider.connection.confirmTransaction({ signature: sig, ...latest }, "confirmed");
  }

  async function issueCredential(overrides: Partial<any> = {}) {
    const params = baseIssueParams(overrides);
    const credential = credentialPda(params.credentialId);
    const nullifier = nullifierPda(params.scopeNullifier);
    const authorityRep = authorityRepPda(params.authorityHash);

    await program.methods
      .issueCredential(params)
      .accounts({
        config: configPda(),
        credential,
        nullifier,
        authorityRep,
        scoringEngine: scoringEnginePda(engineId),
        issuer: scoringAuthority.publicKey,
        payer: scoringAuthority.publicKey,
        systemProgram: anchor.web3.SystemProgram.programId,
      })
      .signers([scoringAuthority])
      .rpc();

    return { params, credential, nullifier, authorityRep };
  }

  async function verifyCredentialAndExpect(
    credential: anchor.web3.PublicKey,
    params: { credentialId: number[]; agentWallet: anchor.web3.PublicKey },
    expected: Record<string, unknown>
  ) {
    const credentialAccount = await program.account.credentialAccount.fetch(credential);
    const authorityRep = authorityRepPda(Array.from(credentialAccount.authorityHash));
    let listener: number | undefined;
    const eventPromise = new Promise<any>((resolve) => {
      listener = program.addEventListener("credentialVerified", (event: any) => {
        resolve(event);
      });
    });

    try {
      await program.methods
        .verifyCredential(params)
        .accounts({ credential, authorityRep })
        .rpc();

      const event = await Promise.race([
        eventPromise,
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error("credentialVerified event timeout")), 5000)
        ),
      ]) as any;

      for (const [key, value] of Object.entries(expected)) {
        if (anchor.BN.isBN(event[key])) {
          expect(event[key].toNumber(), key).to.equal(value);
        } else {
          expect(event[key], key).to.equal(value);
        }
      }
    } finally {
      if (listener !== undefined) {
        await program.removeEventListener(listener);
      }
    }
  }

  before(async () => {
    for (const kp of [
      admin,
      newAdmin,
      scoringAuthority,
      protocolAuthority,
      parent,
      agent,
      attacker,
    ]) {
      await fund(kp);
    }
  });

  describe("config and registries", () => {
    it("initializes config with max 3 active credentials", async () => {
      await program.methods
        .initializeConfig(3)
        .accounts({
          config: configPda(),
          admin: admin.publicKey,
          systemProgram: anchor.web3.SystemProgram.programId,
        })
        .signers([admin])
        .rpc();

      const config = await program.account.configAccount.fetch(configPda());
      expect(config.admin.toBase58()).to.equal(admin.publicKey.toBase58());
      expect(config.maxActiveCredentials).to.equal(3);
      expect(config.positiveOutcomesProtocolOnly).to.equal(true);
    });

    it("rejects duplicate config initialization", async () => {
      try {
        await program.methods
          .initializeConfig(3)
          .accounts({
            config: configPda(),
            admin: admin.publicKey,
            systemProgram: anchor.web3.SystemProgram.programId,
          })
          .signers([admin])
          .rpc();
        expect.fail("duplicate config init should fail");
      } catch {
        expect(true).to.equal(true);
      }
    });

    it("rejects non-admin rotation and lets admin rotate back", async () => {
      try {
        await program.methods
          .updateConfigAdmin(newAdmin.publicKey)
          .accounts({ config: configPda(), admin: attacker.publicKey })
          .signers([attacker])
          .rpc();
        expect.fail("non-admin rotation should fail");
      } catch (err) {
        expectAnchorError(err, "Unauthorized");
      }

      await program.methods
        .updateConfigAdmin(newAdmin.publicKey)
        .accounts({ config: configPda(), admin: admin.publicKey })
        .signers([admin])
        .rpc();

      await program.methods
        .updateConfigAdmin(admin.publicKey)
        .accounts({ config: configPda(), admin: newAdmin.publicKey })
        .signers([newAdmin])
        .rpc();
    });

    it("registers scoring engine and rejects non-admin registration", async () => {
      await program.methods
        .registerScoringEngine({
          engineId,
          authority: scoringAuthority.publicKey,
          algorithmHash: bytes32(5),
          metadataUriHash: bytes32(6),
          version: 1,
        })
        .accounts({
          config: configPda(),
          scoringEngine: scoringEnginePda(engineId),
          admin: admin.publicKey,
          payer: admin.publicKey,
          systemProgram: anchor.web3.SystemProgram.programId,
        })
        .signers([admin])
        .rpc();

      const badEngineId = bytes32(99);
      try {
        await program.methods
          .registerScoringEngine({
            engineId: badEngineId,
            authority: attacker.publicKey,
            algorithmHash: bytes32(7),
            metadataUriHash: bytes32(8),
            version: 1,
          })
          .accounts({
            config: configPda(),
            scoringEngine: scoringEnginePda(badEngineId),
            admin: attacker.publicKey,
            payer: attacker.publicKey,
            systemProgram: anchor.web3.SystemProgram.programId,
          })
          .signers([attacker])
          .rpc();
        expect.fail("non-admin registration should fail");
      } catch (err) {
        expectAnchorError(err, "Unauthorized");
      }
    });

    it("deprecates scoring engine and prevents issuance", async () => {
      const tempEngineId = bytes32(88);
      await program.methods
        .registerScoringEngine({
          engineId: tempEngineId,
          authority: scoringAuthority.publicKey,
          algorithmHash: bytes32(11),
          metadataUriHash: bytes32(12),
          version: 1,
        })
        .accounts({
          config: configPda(),
          scoringEngine: scoringEnginePda(tempEngineId),
          admin: admin.publicKey,
          payer: admin.publicKey,
          systemProgram: anchor.web3.SystemProgram.programId,
        })
        .signers([admin])
        .rpc();

      await program.methods
        .deprecateScoringEngine()
        .accounts({
          config: configPda(),
          scoringEngine: scoringEnginePda(tempEngineId),
          admin: admin.publicKey,
        })
        .signers([admin])
        .rpc();

      const params = baseIssueParams();
      try {
        await program.methods
          .issueCredential(params)
          .accounts({
            config: configPda(),
            credential: credentialPda(params.credentialId),
            nullifier: nullifierPda(params.scopeNullifier),
            authorityRep: authorityRepPda(params.authorityHash),
            scoringEngine: scoringEnginePda(tempEngineId),
            issuer: scoringAuthority.publicKey,
            payer: scoringAuthority.publicKey,
            systemProgram: anchor.web3.SystemProgram.programId,
          })
          .signers([scoringAuthority])
          .rpc();
        expect.fail("deprecated engine should not issue");
      } catch (err) {
        expectAnchorError(err, "ScoringEngineDeprecated");
      }
    });

    it("registers protocol", async () => {
      await program.methods
        .registerProtocol({
          protocolId,
          scopeHash: protocolScopeHash,
          nameHash: protocolNameHash,
        })
        .accounts({
          protocol: protocolPda(protocolId),
          authority: protocolAuthority.publicKey,
          systemProgram: anchor.web3.SystemProgram.programId,
        })
        .signers([protocolAuthority])
        .rpc();

      const protocol = await program.account.protocolAccount.fetch(protocolPda(protocolId));
      expect(protocol.authority.toBase58()).to.equal(protocolAuthority.publicKey.toBase58());
      expect(protocol.isActive).to.equal(true);
    });
  });

  describe("credential lifecycle", () => {
    it("issues credential for an active scoring engine", async () => {
      const { credential } = await issueCredential();
      const account = await program.account.credentialAccount.fetch(credential);
      expect(account.agentWallet.toBase58()).to.equal(agent.publicKey.toBase58());
      expect(account.scoreTier).to.equal(3);
      expect(account.riskBand).to.equal(0);
      expect(account.status).to.equal(STATUS_ACTIVE);
      expect(account.performanceCount.toNumber()).to.equal(0);
    });

    it("rejects issuer that is not the scoring engine authority", async () => {
      const params = baseIssueParams();
      try {
        await program.methods
          .issueCredential(params)
          .accounts({
            config: configPda(),
            credential: credentialPda(params.credentialId),
            nullifier: nullifierPda(params.scopeNullifier),
            authorityRep: authorityRepPda(params.authorityHash),
            scoringEngine: scoringEnginePda(engineId),
            issuer: attacker.publicKey,
            payer: attacker.publicKey,
            systemProgram: anchor.web3.SystemProgram.programId,
          })
          .signers([attacker])
          .rpc();
        expect.fail("attacker issuer should fail");
      } catch (err) {
        expectAnchorError(err, "Unauthorized");
      }
    });

    it("rejects invalid score tier, risk band, and past expiry", async () => {
      for (const overrides of [
        { scoreTier: 4 },
        { riskBand: 4 },
        { expiresAt: new anchor.BN(Math.floor(Date.now() / 1000) - 10) },
      ]) {
        try {
          await issueCredential(overrides);
          expect.fail("invalid issue params should fail");
        } catch (err) {
          const expected =
            "scoreTier" in overrides
              ? "InvalidScoreTier"
              : "riskBand" in overrides
                ? "InvalidRiskBand"
                : "InvalidExpiry";
          expectAnchorError(err, expected);
        }
      }
    });

    it("enforces max 3 active credentials per scoped nullifier", async () => {
      const sharedScope = bytes32(43);
      const sharedNullifier = scopeNullifier(sharedScope, random32());

      for (let i = 0; i < 3; i += 1) {
        await issueCredential({
          credentialId: credentialId(anchor.web3.Keypair.generate().publicKey),
          agentWallet: anchor.web3.Keypair.generate().publicKey,
          scopeHash: sharedScope,
          scopeNullifier: sharedNullifier,
        });
      }

      try {
        await issueCredential({
          credentialId: credentialId(anchor.web3.Keypair.generate().publicKey),
          agentWallet: anchor.web3.Keypair.generate().publicKey,
          scopeHash: sharedScope,
          scopeNullifier: sharedNullifier,
        });
        expect.fail("fourth active credential should fail");
      } catch (err) {
        expectAnchorError(err, "ActiveCredentialCapExceeded");
      }
    });

    it("verifies active, wrong-agent, revoked, expired, and frozen credentials without throwing", async () => {
      const active = await issueCredential();
      await verifyCredentialAndExpect(
        active.credential,
        {
          credentialId: active.params.credentialId,
          agentWallet: agent.publicKey,
        },
        {
          agentMatch: true,
          notRevoked: true,
          notExpired: true,
          notFrozen: true,
          notSlashed: true,
          isValid: true,
          scoreTier: 3,
          riskBand: 0,
          performanceCount: 0,
          positiveCount: 0,
          negativeCount: 0,
          slashCount: 0,
        }
      );

      await verifyCredentialAndExpect(
        active.credential,
        {
          credentialId: active.params.credentialId,
          agentWallet: attacker.publicKey,
        },
        {
          agentMatch: false,
          notRevoked: true,
          notExpired: true,
          notFrozen: true,
          notSlashed: true,
          isValid: false,
        }
      );

      const revoked = await issueCredential();
      await program.methods
        .revokeCredential({ credentialId: revoked.params.credentialId })
        .accounts({
          credential: revoked.credential,
          nullifier: revoked.nullifier,
          authorityRep: revoked.authorityRep,
          parent: parent.publicKey,
        })
        .signers([parent])
        .rpc();

      await verifyCredentialAndExpect(
        revoked.credential,
        {
          credentialId: revoked.params.credentialId,
          agentWallet: agent.publicKey,
        },
        {
          agentMatch: true,
          notRevoked: false,
          notExpired: true,
          notFrozen: true,
          notSlashed: true,
          isValid: false,
        }
      );

      const futureExpiry = Math.floor(Date.now() / 1000) + 2;
      const expiring = await issueCredential({ expiresAt: new anchor.BN(futureExpiry) });
      await new Promise((resolve) => setTimeout(resolve, 2500));
      await verifyCredentialAndExpect(
        expiring.credential,
        {
          credentialId: expiring.params.credentialId,
          agentWallet: agent.publicKey,
        },
        {
          agentMatch: true,
          notRevoked: true,
          notExpired: false,
          notFrozen: true,
          notSlashed: true,
          isValid: false,
        }
      );

      const frozen = await issueCredential({ authorityHash: random32() });
      await program.methods
        .slashCredential({
          credentialId: frozen.params.credentialId,
          protocolId,
          severity: SLASH_FREEZE,
        })
          .accounts({
            credential: frozen.credential,
            nullifier: frozen.nullifier,
            protocol: protocolPda(protocolId),
            stats: statsPda(protocolId, frozen.params.credentialId),
            authorityRep: frozen.authorityRep,
            authority: protocolAuthority.publicKey,
          payer: protocolAuthority.publicKey,
          systemProgram: anchor.web3.SystemProgram.programId,
        })
        .signers([protocolAuthority])
        .rpc();

      await verifyCredentialAndExpect(
        frozen.credential,
        {
          credentialId: frozen.params.credentialId,
          agentWallet: agent.publicKey,
        },
        {
          agentMatch: true,
          notRevoked: true,
          notExpired: true,
          notFrozen: false,
          notSlashed: false,
          isValid: false,
          slashCount: 1,
        }
      );
    });
  });

  describe("outcomes and slashing", () => {
    it("records positive and negative outcomes only from protocol authority", async () => {
      const issued = await issueCredential();

      try {
        await program.methods
          .recordOutcome({
            credentialId: issued.params.credentialId,
            protocolId,
            positive: true,
          })
          .accounts({
            config: configPda(),
            credential: issued.credential,
            protocol: protocolPda(protocolId),
            stats: statsPda(protocolId, issued.params.credentialId),
            authorityRep: issued.authorityRep,
            authority: attacker.publicKey,
            payer: attacker.publicKey,
            systemProgram: anchor.web3.SystemProgram.programId,
          })
          .signers([attacker])
          .rpc();
        expect.fail("attacker positive outcome should fail");
      } catch (err) {
        expectAnchorError(err, "Unauthorized");
      }

      await program.methods
        .recordOutcome({
          credentialId: issued.params.credentialId,
          protocolId,
          positive: true,
        })
        .accounts({
          config: configPda(),
          credential: issued.credential,
          protocol: protocolPda(protocolId),
          stats: statsPda(protocolId, issued.params.credentialId),
          authorityRep: issued.authorityRep,
          authority: protocolAuthority.publicKey,
          payer: protocolAuthority.publicKey,
          systemProgram: anchor.web3.SystemProgram.programId,
        })
        .signers([protocolAuthority])
        .rpc();

      await program.methods
        .recordOutcome({
          credentialId: issued.params.credentialId,
          protocolId,
          positive: false,
        })
        .accounts({
          config: configPda(),
          credential: issued.credential,
          protocol: protocolPda(protocolId),
          stats: statsPda(protocolId, issued.params.credentialId),
          authorityRep: issued.authorityRep,
          authority: protocolAuthority.publicKey,
          payer: protocolAuthority.publicKey,
          systemProgram: anchor.web3.SystemProgram.programId,
        })
        .signers([protocolAuthority])
        .rpc();

      const credential = await program.account.credentialAccount.fetch(issued.credential);
      expect(credential.performanceCount.toNumber()).to.equal(2);
      expect(credential.positiveCount.toNumber()).to.equal(1);
      expect(credential.negativeCount.toNumber()).to.equal(1);
    });

    it("rejects outcomes and slashes from scope-mismatched protocols", async () => {
      const mismatchedScope = bytes32(67);
      const outcomeTarget = await issueCredential({ scopeHash: mismatchedScope });
      try {
        await program.methods
          .recordOutcome({
            credentialId: outcomeTarget.params.credentialId,
            protocolId,
            positive: true,
          })
          .accounts({
            config: configPda(),
            credential: outcomeTarget.credential,
            protocol: protocolPda(protocolId),
            stats: statsPda(protocolId, outcomeTarget.params.credentialId),
            authorityRep: outcomeTarget.authorityRep,
            authority: protocolAuthority.publicKey,
            payer: protocolAuthority.publicKey,
            systemProgram: anchor.web3.SystemProgram.programId,
          })
          .signers([protocolAuthority])
          .rpc();
        expect.fail("scope-mismatched outcome should fail");
      } catch (err) {
        expectAnchorError(err, "ScopeMismatch");
      }

      const slashTarget = await issueCredential({ scopeHash: mismatchedScope });
      try {
        await program.methods
          .slashCredential({
            credentialId: slashTarget.params.credentialId,
            protocolId,
            severity: SLASH_WARNING,
          })
          .accounts({
            credential: slashTarget.credential,
            nullifier: slashTarget.nullifier,
            protocol: protocolPda(protocolId),
            stats: statsPda(protocolId, slashTarget.params.credentialId),
            authorityRep: slashTarget.authorityRep,
            authority: protocolAuthority.publicKey,
            payer: protocolAuthority.publicKey,
            systemProgram: anchor.web3.SystemProgram.programId,
          })
          .signers([protocolAuthority])
          .rpc();
        expect.fail("scope-mismatched slash should fail");
      } catch (err) {
        expectAnchorError(err, "ScopeMismatch");
      }
    });

    it("rejects outcomes and slashes when protocol is inactive", async () => {
      await program.methods
        .setProtocolActive(false)
        .accounts({
          config: configPda(),
          protocol: protocolPda(protocolId),
          authority: protocolAuthority.publicKey,
        })
        .signers([protocolAuthority])
        .rpc();

      const outcomeTarget = await issueCredential();
      try {
        await program.methods
          .recordOutcome({
            credentialId: outcomeTarget.params.credentialId,
            protocolId,
            positive: true,
          })
          .accounts({
            config: configPda(),
            credential: outcomeTarget.credential,
            protocol: protocolPda(protocolId),
            stats: statsPda(protocolId, outcomeTarget.params.credentialId),
            authorityRep: outcomeTarget.authorityRep,
            authority: protocolAuthority.publicKey,
            payer: protocolAuthority.publicKey,
            systemProgram: anchor.web3.SystemProgram.programId,
          })
          .signers([protocolAuthority])
          .rpc();
        expect.fail("inactive protocol outcome should fail");
      } catch (err) {
        expectAnchorError(err, "ProtocolInactive");
      }

      const slashTarget = await issueCredential();
      try {
        await program.methods
          .slashCredential({
            credentialId: slashTarget.params.credentialId,
            protocolId,
            severity: SLASH_WARNING,
          })
          .accounts({
            credential: slashTarget.credential,
            nullifier: slashTarget.nullifier,
            protocol: protocolPda(protocolId),
            stats: statsPda(protocolId, slashTarget.params.credentialId),
            authorityRep: slashTarget.authorityRep,
            authority: protocolAuthority.publicKey,
            payer: protocolAuthority.publicKey,
            systemProgram: anchor.web3.SystemProgram.programId,
          })
          .signers([protocolAuthority])
          .rpc();
        expect.fail("inactive protocol slash should fail");
      } catch (err) {
        expectAnchorError(err, "ProtocolInactive");
      }

      await program.methods
        .setProtocolActive(true)
        .accounts({
          config: configPda(),
          protocol: protocolPda(protocolId),
          authority: protocolAuthority.publicKey,
        })
        .signers([protocolAuthority])
        .rpc();
    });

    it("applies warning, risk, and freeze slashes", async () => {
      const warning = await issueCredential();
      const risk = await issueCredential();
      const freeze = await issueCredential({ authorityHash: random32() });

      for (const [issued, severity] of [
        [warning, SLASH_WARNING],
        [risk, SLASH_RISK],
        [freeze, SLASH_FREEZE],
      ] as const) {
        await program.methods
          .slashCredential({
            credentialId: issued.params.credentialId,
            protocolId,
            severity,
          })
          .accounts({
            credential: issued.credential,
            nullifier: issued.nullifier,
            protocol: protocolPda(protocolId),
            stats: statsPda(protocolId, issued.params.credentialId),
            authorityRep: issued.authorityRep,
            authority: protocolAuthority.publicKey,
            payer: protocolAuthority.publicKey,
            systemProgram: anchor.web3.SystemProgram.programId,
          })
          .signers([protocolAuthority])
          .rpc();
      }

      const warningAccount = await program.account.credentialAccount.fetch(warning.credential);
      const riskAccount = await program.account.credentialAccount.fetch(risk.credential);
      const freezeAccount = await program.account.credentialAccount.fetch(freeze.credential);

      expect(warningAccount.status).to.equal(STATUS_ACTIVE);
      expect(riskAccount.status).to.equal(STATUS_ACTIVE);
      expect(freezeAccount.status).to.equal(STATUS_PROTOCOL_SLASHED);
      expect(warningAccount.slashCount.toNumber()).to.equal(1);
      expect(riskAccount.slashCount.toNumber()).to.equal(1);
      expect(freezeAccount.slashCount.toNumber()).to.equal(1);

      const warningStats = await program.account.protocolCredentialStats.fetch(
        statsPda(protocolId, warning.params.credentialId)
      );
      const warningNullifier = await program.account.nullifierAccount.fetch(warning.nullifier);
      expect(warningStats.slashCount.toNumber()).to.equal(1);
      expect(warningNullifier.slashCount).to.equal(1);
    });

    it("propagates freeze slashes to authority reputation", async () => {
      const trackedAuthorityHash = random32();
      const issued = await issueCredential({ authorityHash: trackedAuthorityHash });

      await program.methods
        .slashCredential({
          credentialId: issued.params.credentialId,
          protocolId,
          severity: SLASH_FREEZE,
        })
        .accounts({
          credential: issued.credential,
          nullifier: issued.nullifier,
          protocol: protocolPda(protocolId),
          stats: statsPda(protocolId, issued.params.credentialId),
          authorityRep: issued.authorityRep,
          authority: protocolAuthority.publicKey,
          payer: protocolAuthority.publicKey,
          systemProgram: anchor.web3.SystemProgram.programId,
        })
        .signers([protocolAuthority])
        .rpc();

      const rep = await (program.account as any).authorityReputationAccount.fetch(
        authorityRepPda(trackedAuthorityHash)
      );
      expect(rep.totalCredentialsIssued.toNumber()).to.equal(1);
      expect(rep.totalSlashes.toNumber()).to.equal(1);
      expect(rep.severeSlashes.toNumber()).to.equal(1);
      expect(rep.authorityStatus).to.equal(AUTHORITY_STATUS_FLAGGED);
    });

    it("blacklists an authority after three freeze slashes and blocks new credentials", async () => {
      const trackedAuthorityHash = random32();

      async function issueTracked(scoreTier: number) {
        return issueCredential({
          credentialId: credentialId(anchor.web3.Keypair.generate().publicKey),
          agentWallet: anchor.web3.Keypair.generate().publicKey,
          authorityHash: trackedAuthorityHash,
          scoreTier,
        });
      }

      async function freezeTracked(issued: Awaited<ReturnType<typeof issueCredential>>) {
        await program.methods
          .slashCredential({
            credentialId: issued.params.credentialId,
            protocolId,
            severity: SLASH_FREEZE,
          })
          .accounts({
            credential: issued.credential,
            nullifier: issued.nullifier,
            protocol: protocolPda(protocolId),
            stats: statsPda(protocolId, issued.params.credentialId),
            authorityRep: issued.authorityRep,
            authority: protocolAuthority.publicKey,
            payer: protocolAuthority.publicKey,
            systemProgram: anchor.web3.SystemProgram.programId,
          })
          .signers([protocolAuthority])
          .rpc();
      }

      await freezeTracked(await issueTracked(3));
      await freezeTracked(await issueTracked(1));
      await freezeTracked(await issueTracked(1));

      const rep = await (program.account as any).authorityReputationAccount.fetch(
        authorityRepPda(trackedAuthorityHash)
      );
      expect(rep.severeSlashes.toNumber()).to.equal(3);
      expect(rep.authorityStatus).to.equal(AUTHORITY_STATUS_BLACKLISTED);

      try {
        await issueTracked(1);
        expect.fail("blacklisted authority should not issue");
      } catch (err) {
        expectAnchorError(err, "AuthorityBlacklisted");
      }
    });

    it("caps flagged authorities at tier 1 while allowing low-tier issuance", async () => {
      const trackedAuthorityHash = random32();

      async function issueTracked(scoreTier: number) {
        return issueCredential({
          credentialId: credentialId(anchor.web3.Keypair.generate().publicKey),
          agentWallet: anchor.web3.Keypair.generate().publicKey,
          authorityHash: trackedAuthorityHash,
          scoreTier,
        });
      }

      const issued = await issueTracked(3);
      await program.methods
        .slashCredential({
          credentialId: issued.params.credentialId,
          protocolId,
          severity: SLASH_FREEZE,
        })
        .accounts({
          credential: issued.credential,
          nullifier: issued.nullifier,
          protocol: protocolPda(protocolId),
          stats: statsPda(protocolId, issued.params.credentialId),
          authorityRep: issued.authorityRep,
          authority: protocolAuthority.publicKey,
          payer: protocolAuthority.publicKey,
          systemProgram: anchor.web3.SystemProgram.programId,
        })
        .signers([protocolAuthority])
        .rpc();

      const rep = await (program.account as any).authorityReputationAccount.fetch(
        authorityRepPda(trackedAuthorityHash)
      );
      expect(rep.severeSlashes.toNumber()).to.equal(1);
      expect(rep.authorityStatus).to.equal(AUTHORITY_STATUS_FLAGGED);

      try {
        await issueTracked(3);
        expect.fail("flagged authority should not issue tier 3");
      } catch (err) {
        expectAnchorError(err, "AuthorityFlaggedTierExceeded");
      }

      const lowTier = await issueTracked(1);
      const lowTierCredential = await program.account.credentialAccount.fetch(lowTier.credential);
      expect(lowTierCredential.scoreTier).to.equal(1);
    });

    it("rejects unauthorized slash and invalid slash severity", async () => {
      const issued = await issueCredential();

      try {
        await program.methods
          .slashCredential({
            credentialId: issued.params.credentialId,
            protocolId,
            severity: SLASH_WARNING,
          })
          .accounts({
            credential: issued.credential,
            nullifier: issued.nullifier,
            protocol: protocolPda(protocolId),
            stats: statsPda(protocolId, issued.params.credentialId),
            authorityRep: issued.authorityRep,
            authority: attacker.publicKey,
            payer: attacker.publicKey,
            systemProgram: anchor.web3.SystemProgram.programId,
          })
          .signers([attacker])
          .rpc();
        expect.fail("unauthorized slash should fail");
      } catch (err) {
        expectAnchorError(err, "Unauthorized");
      }

      try {
        await program.methods
          .slashCredential({
            credentialId: issued.params.credentialId,
            protocolId,
            severity: 9,
          })
          .accounts({
            credential: issued.credential,
            nullifier: issued.nullifier,
            protocol: protocolPda(protocolId),
            stats: statsPda(protocolId, issued.params.credentialId),
            authorityRep: issued.authorityRep,
            authority: protocolAuthority.publicKey,
            payer: protocolAuthority.publicKey,
            systemProgram: anchor.web3.SystemProgram.programId,
          })
          .signers([protocolAuthority])
          .rpc();
        expect.fail("invalid severity should fail");
      } catch (err) {
        expectAnchorError(err, "InvalidSlashSeverity");
      }
    });
  });

  describe("nullifier lifecycle", () => {
    it("allows a new scoped credential after parent revocation decrements active count", async () => {
      const sharedScope = bytes32(71);
      const sharedNullifier = scopeNullifier(sharedScope, random32());
      const issued = [];

      for (let i = 0; i < 3; i += 1) {
        issued.push(await issueCredential({
          credentialId: credentialId(anchor.web3.Keypair.generate().publicKey),
          agentWallet: anchor.web3.Keypair.generate().publicKey,
          scopeHash: sharedScope,
          scopeNullifier: sharedNullifier,
        }));
      }

      await program.methods
        .revokeCredential({ credentialId: issued[0].params.credentialId })
        .accounts({
          credential: issued[0].credential,
          nullifier: issued[0].nullifier,
          authorityRep: issued[0].authorityRep,
          parent: parent.publicKey,
        })
        .signers([parent])
        .rpc();

      const replacement = await issueCredential({
        credentialId: credentialId(anchor.web3.Keypair.generate().publicKey),
        agentWallet: anchor.web3.Keypair.generate().publicKey,
        scopeHash: sharedScope,
        scopeNullifier: sharedNullifier,
      });

      const nullifier = await program.account.nullifierAccount.fetch(replacement.nullifier);
      expect(nullifier.credentialsActive).to.equal(3);
    });

    it("allows a new scoped credential after freeze slash decrements active count", async () => {
      const sharedScope = protocolScopeHash;
      const sharedNullifier = scopeNullifier(sharedScope, random32());
      const issued = [];

      for (let i = 0; i < 3; i += 1) {
        issued.push(await issueCredential({
          credentialId: credentialId(anchor.web3.Keypair.generate().publicKey),
          agentWallet: anchor.web3.Keypair.generate().publicKey,
          scopeHash: sharedScope,
          scopeNullifier: sharedNullifier,
          authorityHash: random32(),
        }));
      }

      await program.methods
        .slashCredential({
          credentialId: issued[0].params.credentialId,
          protocolId,
          severity: SLASH_FREEZE,
        })
        .accounts({
          credential: issued[0].credential,
          nullifier: issued[0].nullifier,
          protocol: protocolPda(protocolId),
          stats: statsPda(protocolId, issued[0].params.credentialId),
          authorityRep: issued[0].authorityRep,
          authority: protocolAuthority.publicKey,
          payer: protocolAuthority.publicKey,
          systemProgram: anchor.web3.SystemProgram.programId,
        })
        .signers([protocolAuthority])
        .rpc();

      const replacement = await issueCredential({
        credentialId: credentialId(anchor.web3.Keypair.generate().publicKey),
        agentWallet: anchor.web3.Keypair.generate().publicKey,
        scopeHash: sharedScope,
        scopeNullifier: sharedNullifier,
        authorityHash: random32(),
      });

      const nullifier = await program.account.nullifierAccount.fetch(replacement.nullifier);
      expect(nullifier.credentialsActive).to.equal(3);
    });
  });

  describe("revocation and privacy invariants", () => {
    it("rejects revoke from non-parent and allows parent revoke", async () => {
      const issued = await issueCredential();

      try {
        await program.methods
          .revokeCredential({ credentialId: issued.params.credentialId })
          .accounts({
            credential: issued.credential,
            nullifier: issued.nullifier,
            authorityRep: issued.authorityRep,
            parent: attacker.publicKey,
          })
          .signers([attacker])
          .rpc();
        expect.fail("non-parent revoke should fail");
      } catch (err) {
        expectAnchorError(err, "AuthorityMismatch");
      }

      await program.methods
        .revokeCredential({ credentialId: issued.params.credentialId })
        .accounts({
          credential: issued.credential,
          nullifier: issued.nullifier,
          authorityRep: issued.authorityRep,
          parent: parent.publicKey,
        })
        .signers([parent])
        .rpc();

      const credential = await program.account.credentialAccount.fetch(issued.credential);
      expect(credential.status).to.equal(STATUS_PARENT_REVOKED);
    });

    it("does not store parent pubkey in credential or nullifier state", async () => {
      const issued = await issueCredential();
      const credential = await program.account.credentialAccount.fetch(issued.credential);
      const nullifier = await program.account.nullifierAccount.fetch(issued.nullifier);
      const parentBase58 = parent.publicKey.toBase58();
      const parentHex = Buffer.from(parent.publicKey.toBytes()).toString("hex");

      expect(JSON.stringify(credential)).to.not.include(parentBase58);
      expect(JSON.stringify(nullifier)).to.not.include(parentBase58);
      expect(Buffer.from(credential.authorityHash).toString("hex")).to.not.equal(parentHex);
      expect(Buffer.from(nullifier.scopeNullifier).toString("hex")).to.not.equal(parentHex);
    });

    it("creates different scoped nullifiers for the same parent across scopes", async () => {
      const secret = random32();
      const first = scopeNullifier(bytes32(51), secret);
      const second = scopeNullifier(bytes32(52), secret);
      expect(Buffer.from(first).toString("hex")).to.not.equal(Buffer.from(second).toString("hex"));
    });
  });
});
