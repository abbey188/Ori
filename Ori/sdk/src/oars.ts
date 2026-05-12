import { web3 } from "@coral-xyz/anchor";
import { verify as verifyEd25519 } from "crypto";

import {
  CONFIDENCE_MAX,
  CONFIDENCE_MIN,
  OARS_ACCOUNTABILITY_STATES,
  OARS_ACTION_CLASSES,
  OARS_CAPABILITY_DOMAINS,
  OARS_FEATURE_KEYS,
  OARS_METHODOLOGY_VERSION,
  OARS_STANDARD,
  ORI_PROGRAM_ID,
  RISK_BAND_MAX,
  RISK_BAND_MIN,
  SCORE_MAX,
  SCORE_MIN,
  SCORE_TIER_MAX,
  SCORE_TIER_MIN,
} from "./constants";
import { bytesToHex, isHex32, publicKeyBytes, sha256Bytes } from "./crypto";
import {
  OarsAccountabilityStateName,
  OarsActionClass,
  OarsCapabilityDecision,
  OarsCapabilityPolicy,
  OarsCapabilityDomain,
  CredentialPresentation,
  CredentialPresentationPayload,
  OarsReport,
  OarsRiskEnvelope,
  ProtocolRiskPolicy,
  PublicKeyInput,
  RiskEnvelopeInput,
  SasAttestation,
} from "./types";
import { deriveCredentialPda } from "./pdas";

export function canonicalizeOarsReport(report: unknown): string {
  return stableStringify(report);
}

export function deriveScoreCommitment(report: unknown, salt: Uint8Array): Uint8Array {
  if (salt.length !== 32) {
    throw new Error("salt must be exactly 32 bytes");
  }

  return sha256Bytes(Buffer.from(canonicalizeOarsReport(report), "utf8"), salt);
}

export function verifyScoreCommitment(
  report: unknown,
  salt: Uint8Array,
  expectedCommitment: Uint8Array
): boolean {
  if (expectedCommitment.length !== 32) {
    return false;
  }

  const actual = deriveScoreCommitment(report, salt);
  return Buffer.from(actual).equals(Buffer.from(expectedCommitment));
}

export function deriveReportHash(report: unknown): string {
  return bytesToHex(sha256Bytes(Buffer.from(canonicalizeOarsReport(report), "utf8")));
}

export function deriveTier(score: number): number {
  assertIntegerRange(score, SCORE_MIN, SCORE_MAX, "score");

  if (score <= 24) {
    return 0;
  }

  if (score <= 49) {
    return 1;
  }

  if (score <= 74) {
    return 2;
  }

  return 3;
}

export function deriveRiskEnvelope(
  scoreTier: number,
  riskBand: number,
  confidence: number,
  input: RiskEnvelopeInput = {}
): OarsRiskEnvelope {
  assertIntegerRange(scoreTier, SCORE_TIER_MIN, SCORE_TIER_MAX, "scoreTier");
  assertIntegerRange(riskBand, RISK_BAND_MIN, RISK_BAND_MAX, "riskBand");
  assertIntegerRange(confidence, CONFIDENCE_MIN, CONFIDENCE_MAX, "confidence");

  const maxCredentialAgeSeconds =
    input.protocolPolicy?.maxCredentialAgeSeconds ??
    input.maxCredentialAgeSeconds ??
    7 * 24 * 60 * 60;
  const accountabilityState = input.accountabilityState ?? "clean";

  if (!isAccountabilityState(accountabilityState)) {
    throw new Error("accountabilityState is invalid");
  }

  if (
    scoreTier === 0 ||
    riskBand === 3 ||
    confidence < 25 ||
    accountabilityState === "frozen"
  ) {
    return {
      allowed_action_classes: applyActionPolicy(["read", "quote"], input.protocolPolicy),
      requires_protocol_simulation: input.protocolPolicy?.requiresProtocolSimulation ?? true,
      max_credential_age_seconds: maxCredentialAgeSeconds,
      ...(input.protocolPolicy?.blockedActionClasses
        ? { blocked_action_classes: input.protocolPolicy.blockedActionClasses }
        : {}),
      monitoring_level: "strict",
    };
  }

  if (scoreTier === 1 || riskBand === 2 || confidence < 50) {
    const allowedActionClasses =
      scoreTier === 1 && riskBand === 2
        ? ["read", "quote"] as const
        : scoreTier === 1
          ? ["read", "quote", "propose"] as const
          : ["read", "quote", "propose", "rebalance_small"] as const;

    return {
      allowed_action_classes: applyActionPolicy([...allowedActionClasses], input.protocolPolicy),
      requires_protocol_simulation: input.protocolPolicy?.requiresProtocolSimulation ?? true,
      max_credential_age_seconds: maxCredentialAgeSeconds,
      ...(input.protocolPolicy?.maxDailyActions !== undefined
        ? { max_daily_actions: input.protocolPolicy.maxDailyActions }
        : {}),
      ...(input.protocolPolicy?.blockedActionClasses
        ? { blocked_action_classes: input.protocolPolicy.blockedActionClasses }
        : {}),
      monitoring_level: riskBand === 2 || confidence < 50 ? "strict" : "standard",
    };
  }

  return {
    allowed_action_classes: applyActionPolicy(
      scoreTier === 2
        ? ["read", "quote", "propose", "rebalance_small", "execute_small"]
        : ["read", "quote", "propose", "rebalance_small", "execute_small", "execute_scoped"],
      input.protocolPolicy
    ),
    requires_protocol_simulation: input.protocolPolicy?.requiresProtocolSimulation ?? true,
    max_credential_age_seconds: maxCredentialAgeSeconds,
    ...(input.protocolPolicy?.maxDailyActions !== undefined
      ? { max_daily_actions: input.protocolPolicy.maxDailyActions }
      : {}),
    ...(input.protocolPolicy?.blockedActionClasses
      ? { blocked_action_classes: input.protocolPolicy.blockedActionClasses }
      : {}),
    monitoring_level: riskBand === 0 && confidence >= 75 ? "standard" : "strict",
  };
}

