import { AnchorProvider, web3 } from "@coral-xyz/anchor";
import { expect } from "chai";

import {
  OriClient,
  ORI_PROGRAM_ID,
  deriveAuthorityHash,
  deriveConfigPda,
  deriveScopeNullifier,
} from "../../sdk/src";

function bytes32(fill: number): Uint8Array {
  return new Uint8Array(32).fill(fill);
}

function makeProvider(): AnchorProvider {
  const payer = web3.Keypair.generate();
  const wallet: ConstructorParameters<typeof AnchorProvider>[1] = {
    publicKey: payer.publicKey,
    signTransaction: async <T extends web3.Transaction | web3.VersionedTransaction>(tx: T) => tx,
    signAllTransactions: async <T extends web3.Transaction | web3.VersionedTransaction>(txs: T[]) => txs,
  };

  return new AnchorProvider(
    new web3.Connection("http://127.0.0.1:8899", "confirmed"),
    wallet,
    { commitment: "confirmed" }
  );
}

describe("Ori SDK client", () => {
  it("creates an Anchor client with the Ori program ID and PDA helpers", () => {
    const client = OriClient.fromProvider(makeProvider());
    const [expectedConfig] = deriveConfigPda();

    expect(client.programId.toBase58()).to.equal(ORI_PROGRAM_ID.toBase58());
    expect(client.configPda().toBase58()).to.equal(expectedConfig.toBase58());
  });

  it("builds initialize config instructions with derived accounts", async () => {
    const client = OriClient.fromProvider(makeProvider());
    const admin = web3.Keypair.generate().publicKey;
    const ix = await client.initializeConfig({ admin }).instruction();

    expect(ix.programId.toBase58()).to.equal(ORI_PROGRAM_ID.toBase58());
    expect(ix.keys.map((key) => key.pubkey.toBase58())).to.include(client.configPda().toBase58());
    expect(ix.keys.map((key) => key.pubkey.toBase58())).to.include(admin.toBase58());
    expect(ix.keys.map((key) => key.pubkey.toBase58())).to.include(
      web3.SystemProgram.programId.toBase58()
    );
  });

  it("builds issue credential account maps from canonical inputs", async () => {
    const client = OriClient.fromProvider(makeProvider());
    const parent = web3.Keypair.generate().publicKey;
    const agent = web3.Keypair.generate().publicKey;
    const issuer = web3.Keypair.generate().publicKey;
    const engineId = bytes32(1);
    const credentialId = bytes32(2);
    const scopeHash = bytes32(3);
    const scopeNullifier = deriveScopeNullifier(parent, scopeHash, bytes32(4));
    const builder = client.issueCredential({
      engineId,
      issuer,
      credentialId,
      agentWallet: agent,
      authorityHash: deriveAuthorityHash(parent),
      scopeNullifier,
      scoreTier: 3,
      riskBand: 1,
      mandateHash: bytes32(5),
      scopeHash,
      scoreCommitment: bytes32(6),
      expiresAt: 0,
    });
    const pubkeys = await builder.pubkeys();

    expect(pubkeys.config?.toBase58()).to.equal(client.configPda().toBase58());
    expect(pubkeys.credential?.toBase58()).to.equal(client.credentialPda(credentialId).toBase58());
    expect(pubkeys.nullifier?.toBase58()).to.equal(client.nullifierPda(scopeNullifier).toBase58());
    expect(client.authorityReputationPda(deriveAuthorityHash(parent)).toBase58()).to.be.a("string");
    if (pubkeys.authorityRep) {
      expect(pubkeys.authorityRep.toBase58()).to.equal(
        client.authorityReputationPda(deriveAuthorityHash(parent)).toBase58()
      );
    }
    expect(pubkeys.scoringEngine?.toBase58()).to.equal(client.scoringEnginePda(engineId).toBase58());
    expect(pubkeys.issuer?.toBase58()).to.equal(issuer.toBase58());
    expect(pubkeys.payer?.toBase58()).to.equal(issuer.toBase58());
  });

  it("builds protocol feedback account maps and validates slash/revoke nullifiers", async () => {
    const client = OriClient.fromProvider(makeProvider());
    const authority = web3.Keypair.generate().publicKey;
    const protocolId = bytes32(7);
    const credentialId = bytes32(8);
    const scopeNullifier = bytes32(9);
    const authorityHash = bytes32(10);
    const outcomePubkeys = await client.recordOutcome({
      credentialId,
      protocolId,
      positive: true,
      authority,
      authorityHash,
    }).pubkeys();

    expect(outcomePubkeys.credential?.toBase58()).to.equal(
      client.credentialPda(credentialId).toBase58()
    );
    expect(outcomePubkeys.protocol?.toBase58()).to.equal(client.protocolPda(protocolId).toBase58());
    expect(outcomePubkeys.stats?.toBase58()).to.equal(
      client.protocolStatsPda(protocolId, credentialId).toBase58()
    );
    expect(client.authorityReputationPda(authorityHash).toBase58()).to.be.a("string");
    if (outcomePubkeys.authorityRep) {
      expect(outcomePubkeys.authorityRep.toBase58()).to.equal(
        client.authorityReputationPda(authorityHash).toBase58()
      );
    }

    const slashPubkeys = await client.slashCredential({
      credentialId,
      protocolId,
      severity: 0,
      authority,
      scopeNullifier,
      authorityHash,
    }).pubkeys();

    expect(slashPubkeys.nullifier?.toBase58()).to.equal(client.nullifierPda(scopeNullifier).toBase58());
    if (slashPubkeys.authorityRep) {
      expect(slashPubkeys.authorityRep.toBase58()).to.equal(
        client.authorityReputationPda(authorityHash).toBase58()
      );
    }
    expect(() =>
      client.slashCredential({
        credentialId,
        protocolId,
        severity: 0,
        authority,
        scopeNullifier,
      })
    ).to.throw("authorityHash or authorityRep is required");

    expect(() =>
      client.revokeCredential({
        credentialId,
        parent: authority,
        scopeNullifier,
      })
    ).to.throw("authorityHash or authorityRep is required");
  });

  it("rejects invalid score tiers, risk bands, and slash severities before building", () => {
    const client = OriClient.fromProvider(makeProvider());
    const key = web3.Keypair.generate().publicKey;

    expect(() =>
      client.issueCredential({
        engineId: bytes32(1),
        issuer: key,
        credentialId: bytes32(2),
        agentWallet: key,
        authorityHash: bytes32(3),
        scopeNullifier: bytes32(4),
        scoreTier: 4,
        riskBand: 1,
        mandateHash: bytes32(5),
        scopeHash: bytes32(6),
        scoreCommitment: bytes32(7),
        expiresAt: 0,
      })
    ).to.throw("scoreTier must be an integer from 0 to 3");

    expect(() =>
      client.slashCredential({
        credentialId: bytes32(8),
        protocolId: bytes32(9),
        severity: 3,
        authority: key,
        scopeNullifier: bytes32(10),
        authorityHash: bytes32(11),
      })
    ).to.throw("severity must be an integer from 0 to 2");
  });
});
