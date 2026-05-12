import { web3 } from "@coral-xyz/anchor";

import type { IssueCredentialInput } from "./client";
import {
  OARS_METHODOLOGY_VERSION,
  OARS_STANDARD,
  OARS_CAPABILITY_DOMAINS,
  SCORE_MAX,
  SCORE_MIN,
} from "./constants";
import {
  bytes32,
  bytesToHex,
  deriveAuthorityHash,
  deriveCredentialId,
  deriveScopeNullifier,
} from "./crypto";
import {
  assertValidOarsReport,
  buildSasAttestation,
  deriveReportHash,
  deriveRiskEnvelope,
  deriveScoreCommitment,
  deriveTier,
} from "./oars";
import {
  Bytes32Input,
  OarsAccountabilityState,
  OarsAccountabilityStateName,
  OarsActionClass,
  OarsCapabilityAssessment,
  OarsCapabilityDomain,
  OarsCapabilityProfile,
  OarsCapabilityProfileInput,
  OarsDataSource,
  OarsFeatureKey,
  OarsFeatures,
  OarsBehaviorProfile,
  OarsHistorySummary,
  OarsMandateContextMode,
  OarsPenaltyItem,
  OarsReport,
  OarsScoringDepth,
  ProtocolRiskPolicy,
  PublicKeyInput,
  SasAttestation,
} from "./types";

const FEATURE_WEIGHTS: Record<OarsFeatureKey, number> = {
  capital_depth: 0.22,
  wallet_maturity: 0.18,
  activity_consistency: 0.16,
  protocol_quality: 0.14,
  mandate_context: 0.10,
  ori_accountability: 0.20,
};

const FEATURE_KEYS = Object.keys(FEATURE_WEIGHTS) as OarsFeatureKey[];
const DEFAULT_CREDENTIAL_AGE_SECONDS = 7 * 24 * 60 * 60;

export interface OarsScoringFeaturesInput {
  capital_depth: number;
  wallet_maturity: number;
  activity_consistency: number;
  protocol_quality: number;
  mandate_context?: number;
  ori_accountability?: number;
}

export interface OarsScoringInput {
  agentWallet: PublicKeyInput;
  credentialNonce: Bytes32Input;
  scopeHash: Bytes32Input;
  mandateHash: Bytes32Input;
  algorithmHash: Bytes32Input;
  features: OarsScoringFeaturesInput;
  mandateContextMode: OarsMandateContextMode;
  dataSources: Array<string | OarsDataSource>;
  salt: Bytes32Input;
  issuedAt: number;
  expiresAt?: number;
  riskPenalties?: OarsPenaltyItem[];
  oriHistory?: Partial<OarsHistorySummary>;
  accountabilityState?: OarsAccountabilityStateName;
  previousAccountabilityState?: OarsAccountabilityStateName;
  confidence?: number;
  riskBand?: number;
  capabilityProfile?: OarsCapabilityProfileInput;
  methodologyVersion?: string;
  protocolPolicy?: ProtocolRiskPolicy;
  maxCredentialAgeSeconds?: number;
  behaviorProfile?: OarsBehaviorProfile;
  scoringDepth?: OarsScoringDepth;
}

export interface OarsScoringOutput {
  report: OarsReport;
  reportHash: string;
  scoreCommitment: Uint8Array;
  sasAttestation: SasAttestation;
}

export interface OarsCredentialBuildInput extends OarsScoringInput {
  parentWallet: PublicKeyInput;
  scopeNullifierSecret: Bytes32Input;
  engineId: Bytes32Input;
  issuer: PublicKeyInput;
  payer?: PublicKeyInput;
}

export interface OarsCredentialBuildOutput extends OarsScoringOutput {
  credentialId: Uint8Array;
  authorityHash: Uint8Array;
  scopeNullifier: Uint8Array;
  issueCredentialInput: IssueCredentialInput;
}

