import {
  AgentComplianceReport,
} from "./agent-compliance";
import {
  AgentMandate,
  AgentReputationIdentity,
  OarsActionClass,
  OarsBehaviorProfile,
  OarsFeatures,
  OarsReport,
  OarsSybilRisk,
  ParentReputationContext,
} from "./types";

export interface ParentReputationContextInput {
  features: Partial<OarsFeatures>;
  behaviorProfile?: OarsBehaviorProfile;
  evidencePlan?: Record<string, string>;
}

export interface AgentReputationIdentityInput {
  report?: OarsReport;
  parentContext?: ParentReputationContext;
  mandate?: AgentMandate;
  complianceReport?: AgentComplianceReport;
}

export function deriveParentReputationContext(
  input: ParentReputationContextInput
): ParentReputationContext {
  const behavior = input.behaviorProfile;
  const window = behavior?.recent_window;
  const evidencePlan = input.evidencePlan ?? {};
  const protocolExposure = protocolExposureFromEvidence(evidencePlan, behavior);
  const defiRoles = defiRolesFromExposure(protocolExposure, behavior);
  const sybilFlags = deriveSybilFlags(input);
  const sybilRisk = deriveSybilRisk(sybilFlags, behavior);

  return {
    privacy_level: "derived_only",
    capital_depth_band: capitalDepthBand(input.features.capital_depth ?? 0),
    active_day_count: window?.active_days ?? numberFromEvidence(evidencePlan.dune_sim_active_days),
    recent_transaction_count: window?.transactions ?? numberFromEvidence(evidencePlan.dune_sim_transactions),
    recent_query_window: window?.query_window ?? evidencePlan.dune_sim_query_window ?? "unknown",
    protocol_surface_count: window?.protocol_interactions ??
      numberFromEvidence(evidencePlan.dune_sim_protocol_interactions),
    protocol_exposure: protocolExposure,
    defi_roles: defiRoles,
    behavior_archetype: behavior?.archetype ?? "insufficient_evidence",
    execution_quality: executionQuality(behavior),
    sybil_risk: sybilRisk,
    sybil_flags: sybilFlags,
    evidence_limitations: evidenceLimitations(input),
  };
}

export function deriveAgentReputationIdentity(
  input: AgentReputationIdentityInput
): AgentReputationIdentity {
  const parentContext = input.parentContext;
  const report = input.report;
  const compliance = input.complianceReport;
  const recommendedAuthority = deriveRecommendedAuthority(report, parentContext, compliance);
  const mandateFit = deriveMandateFit(input);
  const behaviorState = compliance
    ? behaviorStateFromCompliance(compliance)
    : parentContext?.behavior_archetype === "cold_start"
      ? "agent_not_observed"
      : "pre_compliance";

  return {
    identity_state: identityState(parentContext, compliance),
    backing_quality: backingQuality(report, parentContext),
    mandate_fit: mandateFit,
    behavior_state: behaviorState,
    sybil_risk: parentContext?.sybil_risk ?? "unknown",
    recommended_authority: recommendedAuthority,
    requires_simulation: report?.risk_envelope.requires_protocol_simulation ?? true,
    escalation_path: escalationPath(recommendedAuthority, mandateFit, behaviorState, parentContext),
    privacy_boundary: "parent_derived_no_parent_identifier",
  };
}

function capitalDepthBand(value: number): ParentReputationContext["capital_depth_band"] {
  if (value <= 0) {
    return "none";
  }
  if (value < 30) {
    return "thin";
  }
  if (value < 55) {
    return "moderate";
  }
  if (value < 80) {
    return "meaningful";
  }
  return "large";
}

