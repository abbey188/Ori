import { web3 } from "@coral-xyz/anchor";
import { expect } from "chai";
import { createHash, generateKeyPairSync, sign } from "crypto";

import {
  buildSasAttestation,
  buildCredentialPresentation,
  buildCredentialPresentationPayload,
  bytesToHex,
  canonicalizeOarsReport,
  credentialPresentationMessage,
  deriveCapabilityProfile,
  deriveAuthorityHash,
  deriveConfigPda,
  deriveContextHash,
  deriveContextNullifier,
  deriveCredentialId,
  deriveCredentialPda,
  deriveMandateHash,
  deriveReportHash,
  deriveRiskEnvelope,
  deriveScopeHash,
  deriveScopeNullifier,
  deriveScoreCommitment,
  deriveTier,
  ORI_PROGRAM_ID,
  validateOarsReport,
  validateCredentialPresentation,
  verifyCredentialPresentation,
  verifyCredentialPresentationSignature,
  verifyReportSignature,
  verifyScoreCommitment,
} from "../../sdk/src";
import { OarsReport } from "../../sdk/src/types";

function hex32(fill: number): string {
  return Buffer.alloc(32, fill).toString("hex");
}

function bytes32(fill: number): Uint8Array {
  return new Uint8Array(32).fill(fill);
}

function sha256(...chunks: Uint8Array[]): string {
  const hash = createHash("sha256");
  for (const chunk of chunks) {
    hash.update(chunk);
  }
  return hash.digest("hex");
}

function sampleReport(overrides: Partial<OarsReport> = {}): OarsReport {
  const score = overrides.score ?? 82;
  const features = overrides.features ?? {
    capital_depth: 90,
    wallet_maturity: 80,
    activity_consistency: 75,
    protocol_quality: 85,
    mandate_context: 60,
    ori_accountability: 72,
  };
  const scopeHash = overrides.scope_hash ?? hex32(2);

  return {
    standard: "ori-oars-v0",
    methodology_version: "0.1",
    credential_model: "global_agent_backing",
    credential_id: hex32(1),
    agent_wallet: web3.Keypair.generate().publicKey.toBase58(),
    context_hash: scopeHash,
    scope_hash: scopeHash,
    mandate_hash: hex32(3),
    score,
    score_tier: overrides.score_tier ?? deriveTier(score),
    risk_band: 1,
    confidence: 76,
    features,
    capability_profile: deriveCapabilityProfile(features, 76, 1),
    tier_assignment: {
      assigned_tier: deriveTier(score),
      score_range: "75-100",
      primary_drivers: ["durable_capital", "mature_wallet", "positive_ori_history"],
      limiting_factors: ["mandate_context_private"],
      data_gaps: ["private_agent_policy_not_disclosed"],
      next_tier_path: "Already at the highest OARS tier; maintain clean accountability and fresh credentials.",
      confidence_note: "High wallet evidence, but mandate context is committed rather than public.",
    },
    risk_band_assignment: {
      assigned_band: 1,
      primary_risk_drivers: ["new_agent_wallet", "private_mandate_context"],
      mitigating_factors: ["short_expiry", "protocol_simulation_required"],
      policy_effect: "Execution allowed only inside a capped risk envelope.",
    },
    accountability_state: {
      previous_state: "clean",
      current_state: "watch",
      transition_reason: ["new_agent_wallet", "private_mandate_context"],
      transition_period_seconds: 2_592_000,
    },
    ori_history: {
      cold_start: false,
      positive_count: 14,
      negative_count: 1,
      slash_count: 1,
      revocation_count: 1,
    },
    risk_penalties: {
      total: 4,
      items: [
        { code: "private_mandate_context", value: 2 },
        { code: "data_quality_gap", value: 2 },
      ],
    },
    risk_envelope: deriveRiskEnvelope(deriveTier(score), 1, 76, {
      accountabilityState: "watch",
      mandateContextMode: "private_disclosed",
    }),
    data_sources: [
      { name: "goldrush", version: "v1", cluster: "mainnet-beta", query_window: "365d" },
      { name: "solana-rpc", version: "agave-3", cluster: "mainnet-beta", query_window: "365d" },
      { name: "ori-history", version: "v0", cluster: "devnet", query_window: "all" },
    ],
    algorithm_hash: hex32(4),
    issued_at: 1_700_000_000,
    expires_at: 1_700_604_800,
    ...overrides,
  };
}

