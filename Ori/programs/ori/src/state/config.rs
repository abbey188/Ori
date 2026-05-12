use anchor_lang::prelude::*;

#[account]
pub struct ConfigAccount {
    pub admin: Pubkey,
    pub config_version: u64,
    pub max_active_credentials: u8,
    pub positive_outcomes_protocol_only: bool,
    pub bump: u8,
}

impl ConfigAccount {
    pub const LEN: usize = 64;
    pub const SPACE: usize = 8 + Self::LEN;
}
