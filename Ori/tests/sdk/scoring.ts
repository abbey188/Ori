import { web3 } from "@coral-xyz/anchor";
import { expect } from "chai";

import {
  buildOarsCredential,
  buildOarsReport,
  bytesToHex,
  calculateOarsScore,
  deriveAgentMandateHash,
  deriveCapabilityProfile,
  deriveMandateContextScore,
  evaluateCapabilityPolicy,
  validateOarsReport,
  verifyScoreCommitment,
} from "../../sdk/src";
import { AgentMandate } from "../../sdk/src/types";

function bytes32(fill: number): Uint8Array {
  return new Uint8Array(32).fill(fill);
}

function baseInput() {
  return {
    agentWallet: web3.Keypair.generate().publicKey,
    credentialNonce: bytes32(1),
    scopeHash: bytes32(2),
    mandateHash: bytes32(3),
    algorithmHash: bytes32(4),
    salt: bytes32(5),
    issuedAt: 1_700_000_000,
    expiresAt: 1_700_604_800,
    mandateContextMode: "private_disclosed" as const,
    features: {
      capital_depth: 90,
      wallet_maturity: 80,
      activity_consistency: 75,
      protocol_quality: 85,
      ori_accountability: 72,
    },
    riskPenalties: [
      { code: "private_mandate_context", value: 2 },
      { code: "data_quality_gap", value: 2 },
    ],
    oriHistory: {
      cold_start: false,
      positive_count: 14,
      negative_count: 1,
      slash_count: 1,
      revocation_count: 1,
    },
    dataSources: [
      { name: "goldrush", version: "v1", cluster: "mainnet-beta", query_window: "365d" },
      { name: "solana-rpc", version: "agave-3", cluster: "mainnet-beta", query_window: "365d" },
      { name: "ori-history", version: "v0", cluster: "devnet", query_window: "all" },
    ],
  };
}