export function evaluateCapabilityPolicy(
  report: OarsReport,
  policy: OarsCapabilityPolicy
): OarsCapabilityDecision {
  const reportErrors = validateOarsReport(report);
  if (reportErrors.length > 0) {
    throw new Error(`invalid OARS report: ${reportErrors.join("; ")}`);
  }

  validateCapabilityPolicy(policy);

  const assessment = report.capability_profile[policy.domain];
  const minScore = policy.minScore ?? 50;
  const minConfidence = policy.minConfidence ?? 50;
  const maxRiskBand = policy.maxRiskBand ?? 1;
  const envelopeActionSet = new Set(report.risk_envelope.allowed_action_classes);
  const allowedActionClasses = assessment.recommended_action_classes.filter((action) =>
    envelopeActionSet.has(action)
  );
  const reasons: string[] = [];
  const warnings = [...assessment.limitations];

  if (assessment.score < minScore) {
    reasons.push(`capability score ${assessment.score} is below required ${minScore}`);
  }

  if (assessment.confidence < minConfidence) {
    reasons.push(`capability confidence ${assessment.confidence} is below required ${minConfidence}`);
  }

  if (assessment.risk_band > maxRiskBand) {
    reasons.push(`capability risk band ${assessment.risk_band} exceeds allowed ${maxRiskBand}`);
  }

  if (
    policy.requestedActionClass !== undefined &&
    !allowedActionClasses.includes(policy.requestedActionClass)
  ) {
    reasons.push(`requested action ${policy.requestedActionClass} is not recommended for this capability`);
  }

  if (policy.requestedValueUsd !== undefined) {
    warnings.push("requested value must be evaluated by the integrating protocol");
  }

  return {
    allowed: reasons.length === 0,
    domain: policy.domain,
    reasons,
    warnings,
    assessment,
    allowed_action_classes: allowedActionClasses,
    value_policy_note: "Ori recommends action classes only; protocols set value limits from their own capital and risk policy.",
  };
}

