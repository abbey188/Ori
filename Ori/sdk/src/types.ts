import { web3 } from "@coral-xyz/anchor";

export type Bytes32 = Uint8Array;
export type Bytes32Input = Uint8Array | Buffer | number[] | string;
export type PublicKeyInput = web3.PublicKey | string | { toBytes(): Uint8Array };

export type OarsFeatureKey =
  | "capital_depth"
  | "wallet_maturity"
  | "activity_consistency"
  | "protocol_quality"
  | "mandate_context"
  | "ori_accountability";

export type OarsFeatures = Record<OarsFeatureKey, number>;

export type OarsCredentialModel = "global_agent_backing";

export interface OarsPenaltyItem {
  code: string;
  value: number;
}

export interface OarsRiskPenalties {
  total: number;
  items: OarsPenaltyItem[];
}

export type OarsAccountabilityStateName =
  | "clean"
  | "watch"
  | "constrained"
  | "frozen"
  | "recovery";

export interface OarsTierAssignment {
  assigned_tier: number;
  score_range: string;
  primary_drivers: string[];
  limiting_factors: string[];
  data_gaps: string[];
  next_tier_path: string;
  confidence_note: string;
}

export interface OarsRiskBandAssignment {
  assigned_band: number;
  primary_risk_drivers: string[];
  mitigating_factors: string[];
  policy_effect: string;
}

export interface OarsAccountabilityState {
  previous_state: OarsAccountabilityStateName;
  current_state: OarsAccountabilityStateName;
  transition_reason: string[];
  transition_period_seconds: number;
}

export interface OarsHistorySummary {
  cold_start: boolean;
  positive_count: number;
  negative_count: number;
  slash_count: number;
  revocation_count: number;
}

export type OarsActionClass =
  | "read"
  | "quote"
  | "propose"
  | "rebalance_small"
  | "execute_small"
  | "execute_scoped"
  | "execute_full";

export type OarsCapabilityDomain =
  | "trading"
  | "lending"
  | "governance"
  | "payments"
  | "treasury"
  | "nft"
  | "read_only"
  | "execution";

export interface OarsCapabilityAssessment {
  score: number;
  confidence: number;
  risk_band: number;
  evidence: string[];
  limitations: string[];
  recommended_action_classes: OarsActionClass[];
}

export type OarsCapabilityProfile = Record<OarsCapabilityDomain, OarsCapabilityAssessment>;

export type OarsCapabilityProfileInput = Partial<
  Record<OarsCapabilityDomain, Partial<OarsCapabilityAssessment>>
>;

export interface OarsCapabilityPolicy {
  domain: OarsCapabilityDomain;
  minScore?: number;
  minConfidence?: number;
  maxRiskBand?: number;
  requestedActionClass?: OarsActionClass;
  requestedValueUsd?: number;
}

export interface OarsCapabilityDecision {
  allowed: boolean;
  domain: OarsCapabilityDomain;
  reasons: string[];
  warnings: string[];
  assessment: OarsCapabilityAssessment;
  allowed_action_classes: OarsActionClass[];
  value_policy_note: string;
}

export interface OarsRiskEnvelope {
  allowed_action_classes: OarsActionClass[];
  requires_protocol_simulation: boolean;
  max_credential_age_seconds: number;
  max_daily_actions?: number;
  blocked_action_classes?: OarsActionClass[];
  requires_fresh_verification?: boolean;
  monitoring_level?: "minimal" | "standard" | "strict";
}

export type OarsBehaviorArchetype =
  | "cold_start"
  | "steady_human_wallet"
  | "protocol_power_user"
  | "bot_or_searcher"
  | "airdrop_or_farm"
  | "risky_execution"
  | "insufficient_evidence";

export interface OarsBehaviorRecentWindow {
  transactions: number;
  timestamped_transactions: number;
  active_days: number;
  query_window: string;
  failed_transactions: number;
  failed_ratio_bps: number;
  protocol_interactions: number;
}

export type OarsActivityTimeBucketKey = "0_30d" | "31_180d" | "181_365d" | "365d_plus";

export interface OarsActivityTimeBucket {
  transactions: number;
  timestamped_transactions: number;
  active_days: number;
  failed_transactions: number;
  failed_ratio_bps: number;
  protocol_interactions: number;
}

export type OarsActivityTimeSeries = Record<OarsActivityTimeBucketKey, OarsActivityTimeBucket>;

