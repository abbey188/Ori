import {
  AUTHORITY_BLACKLIST_THRESHOLD,
  AUTHORITY_FLAGGED_MAX_TIER,
  AUTHORITY_FLAG_THRESHOLD,
  AUTHORITY_STATUS_BLACKLISTED,
  AUTHORITY_STATUS_CLEAN,
  AUTHORITY_STATUS_FLAGGED,
  SLASH_FREEZE,
  SLASH_RISK,
  SLASH_WARNING,
} from "./constants";
import { deriveRiskEnvelope } from "./oars";
import { OarsActionClass } from "./types";

export type AuthorityStatus = 0 | 1 | 2;

export interface AuthorityReputationSnapshot {
  authority_status: AuthorityStatus;
  total_slashes: number;
  severe_slashes: number;
  warning_slashes?: number;
  risk_slashes?: number;
}

export interface AuthorityIssueDecision {
  ok: boolean;
  error?: "AuthorityBlacklisted" | "AuthorityFlaggedTierExceeded";
}

export function authorityStatusName(status: number): "clean" | "flagged" | "blacklisted" | "unknown" {
  if (status === AUTHORITY_STATUS_CLEAN) {
    return "clean";
  }
  if (status === AUTHORITY_STATUS_FLAGGED) {
    return "flagged";
  }
  if (status === AUTHORITY_STATUS_BLACKLISTED) {
    return "blacklisted";
  }
  return "unknown";
}

export function applyAuthoritySlash(
  snapshot: AuthorityReputationSnapshot,
  severity: number
): AuthorityReputationSnapshot {
  if (![SLASH_WARNING, SLASH_RISK, SLASH_FREEZE].includes(severity)) {
    throw new Error("severity must be 0, 1, or 2");
  }

  const next: AuthorityReputationSnapshot = {
    ...snapshot,
    total_slashes: snapshot.total_slashes + 1,
    warning_slashes: snapshot.warning_slashes ?? 0,
    risk_slashes: snapshot.risk_slashes ?? 0,
  };

  if (severity === SLASH_WARNING) {
    next.warning_slashes = (next.warning_slashes ?? 0) + 1;
  } else if (severity === SLASH_RISK) {
    next.risk_slashes = (next.risk_slashes ?? 0) + 1;
  } else {
    next.severe_slashes += 1;
  }

  if (next.severe_slashes >= AUTHORITY_BLACKLIST_THRESHOLD) {
    next.authority_status = AUTHORITY_STATUS_BLACKLISTED as AuthorityStatus;
  } else if (next.severe_slashes >= AUTHORITY_FLAG_THRESHOLD) {
    next.authority_status = AUTHORITY_STATUS_FLAGGED as AuthorityStatus;
  }

  return next;
}

export function canIssueForAuthority(authorityStatus: number, scoreTier: number): AuthorityIssueDecision {
  if (authorityStatus === AUTHORITY_STATUS_BLACKLISTED) {
    return { ok: false, error: "AuthorityBlacklisted" };
  }

  if (authorityStatus === AUTHORITY_STATUS_FLAGGED && scoreTier > AUTHORITY_FLAGGED_MAX_TIER) {
    return { ok: false, error: "AuthorityFlaggedTierExceeded" };
  }

  return { ok: true };
}

export function derivePermittedActionClasses(
  scoreTier: number,
  riskBand: number,
  authorityStatus: number
): OarsActionClass[] {
  if (authorityStatus === AUTHORITY_STATUS_BLACKLISTED) {
    return [];
  }

  const base = deriveRiskEnvelope(scoreTier, riskBand, 100).allowed_action_classes;
  if (authorityStatus === AUTHORITY_STATUS_FLAGGED) {
    const flaggedAllowed = new Set<OarsActionClass>(["read", "quote"]);
    return base.filter((action) => flaggedAllowed.has(action));
  }

  return base;
}