export function validateOarsReport(report: unknown): string[] {
  const errors: string[] = [];

  if (!isRecord(report)) {
    return ["report must be an object"];
  }

  if (containsRawParentField(report)) {
    errors.push("report must not contain a raw parent wallet field");
  }

  if (report.standard !== OARS_STANDARD) {
    errors.push(`standard must be ${OARS_STANDARD}`);
  }

  if (report.methodology_version !== OARS_METHODOLOGY_VERSION) {
    errors.push(`methodology_version must be ${OARS_METHODOLOGY_VERSION}`);
  }

  if (report.credential_model !== "global_agent_backing") {
    errors.push("credential_model must be global_agent_backing");
  }

  for (const field of ["credential_id", "context_hash", "scope_hash", "mandate_hash", "algorithm_hash"] as const) {
    if (!isHex32(report[field])) {
      errors.push(`${field} must be a 32-byte hex string`);
    }
  }

  if (report.report_hash !== undefined && !isHex32(report.report_hash)) {
    errors.push("report_hash must be a 32-byte hex string when present");
  }

  try {
    new web3.PublicKey(String(report.agent_wallet));
  } catch {
    errors.push("agent_wallet must be a valid base58 public key");
  }

  pushIntegerRangeError(errors, report.score, SCORE_MIN, SCORE_MAX, "score");
  pushIntegerRangeError(errors, report.score_tier, SCORE_TIER_MIN, SCORE_TIER_MAX, "score_tier");
  pushIntegerRangeError(errors, report.risk_band, RISK_BAND_MIN, RISK_BAND_MAX, "risk_band");
  pushIntegerRangeError(errors, report.confidence, CONFIDENCE_MIN, CONFIDENCE_MAX, "confidence");

  const score = report.score;
  const scoreTier = report.score_tier;
  if (
    typeof score === "number" &&
    typeof scoreTier === "number" &&
    Number.isInteger(score) &&
    Number.isInteger(scoreTier) &&
    score >= SCORE_MIN &&
    score <= SCORE_MAX &&
    deriveTier(score) !== scoreTier
  ) {
    errors.push("score_tier must match score");
  }

  validateFeatures(errors, report.features);
  validateCapabilityProfile(errors, report.capability_profile);
  validateTierAssignment(errors, report.tier_assignment, scoreTier);
  validateRiskBandAssignment(errors, report.risk_band_assignment, report.risk_band);
  validateAccountabilityState(errors, report.accountability_state);
  validateOriHistory(errors, report.ori_history);
  validateRiskPenalties(errors, report.risk_penalties);
  validateRiskEnvelope(errors, report.risk_envelope);
  validateBehaviorProfile(errors, report.behavior_profile);
  validateScoringDepth(errors, report.scoring_depth);
  validateDataSources(errors, report.data_sources);

  pushTimestampError(errors, report.issued_at, "issued_at");
  pushTimestampError(errors, report.expires_at, "expires_at");

  const issuedAt = report.issued_at;
  const expiresAt = report.expires_at;
  if (
    typeof issuedAt === "number" &&
    typeof expiresAt === "number" &&
    Number.isSafeInteger(issuedAt) &&
    Number.isSafeInteger(expiresAt) &&
    expiresAt !== 0 &&
    expiresAt <= issuedAt
  ) {
    errors.push("expires_at must be greater than issued_at unless it is 0");
  }

  return errors;
}

export function assertValidOarsReport(report: unknown): asserts report is OarsReport {
  const errors = validateOarsReport(report);
  if (errors.length > 0) {
    throw new Error(`invalid OARS report: ${errors.join("; ")}`);
  }
}

export function buildSasAttestation(report: OarsReport): SasAttestation {
  return {
    score_tier: report.score_tier,
    risk_band: report.risk_band,
    context_hash: report.context_hash,
    scope_hash: report.scope_hash,
    credential_id: report.credential_id,
  };
}

export function buildCredentialPresentationPayload(
  report: OarsReport,
  programId = ORI_PROGRAM_ID
): CredentialPresentationPayload {
  const [credentialPda] = deriveCredentialPda(report.credential_id, programId);

  return {
    standard: "ori-credential-presentation-v1",
    credential_id: report.credential_id,
    agent_wallet: report.agent_wallet,
    score_tier: report.score_tier,
    risk_band: report.risk_band,
    context_hash: report.context_hash,
    scope_hash: report.scope_hash,
    issued_at: report.issued_at,
    expires_at: report.expires_at,
    verify_at: credentialPda.toBase58(),
    program_id: programId.toBase58(),
  };
}

export function buildCredentialPresentation(
  payload: CredentialPresentationPayload,
  agentSignature: Uint8Array | Buffer | string
): CredentialPresentation {
  return {
    ...payload,
    agent_signature: typeof agentSignature === "string"
      ? agentSignature
      : Buffer.from(agentSignature).toString("base64"),
  };
}

export function credentialPresentationMessage(payload: CredentialPresentationPayload): Uint8Array {
  return Buffer.from(canonicalizeOarsReport(payload), "utf8");
}

