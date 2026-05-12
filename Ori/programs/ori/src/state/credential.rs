use anchor_lang::prelude::*;

#[account]
pub struct CredentialAccount {
    pub credential_id: [u8; 32],
    pub agent_wallet: Pubkey,
    pub authority_hash: [u8; 32],
    pub scope_nullifier: [u8; 32],
    pub score_tier: u8,
    pub risk_band: u8,
    pub mandate_hash: [u8; 32],
    pub scope_hash: [u8; 32],
    pub score_commitment: [u8; 32],
    pub scoring_engine: Pubkey,
    pub issued_at: i64,
    pub expires_at: i64,
    pub status: u8,
    pub performance_count: u64,
    pub positive_count: u64,
    pub negative_count: u64,
    pub slash_count: u64,
    pub bump: u8,
}

impl CredentialAccount {
    pub const LEN: usize = 384;
    pub const SPACE: usize = 8 + Self::LEN;
}
