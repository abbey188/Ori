import { web3 } from "@coral-xyz/anchor";

export const ORI_PROGRAM_ID = new web3.PublicKey(
  "BEP9KGF6vYMB1LwGymsPZSYtkEXDU15NHUjAb9HMvPF3"
);

export const CONFIG_SEED = "config";
export const SCORING_ENGINE_SEED = "scoring_engine";
export const PROTOCOL_SEED = "protocol";
export const CREDENTIAL_SEED = "credential";
export const NULLIFIER_SEED = "nullifier";
export const PROTOCOL_STATS_SEED = "protocol_stats";
export const AUTHORITY_REP_SEED = "authority_rep";

export const SCORE_TIER_MIN = 0;
export const SCORE_TIER_MAX = 3;
export const RISK_BAND_MIN = 0;
export const RISK_BAND_MAX = 3;
export const SCORE_MIN = 0;
export const SCORE_MAX = 100;
export const CONFIDENCE_MIN = 0;
export const CONFIDENCE_MAX = 100;

export const STATUS_ACTIVE = 0;
export const STATUS_PARENT_REVOKED = 1;
export const STATUS_PROTOCOL_SLASHED = 2;
export const STATUS_EXPIRED = 3;

export const SLASH_WARNING = 0;
export const SLASH_RISK = 1;
export const SLASH_FREEZE = 2;

export const AUTHORITY_STATUS_CLEAN = 0;
export const AUTHORITY_STATUS_FLAGGED = 1;
export const AUTHORITY_STATUS_BLACKLISTED = 2;
export const AUTHORITY_FLAG_THRESHOLD = 1;
export const AUTHORITY_BLACKLIST_THRESHOLD = 3;
export const AUTHORITY_FLAGGED_MAX_TIER = 1;

export const OARS_STANDARD = "ori-oars-v0";
export const OARS_METHODOLOGY_VERSION = "0.1";

export const OARS_FEATURE_KEYS = [
  "capital_depth",
  "wallet_maturity",
  "activity_consistency",
  "protocol_quality",
  "mandate_context",
  "ori_accountability",
] as const;

export const OARS_ACCOUNTABILITY_STATES = [
  "clean",
  "watch",
  "constrained",
  "frozen",
  "recovery",
] as const;

export const OARS_ACTION_CLASSES = [
  "read",
  "quote",
  "propose",
  "rebalance_small",
  "execute_small",
  "execute_scoped",
  "execute_full",
] as const;

export const OARS_CAPABILITY_DOMAINS = [
  "trading",
  "lending",
  "governance",
  "payments",
  "treasury",
  "nft",
  "read_only",
  "execution",
] as const;