export function verifyCredentialPresentationSignature(presentation: CredentialPresentation): boolean {
  const { agent_signature: signature, ...payload } = presentation;

  try {
    return verifyEd25519Signature(
      credentialPresentationMessage(payload),
      payload.agent_wallet,
      Buffer.from(signature, "base64")
    );
  } catch {
    return false;
  }
}

export function validateCredentialPresentation(
  presentation: unknown,
  nowUnixSeconds = Math.floor(Date.now() / 1000)
): string[] {
  const errors: string[] = [];

  if (!isRecord(presentation)) {
    return ["credential presentation must be an object"];
  }

  if (presentation.standard !== "ori-credential-presentation-v1") {
    errors.push("credential presentation standard must be ori-credential-presentation-v1");
  }

  for (const field of ["credential_id", "context_hash", "scope_hash"] as const) {
    if (!isHex32(presentation[field])) {
      errors.push(`credential presentation ${field} must be a 32-byte hex string`);
    }
  }

  let programId: web3.PublicKey | undefined;
  try {
    new web3.PublicKey(String(presentation.agent_wallet));
  } catch {
    errors.push("credential presentation agent_wallet must be a valid public key");
  }

  try {
    programId = new web3.PublicKey(String(presentation.program_id));
  } catch {
    errors.push("credential presentation program_id must be a valid public key");
  }

  try {
    new web3.PublicKey(String(presentation.verify_at));
  } catch {
    errors.push("credential presentation verify_at must be a valid public key");
  }

  pushIntegerRangeError(errors, presentation.score_tier, SCORE_TIER_MIN, SCORE_TIER_MAX, "credential presentation score_tier");
  pushIntegerRangeError(errors, presentation.risk_band, RISK_BAND_MIN, RISK_BAND_MAX, "credential presentation risk_band");
  pushTimestampError(errors, presentation.issued_at, "credential presentation issued_at");
  pushTimestampError(errors, presentation.expires_at, "credential presentation expires_at");

  if (
    typeof presentation.issued_at === "number" &&
    typeof presentation.expires_at === "number" &&
    Number.isSafeInteger(presentation.issued_at) &&
    Number.isSafeInteger(presentation.expires_at) &&
    presentation.expires_at <= presentation.issued_at
  ) {
    errors.push("credential presentation expires_at must be greater than issued_at");
  }

  if (
    typeof presentation.expires_at === "number" &&
    Number.isSafeInteger(presentation.expires_at) &&
    presentation.expires_at <= nowUnixSeconds
  ) {
    errors.push("credential presentation is expired");
  }

  if (typeof presentation.agent_signature !== "string" || presentation.agent_signature.length === 0) {
    errors.push("credential presentation agent_signature must be a non-empty base64 string");
  } else {
    const signature = Buffer.from(presentation.agent_signature, "base64");
    if (signature.length !== 64) {
      errors.push("credential presentation agent_signature must decode to 64 bytes");
    }
  }

  if (isHex32(presentation.credential_id) && programId) {
    const [expectedCredentialPda] = deriveCredentialPda(presentation.credential_id, programId);
    if (presentation.verify_at !== expectedCredentialPda.toBase58()) {
      errors.push("credential presentation verify_at must match credential_id PDA");
    }
  }

  if (errors.length === 0 && !verifyCredentialPresentationSignature(presentation as unknown as CredentialPresentation)) {
    errors.push("credential presentation agent_signature is invalid");
  }

  return errors;
}

export function verifyCredentialPresentation(
  presentation: unknown,
  nowUnixSeconds = Math.floor(Date.now() / 1000)
): presentation is CredentialPresentation {
  return validateCredentialPresentation(presentation, nowUnixSeconds).length === 0;
}

export function verifyReportSignature(
  reportHash: string,
  scoringEngine: PublicKeyInput,
  signature: Uint8Array,
  message = Buffer.from(reportHash, "hex")
): boolean {
  if (!isHex32(reportHash) || signature.length !== 64) {
    return false;
  }

  try {
    const spkiPrefix = Buffer.from("302a300506032b6570032100", "hex");
    const publicKey = Buffer.from(publicKeyBytes(scoringEngine));
    const spkiKey = Buffer.concat([spkiPrefix, publicKey]);

    return verifyEd25519Signature(message, scoringEngine, signature);
  } catch {
    return false;
  }
}

