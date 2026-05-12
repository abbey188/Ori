use anchor_lang::prelude::*;

#[error_code]
pub enum OriError {
    #[msg("Unauthorized")]
    Unauthorized,

    #[msg("Invalid score tier")]
    InvalidScoreTier,

    #[msg("Invalid risk band")]
    InvalidRiskBand,

    #[msg("Invalid slash severity")]
    InvalidSlashSeverity,

    #[msg("Invalid expiry timestamp")]
    InvalidExpiry,

    #[msg("Scoring engine is deprecated")]
    ScoringEngineDeprecated,

    #[msg("Protocol is inactive")]
    ProtocolInactive,

    #[msg("Credential has expired")]
    CredentialExpired,

    #[msg("Credential is not active")]
    CredentialNotActive,

    #[msg("Scoped active credential cap exceeded")]
    ActiveCredentialCapExceeded,

    #[msg("Authority hash mismatch")]
    AuthorityMismatch,

    #[msg("Account scope mismatch")]
    ScopeMismatch,

    #[msg("Invalid zero hash")]
    InvalidZeroHash,

    #[msg("Arithmetic overflow")]
    Overflow,

    #[msg("Authority is blacklisted and cannot issue new credentials")]
    AuthorityBlacklisted,

    #[msg("Flagged authority cannot issue credentials above tier 1")]
    AuthorityFlaggedTierExceeded,
}
