use anchor_lang::prelude::*;

#[account]
pub struct NullifierAccount {
    pub scope_nullifier: [u8; 32],
    pub scope_hash: [u8; 32],
    pub credentials_active: u8,
    pub slash_count: u8,
    pub reputation_score: u8,
    pub last_updated: i64,
    pub bump: u8,
}

impl NullifierAccount {
    pub const LEN: usize = 96;
    pub const SPACE: usize = 8 + Self::LEN;
}