function verifyEd25519Signature(
  message: Uint8Array,
  publicKeyInput: PublicKeyInput,
  signature: Uint8Array
): boolean {
  const spkiPrefix = Buffer.from("302a300506032b6570032100", "hex");
  const publicKey = Buffer.from(publicKeyBytes(publicKeyInput));
  const spkiKey = Buffer.concat([spkiPrefix, publicKey]);

  return Boolean(verifyEd25519(
    null,
    Buffer.from(message),
    { key: spkiKey, format: "der", type: "spki" },
    Buffer.from(signature)
  ));
}

function stableStringify(value: unknown): string {
  if (value === null) {
    return "null";
  }

  if (typeof value === "string") {
    return JSON.stringify(value);
  }

  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new Error("cannot canonicalize non-finite number");
    }
    return JSON.stringify(value);
  }

  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }

  if (Array.isArray(value)) {
    return `[${value.map((entry) => stableStringify(entry)).join(",")}]`;
  }

  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    const entries = keys.map((key) => {
      const child = record[key];
      if (child === undefined) {
        throw new Error(`cannot canonicalize undefined field ${key}`);
      }
      return `${JSON.stringify(key)}:${stableStringify(child)}`;
    });
    return `{${entries.join(",")}}`;
  }

  throw new Error(`cannot canonicalize ${typeof value}`);
}

