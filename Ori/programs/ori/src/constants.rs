pub const CONFIG_SEED: &[u8] = b"config";
pub const SCORING_ENGINE_SEED: &[u8] = b"scoring_engine";
pub const PROTOCOL_SEED: &[u8] = b"protocol";
pub const CREDENTIAL_SEED: &[u8] = b"credential";
pub const NULLIFIER_SEED: &[u8] = b"nullifier";
pub const PROTOCOL_STATS_SEED: &[u8] = b"protocol_stats";
pub const AUTHORITY_REP_SEED: &[u8] = b"authority_rep";

pub const DEFAULT_MAX_ACTIVE_CREDENTIALS: u8 = 3;

pub const MAX_SCORE_TIER: u8 = 3;
pub const MAX_RISK_BAND: u8 = 3;

pub const STATUS_ACTIVE: u8 = 0;
pub const STATUS_PARENT_REVOKED: u8 = 1;
pub const STATUS_PROTOCOL_SLASHED: u8 = 2;

pub const SLASH_WARNING: u8 = 0;
pub const SLASH_RISK: u8 = 1;
pub const SLASH_FREEZE: u8 = 2;

pub const AUTHORITY_STATUS_CLEAN: u8 = 0;
pub const AUTHORITY_STATUS_FLAGGED: u8 = 1;
pub const AUTHORITY_STATUS_BLACKLISTED: u8 = 2;

pub const AUTHORITY_FLAG_THRESHOLD: u64 = 1;
pub const AUTHORITY_BLACKLIST_THRESHOLD: u64 = 3;
pub const AUTHORITY_FLAGGED_MAX_TIER: u8 = 1;
