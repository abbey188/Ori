use anchor_lang::prelude::*;

#[event]
pub struct ConfigInitialized {
    pub admin: Pubkey,
    pub max_active_credentials: u8,
}

#[event]
pub struct ConfigAdminUpdated {
    pub old_admin: Pubkey,
    pub new_admin: Pubkey,
    pub config_version: u64,
}

#[event]
pub struct ScoringEngineRegistered {
    pub engine_id: [u8; 32],
    pub authority: Pubkey,
    pub version: u8,
    pub deployed_at: i64,
}

#[event]
pub struct ScoringEngineDeprecated {
    pub engine_id: [u8; 32],
    pub deprecated_at: i64,
}

#[event]
pub struct ProtocolRegistered {
    pub protocol_id: [u8; 32],
    pub authority: Pubkey,
    pub scope_hash: [u8; 32],
}

#[event]
pub struct ProtocolActiveSet {
    pub protocol_id: [u8; 32],
    pub is_active: bool,
}

#[event]
pub struct CredentialIssued {
    pub credential_id: [u8; 32],
    pub agent_wallet: Pubkey,
    pub score_tier: u8,
    pub risk_band: u8,
    pub issued_at: i64,
    pub expires_at: i64,
}

#[event]
pub struct CredentialVerified {
    pub credential_id: [u8; 32],
    pub agent_wallet: Pubkey,
    pub agent_match: bool,
    pub not_revoked: bool,
    pub not_expired: bool,
    pub not_frozen: bool,
    pub not_slashed: bool,
    pub is_valid: bool,
    pub score_tier: u8,
    pub risk_band: u8,
    pub performance_count: u64,
    pub positive_count: u64,
    pub negative_count: u64,
    pub slash_count: u64,
    pub authority_status: u8,
}

#[event]
pub struct OutcomeRecorded {
    pub credential_id: [u8; 32],
    pub protocol_id: [u8; 32],
    pub positive: bool,
    pub performance_count: u64,
    pub positive_count: u64,
    pub negative_count: u64,
}

#[event]
pub struct CredentialSlashed {
    pub credential_id: [u8; 32],
    pub protocol_id: [u8; 32],
    pub severity: u8,
    pub slash_count: u64,
}

#[event]
pub struct CredentialRevoked {
    pub credential_id: [u8; 32],
    pub revoked_at: i64,
}

#[event]
pub struct AuthorityStatusChanged {
    pub authority_hash: [u8; 32],
    pub old_status: u8,
    pub new_status: u8,
    pub severe_slashes: u64,
    pub changed_at: i64,
}