function assertIntegerRange(value: number, min: number, max: number, fieldName: string) {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${fieldName} must be an integer from ${min} to ${max}`);
  }
}

function pushIntegerRangeError(
  errors: string[],
  value: unknown,
  min: number,
  max: number,
  fieldName: string
) {
  if (!Number.isInteger(value) || (value as number) < min || (value as number) > max) {
    errors.push(`${fieldName} must be an integer from ${min} to ${max}`);
  }
}

function pushTimestampError(errors: string[], value: unknown, fieldName: string) {
  if (!Number.isSafeInteger(value) || (value as number) < 0) {
    errors.push(`${fieldName} must be a non-negative safe integer`);
  }
}

function validateFeatures(errors: string[], features: unknown) {
  if (!isRecord(features)) {
    errors.push("features must be an object");
    return;
  }

  for (const key of OARS_FEATURE_KEYS) {
    pushIntegerRangeError(errors, features[key], SCORE_MIN, SCORE_MAX, `features.${key}`);
  }
}

function validateCapabilityProfile(errors: string[], profile: unknown) {
  if (!isRecord(profile)) {
    errors.push("capability_profile must be an object");
    return;
  }

  for (const domain of OARS_CAPABILITY_DOMAINS) {
    const assessment = profile[domain];
    if (!isRecord(assessment)) {
      errors.push(`capability_profile.${domain} must be an object`);
      continue;
    }

    pushIntegerRangeError(errors, assessment.score, SCORE_MIN, SCORE_MAX, `capability_profile.${domain}.score`);
    pushIntegerRangeError(
      errors,
      assessment.confidence,
      CONFIDENCE_MIN,
      CONFIDENCE_MAX,
      `capability_profile.${domain}.confidence`
    );
    pushIntegerRangeError(
      errors,
      assessment.risk_band,
      RISK_BAND_MIN,
      RISK_BAND_MAX,
      `capability_profile.${domain}.risk_band`
    );
    validateStringArray(errors, assessment.evidence, `capability_profile.${domain}.evidence`, true);
    validateStringArray(errors, assessment.limitations, `capability_profile.${domain}.limitations`, false);

    if (!Array.isArray(assessment.recommended_action_classes)) {
      errors.push(`capability_profile.${domain}.recommended_action_classes must be an array`);
    } else {
      validateActionArray(
        errors,
        assessment.recommended_action_classes,
        `capability_profile.${domain}.recommended_action_classes`
      );
      if (assessment.recommended_action_classes.length === 0) {
        errors.push(`capability_profile.${domain}.recommended_action_classes must not be empty`);
      }
    }
  }
}

function validateTierAssignment(errors: string[], assignment: unknown, scoreTier: unknown) {
  if (!isRecord(assignment)) {
    errors.push("tier_assignment must be an object");
    return;
  }

  pushIntegerRangeError(errors, assignment.assigned_tier, SCORE_TIER_MIN, SCORE_TIER_MAX, "tier_assignment.assigned_tier");

  if (
    typeof scoreTier === "number" &&
    Number.isInteger(scoreTier) &&
    typeof assignment.assigned_tier === "number" &&
    assignment.assigned_tier !== scoreTier
  ) {
    errors.push("tier_assignment.assigned_tier must match score_tier");
  }

  if (typeof assignment.score_range !== "string" || assignment.score_range.length === 0) {
    errors.push("tier_assignment.score_range must be a non-empty string");
  }

  validateStringArray(errors, assignment.primary_drivers, "tier_assignment.primary_drivers", true);
  validateStringArray(errors, assignment.limiting_factors, "tier_assignment.limiting_factors", false);
  validateStringArray(errors, assignment.data_gaps, "tier_assignment.data_gaps", false);

  if (typeof assignment.next_tier_path !== "string" || assignment.next_tier_path.length === 0) {
    errors.push("tier_assignment.next_tier_path must be a non-empty string");
  }

  if (typeof assignment.confidence_note !== "string" || assignment.confidence_note.length === 0) {
    errors.push("tier_assignment.confidence_note must be a non-empty string");
  }
}

function validateRiskBandAssignment(errors: string[], assignment: unknown, riskBand: unknown) {
  if (!isRecord(assignment)) {
    errors.push("risk_band_assignment must be an object");
    return;
  }

  pushIntegerRangeError(errors, assignment.assigned_band, RISK_BAND_MIN, RISK_BAND_MAX, "risk_band_assignment.assigned_band");

  if (
    typeof riskBand === "number" &&
    Number.isInteger(riskBand) &&
    typeof assignment.assigned_band === "number" &&
    assignment.assigned_band !== riskBand
  ) {
    errors.push("risk_band_assignment.assigned_band must match risk_band");
  }

  validateStringArray(errors, assignment.primary_risk_drivers, "risk_band_assignment.primary_risk_drivers", true);
  validateStringArray(errors, assignment.mitigating_factors, "risk_band_assignment.mitigating_factors", false);

  if (typeof assignment.policy_effect !== "string" || assignment.policy_effect.length === 0) {
    errors.push("risk_band_assignment.policy_effect must be a non-empty string");
  }
}

function validateAccountabilityState(errors: string[], state: unknown) {
  if (!isRecord(state)) {
    errors.push("accountability_state must be an object");
    return;
  }

  if (!isAccountabilityState(state.previous_state)) {
    errors.push("accountability_state.previous_state is invalid");
  }

  if (!isAccountabilityState(state.current_state)) {
    errors.push("accountability_state.current_state is invalid");
  }

  validateStringArray(errors, state.transition_reason, "accountability_state.transition_reason", true);
  pushIntegerRangeError(
    errors,
    state.transition_period_seconds,
    0,
    Number.MAX_SAFE_INTEGER,
    "accountability_state.transition_period_seconds"
  );
}

function validateOriHistory(errors: string[], history: unknown) {
  if (!isRecord(history)) {
    errors.push("ori_history must be an object");
    return;
  }

  if (typeof history.cold_start !== "boolean") {
    errors.push("ori_history.cold_start must be boolean");
  }

  for (const field of ["positive_count", "negative_count", "slash_count", "revocation_count"] as const) {
    pushIntegerRangeError(
      errors,
      history[field],
      0,
      Number.MAX_SAFE_INTEGER,
      `ori_history.${field}`
    );
  }
}

function validateRiskPenalties(errors: string[], penalties: unknown) {
  if (!isRecord(penalties)) {
    errors.push("risk_penalties must be an object");
    return;
  }

  pushIntegerRangeError(errors, penalties.total, 0, 100, "risk_penalties.total");

  if (!Array.isArray(penalties.items)) {
    errors.push("risk_penalties.items must be an array");
    return;
  }

  for (const [index, item] of penalties.items.entries()) {
    if (!isRecord(item)) {
      errors.push(`risk_penalties.items.${index} must be an object`);
      continue;
    }

    if (typeof item.code !== "string" || item.code.length === 0) {
      errors.push(`risk_penalties.items.${index}.code must be a non-empty string`);
    }

    pushIntegerRangeError(errors, item.value, 0, 100, `risk_penalties.items.${index}.value`);
  }
}

function validateStringArray(
  errors: string[],
  value: unknown,
  fieldName: string,
  requireNonEmpty: boolean
) {
  if (!Array.isArray(value)) {
    errors.push(`${fieldName} must be an array`);
    return;
  }

  if (requireNonEmpty && value.length === 0) {
    errors.push(`${fieldName} must not be empty`);
  }

  for (const [index, entry] of value.entries()) {
    if (typeof entry !== "string" || entry.length === 0) {
      errors.push(`${fieldName}.${index} must be a non-empty string`);
    }
  }
}

function validateCapabilityPolicy(policy: OarsCapabilityPolicy) {
  if (!isRecord(policy)) {
    throw new Error("capability policy must be an object");
  }

  if (!isCapabilityDomain(policy.domain)) {
    throw new Error("capability policy domain is invalid");
  }

  if (policy.minScore !== undefined) {
    assertIntegerRange(policy.minScore, SCORE_MIN, SCORE_MAX, "capability policy minScore");
  }

  if (policy.minConfidence !== undefined) {
    assertIntegerRange(
      policy.minConfidence,
      CONFIDENCE_MIN,
      CONFIDENCE_MAX,
      "capability policy minConfidence"
    );
  }

  if (policy.maxRiskBand !== undefined) {
    assertIntegerRange(
      policy.maxRiskBand,
      RISK_BAND_MIN,
      RISK_BAND_MAX,
      "capability policy maxRiskBand"
    );
  }

  if (policy.requestedActionClass !== undefined && !isActionClass(policy.requestedActionClass)) {
    throw new Error("capability policy requestedActionClass is invalid");
  }

  if (
    policy.requestedValueUsd !== undefined &&
    (!Number.isFinite(policy.requestedValueUsd) || policy.requestedValueUsd < 0)
  ) {
    throw new Error("capability policy requestedValueUsd must be a non-negative number");
  }
}

function isCapabilityDomain(value: unknown): value is OarsCapabilityDomain {
  return typeof value === "string" && (OARS_CAPABILITY_DOMAINS as readonly string[]).includes(value);
}

function isActionClass(value: unknown): value is OarsActionClass {
  return typeof value === "string" && (OARS_ACTION_CLASSES as readonly string[]).includes(value);
}

function isAccountabilityState(value: unknown): boolean {
  return typeof value === "string" && (OARS_ACCOUNTABILITY_STATES as readonly string[]).includes(value);
}

function applyActionPolicy(
  actions: OarsActionClass[],
  protocolPolicy?: ProtocolRiskPolicy
): OarsActionClass[] {
  const allowed = protocolPolicy?.allowedActionClasses
    ? actions.filter((action) => protocolPolicy.allowedActionClasses?.includes(action))
    : actions;

  if (!protocolPolicy?.blockedActionClasses) {
    return allowed;
  }

  return allowed.filter((action) => !protocolPolicy.blockedActionClasses?.includes(action));
}

function validateRiskEnvelope(errors: string[], envelope: unknown) {
  if (!isRecord(envelope)) {
    errors.push("risk_envelope must be an object");
    return;
  }

  if (!Array.isArray(envelope.allowed_action_classes)) {
    errors.push("risk_envelope.allowed_action_classes must be an array");
  } else {
    validateActionArray(errors, envelope.allowed_action_classes, "risk_envelope.allowed_action_classes");
  }

  if (typeof envelope.requires_protocol_simulation !== "boolean") {
    errors.push("risk_envelope.requires_protocol_simulation must be boolean");
  }

  pushIntegerRangeError(
    errors,
    envelope.max_credential_age_seconds,
    0,
    Number.MAX_SAFE_INTEGER,
    "risk_envelope.max_credential_age_seconds"
  );

  if (envelope.blocked_action_classes !== undefined) {
    if (!Array.isArray(envelope.blocked_action_classes)) {
      errors.push("risk_envelope.blocked_action_classes must be an array when present");
    } else {
      validateActionArray(errors, envelope.blocked_action_classes, "risk_envelope.blocked_action_classes");
    }
  }
}

function validateActionArray(errors: string[], value: unknown[], fieldName: string) {
  for (const [index, action] of value.entries()) {
    if (
      typeof action !== "string" ||
      !(OARS_ACTION_CLASSES as readonly string[]).includes(action)
    ) {
      errors.push(`${fieldName}.${index} must be a canonical OARS action class`);
    }
  }
}

function validateDataSources(errors: string[], dataSources: unknown) {
  if (!Array.isArray(dataSources) || dataSources.length === 0) {
    errors.push("data_sources must be a non-empty array");
    return;
  }

  for (const [index, source] of dataSources.entries()) {
    if (typeof source === "string") {
      if (source.length === 0) {
        errors.push(`data_sources.${index} must be non-empty`);
      }
      continue;
    }

    if (!isRecord(source) || typeof source.name !== "string" || source.name.length === 0) {
      errors.push(`data_sources.${index}.name must be a non-empty string`);
    }
  }
}

function validateBehaviorProfile(errors: string[], profile: unknown) {
  if (profile === undefined) {
    return;
  }

  if (!isRecord(profile)) {
    errors.push("behavior_profile must be an object when present");
    return;
  }

  if (
    typeof profile.archetype !== "string" ||
    ![
      "cold_start",
      "steady_human_wallet",
      "protocol_power_user",
      "bot_or_searcher",
      "airdrop_or_farm",
      "risky_execution",
      "insufficient_evidence",
    ].includes(profile.archetype)
  ) {
    errors.push("behavior_profile.archetype must be a canonical OARS behavior archetype");
  }

  if (!isRecord(profile.recent_window)) {
    errors.push("behavior_profile.recent_window must be an object");
  } else {
    for (const field of [
      "transactions",
      "timestamped_transactions",
      "active_days",
      "failed_transactions",
      "failed_ratio_bps",
      "protocol_interactions",
    ] as const) {
      pushIntegerRangeError(errors, profile.recent_window[field], 0, Number.MAX_SAFE_INTEGER, `behavior_profile.recent_window.${field}`);
    }

    if (
      typeof profile.recent_window.failed_ratio_bps === "number" &&
      profile.recent_window.failed_ratio_bps > 10_000
    ) {
      errors.push("behavior_profile.recent_window.failed_ratio_bps must be at most 10000");
    }

    if (typeof profile.recent_window.query_window !== "string" || profile.recent_window.query_window.length === 0) {
      errors.push("behavior_profile.recent_window.query_window must be a non-empty string");
    }
  }

  if (profile.time_series !== undefined) {
    validateActivityTimeSeries(errors, profile.time_series, "behavior_profile.time_series");
  }

  validateStringArray(errors, profile.interpretation, "behavior_profile.interpretation", true);

  if (!Array.isArray(profile.recommended_controls)) {
    errors.push("behavior_profile.recommended_controls must be an array");
  } else {
    validateActionArray(errors, profile.recommended_controls, "behavior_profile.recommended_controls");
  }
}

function validateActivityTimeSeries(errors: string[], value: unknown, fieldName: string) {
  if (!isRecord(value)) {
    errors.push(`${fieldName} must be an object when present`);
    return;
  }

  for (const bucket of ["0_30d", "31_180d", "181_365d", "365d_plus"] as const) {
    const item = value[bucket];
    if (!isRecord(item)) {
      errors.push(`${fieldName}.${bucket} must be an object`);
      continue;
    }

    for (const field of [
      "transactions",
      "timestamped_transactions",
      "active_days",
      "failed_transactions",
      "failed_ratio_bps",
      "protocol_interactions",
    ] as const) {
      pushIntegerRangeError(errors, item[field], 0, Number.MAX_SAFE_INTEGER, `${fieldName}.${bucket}.${field}`);
    }

    if (typeof item.failed_ratio_bps === "number" && item.failed_ratio_bps > 10_000) {
      errors.push(`${fieldName}.${bucket}.failed_ratio_bps must be at most 10000`);
    }
  }
}

function validateScoringDepth(errors: string[], value: unknown) {
  if (value === undefined) {
    return;
  }

  if (!isRecord(value)) {
    errors.push("scoring_depth must be an object when present");
    return;
  }

  if (!["live", "partial", "missing"].includes(String(value.time_series_activity))) {
    errors.push("scoring_depth.time_series_activity must be live, partial, or missing");
  }

  if (!["live", "missing", "unavailable"].includes(String(value.staking_snapshot))) {
    errors.push("scoring_depth.staking_snapshot must be live, missing, or unavailable");
  }

  for (const field of ["staking_history", "governance_history", "defi_position_history"] as const) {
    if (value[field] !== "planned") {
      errors.push(`scoring_depth.${field} must be planned`);
    }
  }

  validateStringArray(errors, value.notes, "scoring_depth.notes", true);
}

function containsRawParentField(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.some((entry) => containsRawParentField(entry));
  }

  if (!isRecord(value)) {
    return false;
  }

  for (const [key, child] of Object.entries(value)) {
    const normalized = key.replace(/[_-]/g, "").toLowerCase();
    if (normalized === "parentwallet" || normalized === "parentpubkey" || normalized === "parentaddress") {
      return true;
    }

    if (containsRawParentField(child)) {
      return true;
    }
  }

  return false;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
