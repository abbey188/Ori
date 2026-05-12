use anchor_lang::prelude::*;

#[account]
pub struct ScoringEngineAccount {
    pub engine_id: [u8; 32],
    pub authority: Pubkey,
    pub algorithm_hash: [u8; 32],
    pub metadata_uri_hash: [u8; 32],
    pub version: u8,
    pub deployed_at: i64,
    pub deprecated_at: i64,
    pub bump: u8,
}

impl ScoringEngineAccount {
    pub const LEN: usize = 192;
    pub const SPACE: usize = 8 + Self::LEN;
}