export interface OarsBehaviorProfile {
  archetype: OarsBehaviorArchetype;
  recent_window: OarsBehaviorRecentWindow;
  time_series?: OarsActivityTimeSeries;
  interpretation: string[];
  recommended_controls: OarsActionClass[];
}

export interface AgentMandate {
  version: "v1";
  agent_wallet: string;
  purpose: string;
  authorized_domains: OarsCapabilityDomain[];
  authorized_action_classes: OarsActionClass[];
  valid_from: number;
  valid_until: number;
}

export type OarsCapitalDepthBand = "none" | "thin" | "moderate" | "meaningful" | "large";

export type OarsExecutionQuality = "clean" | "mixed" | "high_failure" | "unknown";

export type OarsSybilRisk = "low" | "medium" | "high" | "unknown";

export interface ParentReputationContext {
  privacy_level: "derived_only";
  capital_depth_band: OarsCapitalDepthBand;
  active_day_count: number;
  recent_transaction_count: number;
  recent_query_window: string;
  protocol_surface_count: number;
  protocol_exposure: string[];
  defi_roles: string[];
  behavior_archetype: OarsBehaviorArchetype;
  execution_quality: OarsExecutionQuality;
  sybil_risk: OarsSybilRisk;
  sybil_flags: string[];
  evidence_limitations: string[];
}

export interface AgentReputationIdentity {
  identity_state: string;
  backing_quality: string;
  mandate_fit: string;
  behavior_state: string;
  sybil_risk: OarsSybilRisk;
  recommended_authority: OarsActionClass[];
  requires_simulation: boolean;
  escalation_path: string;
  privacy_boundary: "parent_derived_no_parent_identifier";
}

export interface OarsDataSource {
  name: string;
  version?: string;
  cluster?: string;
  query_window?: string;
}

export interface OarsScoringDepth {
  time_series_activity: "live" | "partial" | "missing";
  staking_snapshot: "live" | "missing" | "unavailable";
  staking_history: "planned";
  governance_history: "planned";
  defi_position_history: "planned";
  notes: string[];
}

export interface OarsReport {
  standard: "ori-oars-v0";
  methodology_version: string;
  credential_model: OarsCredentialModel;
  credential_id: string;
  agent_wallet: string;
  context_hash: string;
  scope_hash: string;
  mandate_hash: string;
  score: number;
  score_tier: number;
  risk_band: number;
  confidence: number;
  features: OarsFeatures;
  capability_profile: OarsCapabilityProfile;
  tier_assignment: OarsTierAssignment;
  risk_band_assignment: OarsRiskBandAssignment;
  accountability_state: OarsAccountabilityState;
  ori_history: OarsHistorySummary;
  risk_penalties: OarsRiskPenalties;
  risk_envelope: OarsRiskEnvelope;
  behavior_profile?: OarsBehaviorProfile;
  scoring_depth?: OarsScoringDepth;
  data_sources: Array<string | OarsDataSource>;
  algorithm_hash: string;
  report_hash?: string;
  issued_at: number;
  expires_at: number;
}

export interface OarsReportSignature {
  report_hash: string;
  scoring_engine: string;
  signature: string;
}

export interface SasAttestation {
  score_tier: number;
  risk_band: number;
  context_hash: string;
  scope_hash: string;
  credential_id: string;
}

export interface CredentialPresentationPayload {
  standard: "ori-credential-presentation-v1";
  credential_id: string;
  agent_wallet: string;
  score_tier: number;
  risk_band: number;
  context_hash: string;
  scope_hash: string;
  issued_at: number;
  expires_at: number;
  verify_at: string;
  program_id: string;
}

export interface CredentialPresentation extends CredentialPresentationPayload {
  agent_signature: string;
}

export type OarsMandateContextMode =
  | "public_declared"
  | "private_disclosed"
  | "commitment_only"
  | "missing_or_unstable";

export interface ProtocolRiskPolicy {
  maxDailyActions?: number;
  allowedActionClasses?: OarsActionClass[];
  blockedActionClasses?: OarsActionClass[];
  requiresProtocolSimulation?: boolean;
  maxCredentialAgeSeconds?: number;
}

export interface RiskEnvelopeInput {
  maxCredentialAgeSeconds?: number;
  accountabilityState?: OarsAccountabilityStateName;
  mandateContextMode?: OarsMandateContextMode;
  protocolPolicy?: ProtocolRiskPolicy;
}