function deriveSybilFlags(input: ParentReputationContextInput): string[] {
  const behavior = input.behaviorProfile;
  const window = behavior?.recent_window;
  const flags = new Set<string>();
  const capitalDepth = input.features.capital_depth ?? 0;

  if (!behavior || !window) {
    flags.add("limited_parent_behavior_context");
  }

  if (capitalDepth >= 50 && (input.features.wallet_maturity ?? 0) < 25) {
    flags.add("meaningful_capital_with_weak_maturity");
  }

  if ((window?.transactions ?? 0) >= 1000 && (window?.active_days ?? 0) <= 2) {
    flags.add("single_window_activity_spike");
  }

  if ((window?.failed_ratio_bps ?? 0) >= 5000) {
    flags.add("high_failed_execution_ratio");
  }

  if (behavior?.archetype === "airdrop_or_farm" || behavior?.interpretation.some((item) => /airdrop|farm/.test(item))) {
    flags.add("airdrop_or_farm_pattern");
  }

  if ((window?.protocol_interactions ?? 0) <= 1 && (window?.transactions ?? 0) >= 50) {
    flags.add("thin_protocol_diversity");
  }

  if ((window?.query_window ?? "unknown") === "unknown") {
    flags.add("long_range_history_not_established");
  }

  return Array.from(flags).sort();
}

function deriveSybilRisk(flags: string[], behavior?: OarsBehaviorProfile): OarsSybilRisk {
  if (!behavior) {
    return "unknown";
  }

  if (
    flags.includes("single_window_activity_spike") &&
    (flags.includes("high_failed_execution_ratio") || flags.includes("meaningful_capital_with_weak_maturity"))
  ) {
    return "high";
  }

  if (flags.length >= 2 || behavior.archetype === "bot_or_searcher" || behavior.archetype === "risky_execution") {
    return "medium";
  }

  return "low";
}

function executionQuality(behavior?: OarsBehaviorProfile): ParentReputationContext["execution_quality"] {
  const failedRatio = behavior?.recent_window.failed_ratio_bps;
  if (failedRatio === undefined) {
    return "unknown";
  }
  if (failedRatio >= 5000) {
    return "high_failure";
  }
  if (failedRatio >= 1000) {
    return "mixed";
  }
  return "clean";
}

function evidenceLimitations(input: ParentReputationContextInput): string[] {
  const limitations = new Set<string>();
  const behavior = input.behaviorProfile;
  const evidencePlan = input.evidencePlan ?? {};

  if (!behavior) {
    limitations.add("missing_behavior_profile");
  }
  if (behavior?.recent_window.query_window === "unknown") {
    limitations.add("recent_window_only");
  }
  if (evidencePlan.goldrush === "missing_api_key" || evidencePlan.goldrush === "live_disabled") {
    limitations.add("portfolio_history_limited");
  }
  if (evidencePlan.ori_history === "cold_start") {
    limitations.add("ori_accountability_cold_start");
  }
  if (evidencePlan.dune_sim !== "live" && evidencePlan.dune_sim !== "json") {
    limitations.add("dune_parent_history_limited");
  }
  if (evidencePlan.helius !== "live" && evidencePlan.helius !== "json") {
    limitations.add("semantic_transaction_context_limited");
  }

  return Array.from(limitations).sort();
}

function protocolExposureFromEvidence(
  evidencePlan: Record<string, string>,
  behavior?: OarsBehaviorProfile
): string[] {
  const exposure = new Set<string>();

  for (const source of (evidencePlan.helius_top_sources ?? "").split(",")) {
    const normalized = source.trim().toLowerCase();
    if (normalized && normalized !== "unknown") {
      exposure.add(normalized);
    }
  }

  for (const item of behavior?.interpretation ?? []) {
    const sourceMatch = /^helius_top_sources_(.+)$/.exec(item);
    if (sourceMatch) {
      for (const source of sourceMatch[1].split("_")) {
        if (source && source !== "unknown") {
          exposure.add(source);
        }
      }
    }
  }

  return Array.from(exposure).sort();
}

function defiRolesFromExposure(
  exposure: string[],
  behavior?: OarsBehaviorProfile
): string[] {
  const roles = new Set<string>();
  const interpretation = behavior?.interpretation ?? [];

  if (exposure.some((source) => /jupiter|raydium|orca|meteora|drift/.test(source)) ||
    interpretation.includes("helius_observed_swaps")) {
    roles.add("swap_user");
  }

  if (exposure.some((source) => /raydium|orca|meteora/.test(source))) {
    roles.add("liquidity_or_amm_user");
  }

  if (exposure.some((source) => /kamino|marginfi|solend/.test(source))) {
    roles.add("lending_user");
  }

  if (exposure.some((source) => /jito|marinade|sanctum/.test(source))) {
    roles.add("staking_or_lst_user");
  }

  return Array.from(roles).sort();
}