export function buildOarsReport(input: OarsScoringInput): OarsScoringOutput {
  const credentialId = deriveCredentialId(
    input.agentWallet,
    input.credentialNonce,
    input.issuedAt
  );
  const salt = bytes32(input.salt, "salt");
  const features = normalizeFeatures(input.features, input.mandateContextMode, input.oriHistory);
  const riskPenalties = normalizeRiskPenalties(input.riskPenalties ?? []);
  const score = calculateOarsScore(features, riskPenalties.items);
  const scoreTier = deriveTier(score);
  const oriHistory = normalizeOriHistory(input.oriHistory);
  const accountabilityState = buildAccountabilityState(input, oriHistory);
  const confidence = input.confidence ?? deriveConfidence(input, features, oriHistory, riskPenalties.total);
  const riskBand = input.riskBand ?? deriveRiskBand(input, confidence, oriHistory, accountabilityState.current_state);
  const riskEnvelope = deriveRiskEnvelope(scoreTier, riskBand, confidence, {
    accountabilityState: accountabilityState.current_state,
    mandateContextMode: input.mandateContextMode,
    maxCredentialAgeSeconds: input.maxCredentialAgeSeconds ?? DEFAULT_CREDENTIAL_AGE_SECONDS,
    protocolPolicy: input.protocolPolicy,
  });
  const capabilityProfile = deriveCapabilityProfile(
    features,
    confidence,
    riskBand,
    riskPenalties.items,
    input.capabilityProfile
  );
  const contextHash = bytesToHex(bytes32(input.scopeHash, "scopeHash"));
  const reportBody: OarsReport = {
    standard: OARS_STANDARD,
    methodology_version: input.methodologyVersion ?? OARS_METHODOLOGY_VERSION,
    credential_model: "global_agent_backing",
    credential_id: bytesToHex(credentialId),
    agent_wallet: publicKey(input.agentWallet, "agentWallet").toBase58(),
    context_hash: contextHash,
    scope_hash: contextHash,
    mandate_hash: bytesToHex(bytes32(input.mandateHash, "mandateHash")),
    score,
    score_tier: scoreTier,
    risk_band: riskBand,
    confidence,
    features,
    capability_profile: capabilityProfile,
    tier_assignment: buildTierAssignment(scoreTier, confidence, features, riskPenalties.items, oriHistory, input),
    risk_band_assignment: buildRiskBandAssignment(riskBand, input, oriHistory, accountabilityState.current_state),
    accountability_state: accountabilityState,
    ori_history: oriHistory,
    risk_penalties: riskPenalties,
    risk_envelope: riskEnvelope,
    data_sources: input.dataSources,
    algorithm_hash: bytesToHex(bytes32(input.algorithmHash, "algorithmHash")),
    issued_at: input.issuedAt,
    expires_at: input.expiresAt ?? input.issuedAt + DEFAULT_CREDENTIAL_AGE_SECONDS,
  };
  if (input.behaviorProfile) {
    reportBody.behavior_profile = input.behaviorProfile;
  }
  if (input.scoringDepth) {
    reportBody.scoring_depth = input.scoringDepth;
  }
  const reportHash = deriveReportHash(reportBody);
  const report = { ...reportBody, report_hash: reportHash };

  assertValidOarsReport(report);

  return {
    report,
    reportHash,
    scoreCommitment: deriveScoreCommitment(report, salt),
    sasAttestation: buildSasAttestation(report),
  };
}

export function buildOarsCredential(input: OarsCredentialBuildInput): OarsCredentialBuildOutput {
  const output = buildOarsReport(input);
  const credentialId = bytes32(output.report.credential_id, "credentialId");
  const authorityHash = deriveAuthorityHash(input.parentWallet);
  const scopeNullifier = deriveScopeNullifier(
    input.parentWallet,
    input.scopeHash,
    input.scopeNullifierSecret
  );

  return {
    ...output,
    credentialId,
    authorityHash,
    scopeNullifier,
    issueCredentialInput: {
      engineId: input.engineId,
      issuer: input.issuer,
      payer: input.payer,
      credentialId,
      agentWallet: input.agentWallet,
      authorityHash,
      scopeNullifier,
      scoreTier: output.report.score_tier,
      riskBand: output.report.risk_band,
      mandateHash: input.mandateHash,
      scopeHash: input.scopeHash,
      scoreCommitment: output.scoreCommitment,
      expiresAt: output.report.expires_at,
    },
  };
}

