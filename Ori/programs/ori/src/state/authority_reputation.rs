use anchor_lang::prelude::*;

#[account]
pub struct AuthorityReputationAccount {
    pub authority_hash: [u8; 32],
    pub total_credentials_issued: u64,
    pub active_credentials: u64,
    pub total_slashes: u64,
    pub severe_slashes: u64,
    pub warning_slashes: u64,
    pub risk_slashes: u64,
    pub positive_outcomes: u64,
    pub negative_outcomes: u64,
    pub authority_status: u8,
    pub first_credential_at: i64,
    pub last_updated: i64,
    pub bump: u8,
}

impl AuthorityReputationAccount {
    pub const LEN: usize = 152;
    pub const SPACE: usize = 8 + Self::LEN;
}