describe("OARS reference scoring engine", () => {
  it("calculates the V1 weighted score from normalized features and penalties", () => {
    const score = calculateOarsScore(
      {
        capital_depth: 90,
        wallet_maturity: 80,
        activity_consistency: 75,
        protocol_quality: 85,
        mandate_context: 70,
        ori_accountability: 72,
      },
      [
        { code: "private_mandate_context", value: 2 },
        { code: "data_quality_gap", value: 2 },
      ]
    );

    expect(score).to.equal(76);
  });

  it("maps mandate context modes to deterministic evidence scores", () => {
    expect(deriveMandateContextScore("public_declared")).to.equal(90);
    expect(deriveMandateContextScore("private_disclosed")).to.equal(70);
    expect(deriveMandateContextScore("commitment_only")).to.equal(50);
    expect(deriveMandateContextScore("missing_or_unstable")).to.equal(20);
  });

  it("calibrates thin live evidence to a readable confidence floor", () => {
    const output = buildOarsReport({
      ...baseInput(),
      features: {
        capital_depth: 10,
        wallet_maturity: 5,
        activity_consistency: 0,
        protocol_quality: 20,
        ori_accountability: 50,
      },
      riskPenalties: [{ code: "failed_transaction_pattern", value: 15 }],
      oriHistory: { cold_start: true },
      dataSources: [
        { name: "dune-sim", version: "svm-beta", cluster: "solana", query_window: "same_day" },
        { name: "solana-rpc", version: "web3.js", cluster: "mainnet-beta", query_window: "unknown" },
      ],
    });

    expect(output.report.confidence).to.equal(20);
    expect(output.report.tier_assignment.next_tier_path).to.include("activity_consistency is 0");
  });

  it("hashes typed agent mandates deterministically", () => {
    const agent = web3.Keypair.generate().publicKey.toBase58();
    const mandate: AgentMandate = {
      version: "v1" as const,
      agent_wallet: agent,
      purpose: "Treasury quote and rebalance agent",
      authorized_domains: ["treasury", "trading"],
      authorized_action_classes: ["read", "quote", "propose"],
      valid_from: 1_700_000_000,
      valid_until: 1_700_604_800,
    };

    expect(bytesToHex(deriveAgentMandateHash(mandate))).to.equal(bytesToHex(deriveAgentMandateHash(mandate)));
  });

  it("builds deterministic valid OARS reports and commitments", () => {
    const input = baseInput();
    const first = buildOarsReport(input);
    const second = buildOarsReport(input);

    expect(first.report).to.deep.equal(second.report);
    expect(bytesToHex(first.scoreCommitment)).to.equal(bytesToHex(second.scoreCommitment));
    expect(validateOarsReport(first.report)).to.deep.equal([]);
    expect(first.report.score).to.equal(76);
    expect(first.report.score_tier).to.equal(3);
    expect(first.report.risk_band).to.equal(1);
    expect(first.report.credential_model).to.equal("global_agent_backing");
    expect(first.report.context_hash).to.equal(first.report.scope_hash);
    expect(first.report.features.mandate_context).to.equal(70);
    expect(first.report.capability_profile.trading.score).to.be.greaterThan(70);
    expect(first.report.capability_profile.lending.recommended_action_classes).to.include("execute_small");
    expect(first.report.risk_penalties.total).to.equal(4);
    expect(first.report.tier_assignment.next_tier_path).to.be.a("string").and.not.equal("");
    expect(first.sasAttestation).to.deep.equal({
      score_tier: first.report.score_tier,
      risk_band: first.report.risk_band,
      context_hash: first.report.context_hash,
      scope_hash: first.report.scope_hash,
      credential_id: first.report.credential_id,
    });
    expect(verifyScoreCommitment(first.report, input.salt, first.scoreCommitment)).to.equal(true);
  });

  it("embeds behavior profiles for high-execution wallet patterns", () => {
    const output = buildOarsReport({
      ...baseInput(),
      behaviorProfile: {
        archetype: "risky_execution",
        recent_window: {
          transactions: 5000,
          timestamped_transactions: 5000,
          active_days: 1,
          query_window: "unknown",
          failed_transactions: 4280,
          failed_ratio_bps: 8560,
          protocol_interactions: 42,
        },
        interpretation: [
          "high_volume_same_day_activity",
          "high_failed_transaction_ratio",
          "recent_window_does_not_establish_long_range_maturity",
        ],
        recommended_controls: ["read", "quote"],
      },
    });

    expect(output.report.behavior_profile?.archetype).to.equal("risky_execution");
    expect(output.report.behavior_profile?.recent_window.failed_ratio_bps).to.equal(8560);
    expect(validateOarsReport(output.report)).to.deep.equal([]);
  });

  it("derives capability profiles so protocols can evaluate intent without separate credentials", () => {
    const profile = deriveCapabilityProfile(
      {
        capital_depth: 80,
        wallet_maturity: 75,
        activity_consistency: 90,
        protocol_quality: 85,
        mandate_context: 50,
        ori_accountability: 70,
      },
      80,
      1,
      [{ code: "liquidation_events", value: 10 }]
    );

    expect(profile.trading.score).to.be.greaterThan(profile.lending.score);
    expect(profile.lending.limitations).to.include("liquidation_events");
    expect(profile.read_only.recommended_action_classes).to.deep.equal(["read", "quote"]);
  });

  it("evaluates protocol capability questions against one global report", () => {
    const report = buildOarsReport(baseInput()).report;
    const lendingDecision = evaluateCapabilityPolicy(report, {
      domain: "lending",
      minScore: 70,
      minConfidence: 70,
      maxRiskBand: 1,
      requestedActionClass: "execute_small",
      requestedValueUsd: 500,
    });
    const oversizedDecision = evaluateCapabilityPolicy(report, {
      domain: "lending",
      minScore: 70,
      minConfidence: 70,
      maxRiskBand: 1,
      requestedActionClass: "execute_scoped",
      requestedValueUsd: 10_000,
    });

    expect(lendingDecision.allowed).to.equal(true);
    expect(lendingDecision.allowed_action_classes).to.include("execute_small");
    expect(oversizedDecision.allowed).to.equal(false);
    expect(oversizedDecision.reasons).to.include("requested action execute_scoped is not recommended for this capability");
    expect(oversizedDecision.warnings).to.include(
      "requested value must be evaluated by the integrating protocol"
    );
    expect(oversizedDecision.value_policy_note).to.include("protocols set value limits");
  });

  it("applies cold-start defaults without treating new users as guilty", () => {
    const input = {
      ...baseInput(),
      mandateContextMode: "commitment_only" as const,
      features: {
        capital_depth: 40,
        wallet_maturity: 35,
        activity_consistency: 30,
        protocol_quality: 35,
      },
      riskPenalties: [],
      oriHistory: undefined,
    };
    const output = buildOarsReport(input);

    expect(output.report.ori_history.cold_start).to.equal(true);
    expect(output.report.features.ori_accountability).to.equal(50);
    expect(output.report.accountability_state.current_state).to.equal("clean");
    expect(output.report.confidence).to.be.lessThan(50);
    expect(output.report.risk_band).to.be.greaterThan(0);
  });

  it("builds program-ready credential issuance inputs without leaking parent in the report", () => {
    const parent = web3.Keypair.generate().publicKey;
    const issuer = web3.Keypair.generate().publicKey;
    const output = buildOarsCredential({
      ...baseInput(),
      parentWallet: parent,
      scopeNullifierSecret: bytes32(9),
      engineId: bytes32(10),
      issuer,
    });

    expect(output.issueCredentialInput.issuer).to.equal(issuer);
    expect(bytesToHex(output.issueCredentialInput.credentialId as Uint8Array)).to.equal(
      output.report.credential_id
    );
    expect(bytesToHex(output.issueCredentialInput.scoreCommitment as Uint8Array)).to.equal(
      bytesToHex(output.scoreCommitment)
    );
    expect(Buffer.from(output.authorityHash).equals(Buffer.from(parent.toBytes()))).to.equal(false);
    expect(JSON.stringify(output.report)).to.not.include(parent.toBase58());
  });

  it("rejects malformed normalized scoring inputs before report construction", () => {
    expect(() =>
      buildOarsReport({
        ...baseInput(),
        features: {
          capital_depth: 101,
          wallet_maturity: 80,
          activity_consistency: 75,
          protocol_quality: 85,
        },
      })
    ).to.throw("features.capital_depth must be an integer from 0 to 100");

    expect(() =>
      buildOarsReport({
        ...baseInput(),
        riskPenalties: [{ code: "", value: 1 }],
      })
    ).to.throw("risk penalty code must be a non-empty string");
  });
});