export function calculateOarsScore(features: OarsFeatures, penalties: OarsPenaltyItem[] = []): number {
  validateFeatures(features);

  const baseScore = FEATURE_KEYS.reduce(
    (sum, key) => sum + features[key] * FEATURE_WEIGHTS[key],
    0
  );
  const totalPenalty = penalties.reduce((sum, penalty) => {
    assertIntegerRange(penalty.value, 0, SCORE_MAX, `risk penalty ${penalty.code}`);
    return sum + penalty.value;
  }, 0);

  return clampScore(Math.round(baseScore - totalPenalty));
}

export function deriveMandateContextScore(mode: OarsMandateContextMode): number {
  switch (mode) {
    case "public_declared":
      return 90;
    case "private_disclosed":
      return 70;
    case "commitment_only":
      return 50;
    case "missing_or_unstable":
      return 20;
  }
}

export function deriveCapabilityProfile(
  features: OarsFeatures,
  confidence: number,
  globalRiskBand: number,
  penalties: OarsPenaltyItem[] = [],
  overrides: OarsCapabilityProfileInput = {}
): OarsCapabilityProfile {
  validateFeatures(features);
  assertIntegerRange(confidence, SCORE_MIN, SCORE_MAX, "confidence");
  assertIntegerRange(globalRiskBand, 0, 3, "globalRiskBand");

  return Object.fromEntries(
    OARS_CAPABILITY_DOMAINS.map((domain) => {
      const derived = deriveCapabilityAssessment(domain, features, confidence, globalRiskBand, penalties);
      const override = overrides[domain] ?? {};
      const assessment = {
        ...derived,
        ...override,
        evidence: override.evidence ?? derived.evidence,
        limitations: override.limitations ?? derived.limitations,
        recommended_action_classes: override.recommended_action_classes ?? derived.recommended_action_classes,
      };
      validateCapabilityAssessment(domain, assessment);
      return [domain, assessment];
    })
  ) as OarsCapabilityProfile;
}

function normalizeFeatures(
  input: OarsScoringFeaturesInput,
  mandateContextMode: OarsMandateContextMode,
  oriHistory?: Partial<OarsHistorySummary>
): OarsFeatures {
  const features = {
    capital_depth: input.capital_depth,
    wallet_maturity: input.wallet_maturity,
    activity_consistency: input.activity_consistency,
    protocol_quality: input.protocol_quality,
    mandate_context: input.mandate_context ?? deriveMandateContextScore(mandateContextMode),
    ori_accountability: input.ori_accountability ?? (normalizeOriHistory(oriHistory).cold_start ? 50 : 60),
  };

  validateFeatures(features);
  return features;
}

function deriveCapabilityAssessment(
  domain: OarsCapabilityDomain,
  features: OarsFeatures,
  confidence: number,
  globalRiskBand: number,
  penalties: OarsPenaltyItem[]
): OarsCapabilityAssessment {
  const score = capabilityScore(domain, features, penalties);
  const riskBand = capabilityRiskBand(score, confidence, globalRiskBand);

  return {
    score,
    confidence: capabilityConfidence(domain, confidence, features),
    risk_band: riskBand,
    evidence: capabilityEvidence(domain, features),
    limitations: capabilityLimitations(domain, features, penalties),
    recommended_action_classes: recommendedActionClasses(domain, score, riskBand),
  };
}

