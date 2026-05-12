import { expect } from "chai";

import {
  deriveAgentReputationIdentity,
  deriveParentReputationContext,
} from "../../sdk/src";

describe("Reputation identity", () => {
  it("derives parent context and sybil flags without exposing a parent identifier", () => {
    const context = deriveParentReputationContext({
      features: {
        capital_depth: 61,
        wallet_maturity: 10,
        activity_consistency: 0,
        protocol_quality: 38,
      },
      evidencePlan: {
        helius_top_sources: "jupiter,raydium",
        goldrush: "live_disabled",
        ori_history: "cold_start",
        dune_sim: "live",
        helius: "live",
      },
      behaviorProfile: {
        archetype: "risky_execution",
        recent_window: {
          transactions: 3000,
          timestamped_transactions: 3000,
          active_days: 1,
          query_window: "unknown",
          failed_transactions: 2570,
          failed_ratio_bps: 8567,
          protocol_interactions: 35,
        },
        interpretation: ["helius_observed_swaps", "high_failed_transaction_ratio"],
        recommended_controls: ["read", "quote"],
      },
    });

    expect(context.privacy_level).to.equal("derived_only");
    expect(context.capital_depth_band).to.equal("meaningful");
    expect(context.execution_quality).to.equal("high_failure");
    expect(context.sybil_risk).to.equal("high");
    expect(context.sybil_flags).to.include("single_window_activity_spike");
    expect(context.defi_roles).to.include("swap_user");
  });

  it("constrains agent identity when backing has high failed execution", () => {
    const parentContext = deriveParentReputationContext({
      features: {
        capital_depth: 61,
        wallet_maturity: 10,
        activity_consistency: 0,
        protocol_quality: 38,
      },
      behaviorProfile: {
        archetype: "risky_execution",
        recent_window: {
          transactions: 3000,
          timestamped_transactions: 3000,
          active_days: 1,
          query_window: "unknown",
          failed_transactions: 2570,
          failed_ratio_bps: 8567,
          protocol_interactions: 35,
        },
        interpretation: ["high_failed_transaction_ratio"],
        recommended_controls: ["read", "quote"],
      },
    });
    const identity = deriveAgentReputationIdentity({
      parentContext,
      report: {
        risk_envelope: {
          allowed_action_classes: ["read", "quote", "propose"],
          requires_protocol_simulation: true,
          max_credential_age_seconds: 604800,
        },
      } as any,
    });

    expect(identity.identity_state).to.equal("backed_execution_constrained");
    expect(identity.backing_quality).to.equal("real_but_execution_risky");
    expect(identity.recommended_authority).to.deep.equal(["read", "quote"]);
    expect(identity.privacy_boundary).to.equal("parent_derived_no_parent_identifier");
  });
});