function deriveRecommendedAuthority(
  report?: OarsReport,
  parentContext?: ParentReputationContext,
  compliance?: AgentComplianceReport
): OarsActionClass[] {
  const allowed = new Set<OarsActionClass>(report?.risk_envelope.allowed_action_classes ?? ["read", "quote"]);

  if (parentContext?.execution_quality === "high_failure" || parentContext?.sybil_risk === "high") {
    return ["read", "quote"];
  }

  if (compliance) {
    if (compliance.recommendation === "slash" || compliance.recommendation === "revoke") {
      return ["read"];
    }
    if (compliance.recommendation === "review") {
      return Array.from(allowed).filter((action) => action === "read" || action === "quote");
    }
  }

  return Array.from(allowed).sort();
}

function deriveMandateFit(input: AgentReputationIdentityInput): string {
  const mandate = input.mandate;
  const parentContext = input.parentContext;
  if (!mandate) {
    return "mandate_not_disclosed";
  }

  const asksExecution = mandate.authorized_action_classes.some((action) =>
    action === "execute_small" || action === "execute_scoped" || action === "execute_full"
  );

  if (asksExecution && parentContext?.execution_quality === "high_failure") {
    return "misaligned_execution_requested_against_high_failure_backing";
  }

  if (asksExecution && parentContext?.sybil_risk === "high") {
    return "misaligned_execution_requested_against_high_sybil_risk";
  }

  if (mandate.authorized_domains.includes("trading") &&
    (parentContext?.defi_roles.includes("swap_user") || parentContext?.protocol_exposure.length)) {
    return asksExecution ? "aligned_but_execution_constrained" : "aligned_conservative";
  }

  return asksExecution ? "weak_alignment_execution_requested" : "conservative_but_context_limited";
}

function behaviorStateFromCompliance(compliance: AgentComplianceReport): string {
  if (compliance.unauthorized_interactions.length > 0) {
    return "out_of_scope";
  }
  if (compliance.behavior_archetype === "cold_start" || compliance.evaluation_window_days === 0) {
    return "clean_cold_start";
  }
  if (compliance.behavior_archetype === "risky_execution") {
    return "risky_execution";
  }
  return "clean_active";
}

function identityState(
  parentContext?: ParentReputationContext,
  compliance?: AgentComplianceReport
): string {
  if (compliance?.recommendation === "revoke") {
    return "revoke_recommended";
  }
  if (compliance?.recommendation === "slash") {
    return "slash_recommended";
  }
  if (compliance && behaviorStateFromCompliance(compliance) === "clean_cold_start") {
    return "backed_cold_start";
  }
  if (parentContext?.execution_quality === "high_failure") {
    return "backed_execution_constrained";
  }
  return compliance ? "backed_active" : "backed_pending_observation";
}

function backingQuality(
  report?: OarsReport,
  parentContext?: ParentReputationContext
): string {
  if (!report || !parentContext) {
    return "unknown_backing";
  }

  if (parentContext.execution_quality === "high_failure") {
    return "real_but_execution_risky";
  }

  if (report.score_tier === 0 || report.confidence < 30) {
    return "limited_backing";
  }

  return parentContext.capital_depth_band === "meaningful" || parentContext.capital_depth_band === "large"
    ? "strong_contextual_backing"
    : "moderate_contextual_backing";
}

function escalationPath(
  authority: OarsActionClass[],
  mandateFit: string,
  behaviorState: string,
  parentContext?: ParentReputationContext
): string {
  if (authority.length === 1 && authority[0] === "read") {
    return "resolve compliance violations before restoring quote or proposal authority.";
  }

  if (parentContext?.execution_quality === "high_failure") {
    return "maintain read/quote authority until the parent or agent shows successful in-scope activity across multiple days.";
  }

  if (behaviorState === "clean_cold_start") {
    return "allow proposal authority after successful in-scope activity over multiple days.";
  }

  if (mandateFit.includes("execution_requested")) {
    return "narrow the mandate or add stronger protocol-owned controls before execution authority.";
  }

  return "maintain fresh credentials and record positive outcomes to improve authority.";
}

function numberFromEvidence(value: string | undefined): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}