function capabilityScore(
  domain: OarsCapabilityDomain,
  features: OarsFeatures,
  penalties: OarsPenaltyItem[]
): number {
  const base = (() => {
    switch (domain) {
      case "trading":
        return weightedAverage([
          [features.activity_consistency, 0.30],
          [features.protocol_quality, 0.30],
          [features.capital_depth, 0.20],
          [features.wallet_maturity, 0.10],
          [features.ori_accountability, 0.10],
        ]);
      case "lending":
        return weightedAverage([
          [features.capital_depth, 0.30],
          [features.wallet_maturity, 0.25],
          [features.protocol_quality, 0.20],
          [features.ori_accountability, 0.20],
          [features.activity_consistency, 0.05],
        ]);
      case "governance":
        return weightedAverage([
          [features.wallet_maturity, 0.30],
          [features.activity_consistency, 0.25],
          [features.protocol_quality, 0.25],
          [features.ori_accountability, 0.20],
        ]);
      case "payments":
        return weightedAverage([
          [features.activity_consistency, 0.35],
          [features.capital_depth, 0.25],
          [features.wallet_maturity, 0.20],
          [features.ori_accountability, 0.20],
        ]);
      case "treasury":
        return weightedAverage([
          [features.capital_depth, 0.30],
          [features.wallet_maturity, 0.25],
          [features.protocol_quality, 0.25],
          [features.ori_accountability, 0.20],
        ]);
      case "nft":
        return weightedAverage([
          [features.activity_consistency, 0.30],
          [features.wallet_maturity, 0.25],
          [features.protocol_quality, 0.20],
          [features.ori_accountability, 0.15],
          [features.capital_depth, 0.10],
        ]);
      case "read_only":
        return weightedAverage([
          [features.wallet_maturity, 0.25],
          [features.activity_consistency, 0.25],
          [features.ori_accountability, 0.25],
          [features.protocol_quality, 0.25],
        ]);
      case "execution":
        return weightedAverage([
          [features.ori_accountability, 0.30],
          [features.protocol_quality, 0.25],
          [features.activity_consistency, 0.20],
          [features.capital_depth, 0.15],
          [features.wallet_maturity, 0.10],
        ]);
    }
  })();
  const penalty = capabilityPenalty(domain, penalties);

  return clampScore(Math.round(base - penalty));
}

function capabilityPenalty(domain: OarsCapabilityDomain, penalties: OarsPenaltyItem[]): number {
  const codes = new Set(penalties.map((penalty) => penalty.code));
  let total = 0;

  if (domain === "lending" && (codes.has("liquidation_events") || codes.has("bad_debt_or_insolvency_exposure"))) {
    total += 20;
  }

  if (domain === "trading" && codes.has("high_risk_protocol_concentration")) {
    total += 12;
  }

  if (domain === "governance" && codes.has("declared_mandate_mismatch")) {
    total += 15;
  }

  if (domain === "execution" && codes.has("slash_history")) {
    total += 15;
  }

  return total;
}

function capabilityConfidence(
  domain: OarsCapabilityDomain,
  confidence: number,
  features: OarsFeatures
): number {
  const domainEvidence = domain === "lending" || domain === "treasury"
    ? Math.round((features.capital_depth + features.wallet_maturity + features.protocol_quality) / 3)
    : domain === "trading" || domain === "nft"
      ? Math.round((features.activity_consistency + features.protocol_quality + features.wallet_maturity) / 3)
      : Math.round((features.activity_consistency + features.wallet_maturity + features.ori_accountability) / 3);

  return clampScore(Math.round((confidence + domainEvidence) / 2));
}

function capabilityRiskBand(score: number, confidence: number, globalRiskBand: number): number {
  let band = globalRiskBand;

  if (score < 50 || confidence < 50) {
    band = Math.max(band, 2);
  }

  if (score < 25 || confidence < 25) {
    band = Math.max(band, 3);
  }

  return band;
}

function capabilityEvidence(domain: OarsCapabilityDomain, features: OarsFeatures): string[] {
  const evidence: string[] = [];

  if (features.capital_depth >= 75) {
    evidence.push("durable_capital_depth");
  }

  if (features.wallet_maturity >= 75) {
    evidence.push("mature_wallet_history");
  }

  if (features.activity_consistency >= 75) {
    evidence.push("consistent_activity");
  }

  if (features.protocol_quality >= 75) {
    evidence.push("quality_protocol_interactions");
  }

  if (features.ori_accountability >= 70) {
    evidence.push("positive_ori_accountability");
  }

  if (domain === "read_only") {
    evidence.push("read_only_actions_are_low_authority");
  }

  return evidence.length > 0 ? evidence : ["limited_but_usable_wallet_evidence"];
}