describe("OARS SDK foundation", () => {
  it("derives privacy hashes without exposing parent bytes", () => {
    const parent = web3.Keypair.generate().publicKey;
    const authorityHash = deriveAuthorityHash(parent);

    expect(bytesToHex(authorityHash)).to.equal(sha256(parent.toBytes()));
    expect(Buffer.from(authorityHash).equals(Buffer.from(parent.toBytes()))).to.equal(false);
  });

  it("derives scoped nullifiers deterministically and separates scopes", () => {
    const parent = web3.Keypair.generate().publicKey;
    const secret = bytes32(9);
    const scopeA = bytes32(1);
    const scopeB = bytes32(2);

    const first = deriveScopeNullifier(parent, scopeA, secret);
    const second = deriveScopeNullifier(parent, scopeA, secret);
    const differentScope = deriveScopeNullifier(parent, scopeB, secret);
    const contextAlias = deriveContextNullifier(parent, scopeA, secret);

    expect(bytesToHex(first)).to.equal(bytesToHex(second));
    expect(bytesToHex(first)).to.equal(bytesToHex(contextAlias));
    expect(bytesToHex(first)).to.not.equal(bytesToHex(differentScope));
  });

  it("derives program addresses from the same seed contract as the program tests", () => {
    const credentialId = bytes32(7);
    const [config] = deriveConfigPda();
    const [credential] = deriveCredentialPda(credentialId);

    const expectedConfig = web3.PublicKey.findProgramAddressSync(
      [Buffer.from("config")],
      ORI_PROGRAM_ID
    )[0];
    const expectedCredential = web3.PublicKey.findProgramAddressSync(
      [Buffer.from("credential"), Buffer.from(credentialId)],
      ORI_PROGRAM_ID
    )[0];

    expect(config.toBase58()).to.equal(expectedConfig.toBase58());
    expect(credential.toBase58()).to.equal(expectedCredential.toBase58());
  });

  it("derives credential IDs deterministically from agent, nonce, and timestamp", () => {
    const agent = web3.Keypair.generate().publicKey;
    const nonce = bytes32(8);
    const issuedAt = 1_700_000_000;

    const first = deriveCredentialId(agent, nonce, issuedAt);
    const second = deriveCredentialId(agent, nonce, issuedAt);
    const changed = deriveCredentialId(agent, bytes32(9), issuedAt);

    expect(bytesToHex(first)).to.equal(bytesToHex(second));
    expect(bytesToHex(first)).to.not.equal(bytesToHex(changed));
  });

  it("derives canonical context/scope aliases and mandate hashes for platform integrations", () => {
    const scopeA = deriveScopeHash({
      protocol: "demo-defi",
      scope: "rebalance-agent",
      version: "v1",
    });
    const contextA = deriveContextHash({
      protocol: "demo-defi",
      scope: "rebalance-agent",
      version: "v1",
    });
    const scopeB = deriveScopeHash({
      version: "v1",
      scope: "rebalance-agent",
      protocol: "demo-defi",
    });
    const mandate = deriveMandateHash({
      mode: "private_disclosed",
      policy_hash: hex32(9),
    });

    expect(scopeA.length).to.equal(32);
    expect(bytesToHex(contextA)).to.equal(bytesToHex(scopeA));
    expect(bytesToHex(scopeA)).to.equal(bytesToHex(scopeB));
    expect(bytesToHex(scopeA)).to.not.equal(bytesToHex(mandate));
  });

  it("canonicalizes reports with stable key ordering", () => {
    const left = { b: 2, a: { d: 4, c: 3 } };
    const right = { a: { c: 3, d: 4 }, b: 2 };

    expect(canonicalizeOarsReport(left)).to.equal(canonicalizeOarsReport(right));
    expect(canonicalizeOarsReport(left)).to.equal('{"a":{"c":3,"d":4},"b":2}');
  });

  it("commits to OARS reports and verifies the commitment", () => {
    const report = sampleReport();
    const salt = bytes32(5);
    const commitment = deriveScoreCommitment(report, salt);

    expect(commitment.length).to.equal(32);
    expect(verifyScoreCommitment(report, salt, commitment)).to.equal(true);
    expect(verifyScoreCommitment({ ...report, confidence: 75 }, salt, commitment)).to.equal(false);
    expect(verifyScoreCommitment(report, bytes32(6), commitment)).to.equal(false);
  });

  it("validates OARS reports and rejects sensitive parent fields", () => {
    const report = sampleReport();
    expect(validateOarsReport(report)).to.deep.equal([]);

    const invalidTier = { ...report, score_tier: 0 };
    expect(validateOarsReport(invalidTier)).to.include("score_tier must match score");

    const invalidTierExplanation = {
      ...report,
      tier_assignment: { ...report.tier_assignment, assigned_tier: 1 },
    };
    expect(validateOarsReport(invalidTierExplanation)).to.include(
      "tier_assignment.assigned_tier must match score_tier"
    );

    const invalidState = {
      ...report,
      accountability_state: { ...report.accountability_state, current_state: "unknown" },
    };
    expect(validateOarsReport(invalidState)).to.include(
      "accountability_state.current_state is invalid"
    );

    const invalidOriHistory = {
      ...report,
      ori_history: { ...report.ori_history, cold_start: "false" },
    };
    expect(validateOarsReport(invalidOriHistory)).to.include(
      "ori_history.cold_start must be boolean"
    );

    const invalidAction = {
      ...report,
      risk_envelope: {
        ...report.risk_envelope,
        allowed_action_classes: ["read", "withdraw"],
      },
    };
    expect(validateOarsReport(invalidAction)).to.include(
      "risk_envelope.allowed_action_classes.1 must be a canonical OARS action class"
    );

    const invalidCapability = {
      ...report,
      capability_profile: {
        ...report.capability_profile,
        lending: {
          ...report.capability_profile.lending,
          recommended_action_classes: ["read", "borrow_everything"],
        },
      },
    };
    expect(validateOarsReport(invalidCapability)).to.include(
      "capability_profile.lending.recommended_action_classes.1 must be a canonical OARS action class"
    );

    const invalidBehavior = sampleReport({
      behavior_profile: {
        archetype: "risky_execution",
        recent_window: {
          transactions: 10,
          timestamped_transactions: 10,
          active_days: 1,
          query_window: "unknown",
          failed_transactions: 11,
          failed_ratio_bps: 12000,
          protocol_interactions: 3,
        },
        interpretation: ["invalid_ratio"],
        recommended_controls: ["read", "quote"],
      },
    });
    expect(validateOarsReport(invalidBehavior)).to.include(
      "behavior_profile.recent_window.failed_ratio_bps must be at most 10000"
    );

    const leakedParent = { ...report, parent_wallet: web3.Keypair.generate().publicKey.toBase58() };
    expect(validateOarsReport(leakedParent)).to.include(
      "report must not contain a raw parent wallet field"
    );
  });

  it("validates cold-start Ori history reports", () => {
    const coldStart = sampleReport({
      features: {
        capital_depth: 40,
        wallet_maturity: 30,
        activity_consistency: 30,
        protocol_quality: 30,
        mandate_context: 60,
        ori_accountability: 50,
      },
      accountability_state: {
        previous_state: "clean",
        current_state: "clean",
        transition_reason: ["ori_history_cold_start"],
        transition_period_seconds: 0,
      },
      ori_history: {
        cold_start: true,
        positive_count: 0,
        negative_count: 0,
        slash_count: 0,
        revocation_count: 0,
      },
    });

    expect(validateOarsReport(coldStart)).to.deep.equal([]);
  });

  it("maps scores to tiers and derives conservative risk envelopes", () => {
    expect(deriveTier(0)).to.equal(0);
    expect(deriveTier(24)).to.equal(0);
    expect(deriveTier(25)).to.equal(1);
    expect(deriveTier(49)).to.equal(1);
    expect(deriveTier(50)).to.equal(2);
    expect(deriveTier(74)).to.equal(2);
    expect(deriveTier(75)).to.equal(3);
    expect(deriveTier(100)).to.equal(3);

    const frozenPolicy = deriveRiskEnvelope(3, 3, 90);
    expect(frozenPolicy.allowed_action_classes).to.deep.equal(["read", "quote"]);
    expect(frozenPolicy.requires_protocol_simulation).to.equal(true);

    const primePolicy = deriveRiskEnvelope(3, 0, 90);
    expect(primePolicy.allowed_action_classes).to.include("execute_scoped");

    const constrainedPolicy = deriveRiskEnvelope(2, 1, 74, {
      accountabilityState: "watch",
      mandateContextMode: "private_disclosed",
    });
    expect(constrainedPolicy.allowed_action_classes).to.include("execute_small");
    expect(constrainedPolicy.requires_protocol_simulation).to.equal(true);

    const cappedByProtocol = deriveRiskEnvelope(3, 0, 90, {
      protocolPolicy: {
        allowedActionClasses: ["read", "quote", "execute_small"],
        blockedActionClasses: ["execute_scoped"],
      },
    });
    expect(cappedByProtocol.allowed_action_classes).to.deep.equal(["read", "quote", "execute_small"]);
  });

  it("builds compact SAS attestations from OARS reports", () => {
    const report = sampleReport();
    const attestation = buildSasAttestation(report);

    expect(attestation).to.deep.equal({
      score_tier: report.score_tier,
      risk_band: report.risk_band,
      context_hash: report.context_hash,
      scope_hash: report.scope_hash,
      credential_id: report.credential_id,
    });
  });

  it("builds and verifies credential presentations", () => {
    const { publicKey, privateKey } = generateKeyPairSync("ed25519");
    const spki = publicKey.export({ format: "der", type: "spki" }) as Buffer;
    const agentWallet = new web3.PublicKey(spki.subarray(spki.length - 32));
    const report = sampleReport({ agent_wallet: agentWallet.toBase58() });
    const payload = buildCredentialPresentationPayload(report);
    const [credentialPda] = deriveCredentialPda(report.credential_id);
    const signature = sign(null, Buffer.from(credentialPresentationMessage(payload)), privateKey);
    const presentation = buildCredentialPresentation(payload, signature);

    expect(payload.verify_at).to.equal(credentialPda.toBase58());
    expect(presentation.standard).to.equal("ori-credential-presentation-v1");
    expect(verifyCredentialPresentationSignature(presentation)).to.equal(true);
    expect(validateCredentialPresentation(presentation, report.issued_at)).to.deep.equal([]);
    expect(verifyCredentialPresentation(presentation, report.issued_at)).to.equal(true);
    expect(verifyCredentialPresentationSignature({
      ...presentation,
      risk_band: 3,
    })).to.equal(false);
    expect(validateCredentialPresentation({
      ...presentation,
      verify_at: web3.Keypair.generate().publicKey.toBase58(),
    }, report.issued_at)).to.include("credential presentation verify_at must match credential_id PDA");
    expect(validateCredentialPresentation(presentation, report.expires_at + 1))
      .to.include("credential presentation is expired");
  });

  it("verifies Ed25519 report signatures over the report hash", () => {
    const report = sampleReport();
    const reportHash = deriveReportHash(report);
    const message = Buffer.from(reportHash, "hex");
    const { publicKey, privateKey } = generateKeyPairSync("ed25519");
    const spki = publicKey.export({ format: "der", type: "spki" }) as Buffer;
    const solanaPublicKey = new web3.PublicKey(spki.subarray(spki.length - 32));
    const signature = sign(null, message, privateKey);

    expect(verifyReportSignature(reportHash, solanaPublicKey, signature, message)).to.equal(true);
    expect(verifyReportSignature(reportHash, web3.Keypair.generate().publicKey, signature, message)).to.equal(false);
  });
});
