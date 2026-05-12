use anchor_lang::prelude::*;

#[account]
pub struct ProtocolCredentialStats {
    pub credential_id: [u8; 32],
    pub protocol_id: [u8; 32],
    pub positive_count: u64,
    pub negative_count: u64,
    pub slash_count: u64,
    pub last_outcome_at: i64,
    pub bump: u8,
}

impl ProtocolCredentialStats {
    pub const LEN: usize = 128;
    pub const SPACE: usize = 8 + Self::LEN;
}