function capabilityLimitations(
  domain: OarsCapabilityDomain,
  features: OarsFeatures,
  penalties: OarsPenaltyItem[]
): string[] {
  const limitations = Object.entries(features)
    .filter(([, value]) => value < 50)
    .map(([key]) => `${key}_weak`);

  limitations.push(...penalties.map((penalty) => penalty.code));

  if (domain === "execution" && features.ori_accountability < 70) {
    limitations.push("execution_requires_stronger_accountability");
  }

  return [...new Set(limitations)].sort();
}

function recommendedActionClasses(
  domain: OarsCapabilityDomain,
  score: number,
  riskBand: number
): OarsActionClass[] {
  if (domain === "read_only") {
    return ["read", "quote"];
  }

  if (score < 50 || riskBand >= 2) {
    return ["read", "quote", "propose"];
  }

  if (domain === "governance") {
    return ["read", "quote", "propose"];
  }

  if (score < 75 || riskBand === 1) {
    return ["read", "quote", "propose", "rebalance_small", "execute_small"];
  }

  return ["read", "quote", "propose", "rebalance_small", "execute_small", "execute_scoped"];
}

function validateCapabilityAssessment(
  domain: OarsCapabilityDomain,
  assessment: OarsCapabilityAssessment
) {
  assertIntegerRange(assessment.score, SCORE_MIN, SCORE_MAX, `capability_profile.${domain}.score`);
  assertIntegerRange(assessment.confidence, SCORE_MIN, SCORE_MAX, `capability_profile.${domain}.confidence`);
  assertIntegerRange(assessment.risk_band, 0, 3, `capability_profile.${domain}.risk_band`);

  if (!Array.isArray(assessment.evidence) || assessment.evidence.length === 0) {
    throw new Error(`capability_profile.${domain}.evidence must be a non-empty array`);
  }

  if (!Array.isArray(assessment.limitations)) {
    throw new Error(`capability_profile.${domain}.limitations must be an array`);
  }

  if (!Array.isArray(assessment.recommended_action_classes) || assessment.recommended_action_classes.length === 0) {
    throw new Error(`capability_profile.${domain}.recommended_action_classes must be a non-empty array`);
  }
}

function weightedAverage(entries: Array<[number, number]>): number {
  return entries.reduce((sum, [value, weight]) => sum + value * weight, 0);
}

function normalizeRiskPenalties(items: OarsPenaltyItem[]) {
  const normalized = items.map((item) => {
    if (typeof item.code !== "string" || item.code.length === 0) {
      throw new Error("risk penalty code must be a non-empty string");
    }

    assertIntegerRange(item.value, 0, SCORE_MAX, `risk penalty ${item.code}`);
    return { code: item.code, value: item.value };
  });
  const total = Math.min(
    SCORE_MAX,
    normalized.reduce((sum, item) => sum + item.value, 0)
  );

  return { total, items: normalized };
}

function normalizeOriHistory(history?: Partial<OarsHistorySummary>): OarsHistorySummary {
  const normalized = {
    cold_start: history?.cold_start ?? true,
    positive_count: history?.positive_count ?? 0,
    negative_count: history?.negative_count ?? 0,
    slash_count: history?.slash_count ?? 0,
    revocation_count: history?.revocation_count ?? 0,
  };

  for (const [key, value] of Object.entries(normalized)) {
    if (key === "cold_start") {
      continue;
    }
    assertIntegerRange(value as number, 0, Number.MAX_SAFE_INTEGER, `ori_history.${key}`);
  }

  return normalized;
}

function buildAccountabilityState(
  input: OarsScoringInput,
  history: OarsHistorySummary
): OarsAccountabilityState {
  const previousState = input.previousAccountabilityState ?? "clean";
  const currentState = input.accountabilityState ?? deriveAccountabilityState(history, previousState);
  const transitionReason = deriveAccountabilityReasons(history, currentState, input.mandateContextMode);

  return {
    previous_state: previousState,
    current_state: currentState,
    transition_reason: transitionReason,
    transition_period_seconds: 30 * 24 * 60 * 60,
  };
}

