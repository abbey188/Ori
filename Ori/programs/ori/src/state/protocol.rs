use anchor_lang::prelude::*;

#[account]
pub struct ProtocolAccount {
    pub protocol_id: [u8; 32],
    pub authority: Pubkey,
    pub scope_hash: [u8; 32],
    pub name_hash: [u8; 32],
    pub is_active: bool,
    pub bump: u8,
}

impl ProtocolAccount {
    pub const LEN: usize = 160;
    pub const SPACE: usize = 8 + Self::LEN;
}
