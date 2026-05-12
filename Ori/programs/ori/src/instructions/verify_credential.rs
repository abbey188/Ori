use anchor_lang::prelude::*;

use crate::constants::{
    AUTHORITY_REP_SEED, CREDENTIAL_SEED, STATUS_PARENT_REVOKED, STATUS_PROTOCOL_SLASHED,
};
use crate::errors::OriError;
use crate::events::CredentialVerified;
use crate::state::{AuthorityReputationAccount, CredentialAccount};

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct VerifyCredentialParams {
    pub credential_id: [u8; 32],
    pub agent_wallet: Pubkey,
}

#[derive(Accounts)]
#[instruction(params: VerifyCredentialParams)]
pub struct VerifyCredential<'info> {
    #[account(
        seeds = [CREDENTIAL_SEED, params.credential_id.as_ref()],
        bump = credential.bump
    )]
    pub credential: Account<'info, CredentialAccount>,

    #[account(
        seeds = [AUTHORITY_REP_SEED, credential.authority_hash.as_ref()],
        bump = authority_rep.bump
    )]
    pub authority_rep: Account<'info, AuthorityReputationAccount>,
}

pub fn handler(ctx: Context<VerifyCredential>, params: VerifyCredentialParams) -> Result<()> {
    let credential = &ctx.accounts.credential;
    require!(
        ctx.accounts.authority_rep.authority_hash == credential.authority_hash,
        OriError::AuthorityMismatch
    );
    let now = Clock::get()?.unix_timestamp;

    let agent_match = credential.agent_wallet == params.agent_wallet;
    let not_revoked = credential.status != STATUS_PARENT_REVOKED;
    let not_frozen = credential.status != STATUS_PROTOCOL_SLASHED;
    let not_expired = credential.expires_at == 0 || credential.expires_at > now;
    // not_slashed is informational only — warning/risk slashes don't change status.
    // Callers should inspect slash_count directly for risk assessment beyond is_valid.
    let not_slashed = credential.slash_count == 0;
    let is_valid = agent_match && not_revoked && not_expired && not_frozen;

    emit!(CredentialVerified {
        credential_id: credential.credential_id,
        agent_wallet: params.agent_wallet,
        agent_match,
        not_revoked,
        not_expired,
        not_frozen,
        not_slashed,
        is_valid,
        score_tier: credential.score_tier,
        risk_band: credential.risk_band,
        performance_count: credential.performance_count,
        positive_count: credential.positive_count,
        negative_count: credential.negative_count,
        slash_count: credential.slash_count,
        authority_status: ctx.accounts.authority_rep.authority_status,
    });

    Ok(())
}