function deriveAccountabilityState(
  history: OarsHistorySummary,
  previousState: OarsAccountabilityStateName
): OarsAccountabilityStateName {
  if (history.slash_count >= 3 || previousState === "frozen") {
    return "constrained";
  }

  if (history.slash_count > 0 || history.negative_count >= 2 || history.revocation_count >= 3) {
    return "watch";
  }

  if (previousState === "constrained" && history.positive_count >= 3) {
    return "recovery";
  }

  return "clean";
}

function deriveAccountabilityReasons(
  history: OarsHistorySummary,
  state: OarsAccountabilityStateName,
  mandateContextMode: OarsMandateContextMode
): string[] {
  const reasons: string[] = [];

  if (history.cold_start) {
    reasons.push("ori_history_cold_start");
  }

  if (history.slash_count > 0) {
    reasons.push("slash_history");
  }

  if (history.negative_count > 0) {
    reasons.push("negative_outcomes");
  }

  if (mandateContextMode !== "public_declared") {
    reasons.push("private_or_limited_mandate_context");
  }

  if (reasons.length === 0) {
    reasons.push(state === "clean" ? "clean_history" : `accountability_${state}`);
  }

  return reasons;
}

function deriveConfidence(
  input: OarsScoringInput,
  features: OarsFeatures,
  history: OarsHistorySummary,
  penaltyTotal: number
): number {
  const evidenceAverage = Math.round(
    (
      features.capital_depth +
      features.wallet_maturity +
      features.activity_consistency +
      features.protocol_quality +
      features.mandate_context
    ) / 5
  );
  let confidence = evidenceAverage;
  const dataSourceCount = usableDataSourceCount(input.dataSources);

  if (history.cold_start) {
    confidence -= dataSourceCount >= 2 ? 8 : 15;
  }

  if (dataSourceCount === 0) {
    confidence -= 25;
  }

  switch (input.mandateContextMode) {
    case "public_declared":
      break;
    case "private_disclosed":
      confidence -= 5;
      break;
    case "commitment_only":
      confidence -= 15;
      break;
    case "missing_or_unstable":
      confidence -= 30;
      break;
  }

  confidence -= Math.floor(penaltyTotal / 2);
  if (dataSourceCount >= 2) {
    confidence = Math.max(confidence, 20);
  }
  return clampScore(confidence);
}

function deriveRiskBand(
  input: OarsScoringInput,
  confidence: number,
  history: OarsHistorySummary,
  accountabilityState: OarsAccountabilityStateName
): number {
  let band = 0;

  if (history.cold_start || input.mandateContextMode !== "public_declared" || confidence < 75) {
    band = Math.max(band, 1);
  }

  if (
    confidence < 50 ||
    input.mandateContextMode === "missing_or_unstable" ||
    history.slash_count >= 2 ||
    accountabilityState === "constrained"
  ) {
    band = Math.max(band, 2);
  }

  if (confidence < 25 || accountabilityState === "frozen") {
    band = Math.max(band, 3);
  }

  return band;
}

function buildTierAssignment(
  scoreTier: number,
  confidence: number,
  features: OarsFeatures,
  penalties: OarsPenaltyItem[],
  history: OarsHistorySummary,
  input: OarsScoringInput
) {
  const primaryDrivers = Object.entries(features)
    .filter(([, value]) => value >= 75)
    .map(([key]) => key)
    .sort();
  const limitingFactors = Object.entries(features)
    .filter(([, value]) => value < 50)
    .map(([key]) => key)
    .concat(penalties.map((penalty) => penalty.code))
    .sort();
  const dataGaps: string[] = [];

  if (history.cold_start) {
    dataGaps.push("ori_history_cold_start");
  }

  if (input.mandateContextMode !== "public_declared") {
    dataGaps.push("mandate_context_not_public");
  }

  if (usableDataSourceCount(input.dataSources) === 0) {
    dataGaps.push("missing_data_sources");
  }

  return {
    assigned_tier: scoreTier,
    score_range: scoreRange(scoreTier),
    primary_drivers: primaryDrivers.length > 0 ? primaryDrivers : ["balanced_evidence"],
    limiting_factors: limitingFactors,
    data_gaps: dataGaps,
    next_tier_path: buildNextTierPath(scoreTier, features, input),
    confidence_note: `Confidence ${confidence} from normalized evidence, mandate context, Ori history, and penalties.`,
  };
}

function usableDataSourceCount(dataSources: Array<string | OarsDataSource>): number {
  return dataSources.filter((source) => {
    if (typeof source === "string") {
      return source.length > 0;
    }

    return source.version !== "missing" && source.query_window !== "none";
  }).length;
}

function buildNextTierPath(
  scoreTier: number,
  features: OarsFeatures,
  input: OarsScoringInput
): string {
  if (scoreTier >= 3) {
    return "Already at the highest OARS tier; maintain clean accountability and fresh credentials.";
  }

  const nextThreshold = scoreTier === 0 ? 25 : scoreTier === 1 ? 50 : 75;
  const weakest = (Object.entries(features) as Array<[OarsFeatureKey, number]>)
    .filter(([key]) => key !== "mandate_context" || input.mandateContextMode !== "public_declared")
    .sort((left, right) => left[1] - right[1] || left[0].localeCompare(right[0]))[0];

  if (!weakest) {
    return `Reaching tier ${scoreTier + 1} requires score ${nextThreshold}+ with fresh, consistent evidence.`;
  }

  const [feature, value] = weakest;
  const guidance: Record<OarsFeatureKey, string> = {
    capital_depth: "increase durable wallet capital or stable asset depth",
    wallet_maturity: "build a longer wallet history with activity spread across time",
    activity_consistency: "show more consistent successful activity across multiple days",
    protocol_quality: "increase successful interactions with reputable protocols and reduce failed transactions",
    mandate_context: "publish a typed mandate so the credential has clear authorized domains and actions",
    ori_accountability: "record positive protocol outcomes and avoid slashes or revocations",
  };

  return `${feature} is ${value}; reaching tier ${scoreTier + 1} requires score ${nextThreshold}+ and would benefit most from: ${guidance[feature]}.`;
}

function buildRiskBandAssignment(
  riskBand: number,
  input: OarsScoringInput,
  history: OarsHistorySummary,
  accountabilityState: OarsAccountabilityStateName
) {
  const drivers: string[] = [];
  const mitigations: string[] = [];

  if (history.cold_start) {
    drivers.push("new_ori_history");
  }

  if (input.mandateContextMode !== "public_declared") {
    drivers.push("private_mandate_context");
  }

  if (history.slash_count > 0) {
    drivers.push("slash_history");
  }

  if (accountabilityState === "clean") {
    mitigations.push("clean_accountability_state");
  }

  if (input.expiresAt !== undefined) {
    mitigations.push("bounded_credential_expiry");
  }

  return {
    assigned_band: riskBand,
    primary_risk_drivers: drivers.length > 0 ? drivers : ["low_observed_operational_risk"],
    mitigating_factors: mitigations.length > 0 ? mitigations : ["risk_envelope_limits"],
    policy_effect: "Execution should stay within the derived advisory risk envelope.",
  };
}

function publicKey(input: PublicKeyInput, fieldName: string): web3.PublicKey {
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

function validateFeatures(features: OarsFeatures) {
  for (const key of FEATURE_KEYS) {
    assertIntegerRange(features[key], SCORE_MIN, SCORE_MAX, `features.${key}`);
  }
}

function scoreRange(tier: number): string {
  switch (tier) {
    case 0:
      return "0-24";
    case 1:
      return "25-49";
    case 2:
      return "50-74";
    case 3:
      return "75-100";
    default:
      throw new Error("score tier is invalid");
  }
}

function assertIntegerRange(value: number, min: number, max: number, fieldName: string) {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${fieldName} must be an integer from ${min} to ${max}`);
  }
}

function clampScore(value: number): number {
  return Math.max(SCORE_MIN, Math.min(SCORE_MAX, value));
}
