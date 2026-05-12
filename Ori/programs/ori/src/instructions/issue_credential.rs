use anchor_lang::prelude::*;

use crate::constants::{
    AUTHORITY_FLAGGED_MAX_TIER, AUTHORITY_REP_SEED, AUTHORITY_STATUS_BLACKLISTED,
    AUTHORITY_STATUS_CLEAN, AUTHORITY_STATUS_FLAGGED, CONFIG_SEED, CREDENTIAL_SEED,
    MAX_RISK_BAND, MAX_SCORE_TIER, NULLIFIER_SEED, SCORING_ENGINE_SEED, STATUS_ACTIVE,
};
use crate::errors::OriError;
use crate::events::CredentialIssued;
use crate::state::{
    AuthorityReputationAccount, ConfigAccount, CredentialAccount, NullifierAccount,
    ScoringEngineAccount,
};

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct IssueCredentialParams {
    pub credential_id: [u8; 32],
    pub agent_wallet: Pubkey,
    pub authority_hash: [u8; 32],
    pub scope_nullifier: [u8; 32],
    pub score_tier: u8,
    pub risk_band: u8,
    pub mandate_hash: [u8; 32],
    pub scope_hash: [u8; 32],
    pub score_commitment: [u8; 32],
    pub expires_at: i64,
}

#[derive(Accounts)]
#[instruction(params: IssueCredentialParams)]
pub struct IssueCredential<'info> {
    #[account(
        seeds = [CONFIG_SEED],
        bump = config.bump
    )]
    pub config: Account<'info, ConfigAccount>,

    #[account(
        init,
        payer = payer,
        space = CredentialAccount::SPACE,
        seeds = [CREDENTIAL_SEED, params.credential_id.as_ref()],
        bump
    )]
    pub credential: Account<'info, CredentialAccount>,

    #[account(
        init_if_needed,
        payer = payer,
        space = NullifierAccount::SPACE,
        seeds = [NULLIFIER_SEED, params.scope_nullifier.as_ref()],
        bump
    )]
    pub nullifier: Account<'info, NullifierAccount>,

    #[account(
        init_if_needed,
        payer = payer,
        space = AuthorityReputationAccount::SPACE,
        seeds = [AUTHORITY_REP_SEED, params.authority_hash.as_ref()],
        bump
    )]
    pub authority_rep: Account<'info, AuthorityReputationAccount>,

    #[account(
        seeds = [SCORING_ENGINE_SEED, scoring_engine.engine_id.as_ref()],
        bump = scoring_engine.bump
    )]
    pub scoring_engine: Account<'info, ScoringEngineAccount>,

    pub issuer: Signer<'info>,

    #[account(mut)]
    pub payer: Signer<'info>,

    pub system_program: Program<'info, System>,
}

pub fn handler(ctx: Context<IssueCredential>, params: IssueCredentialParams) -> Result<()> {
    require_keys_eq!(
        ctx.accounts.issuer.key(),
        ctx.accounts.scoring_engine.authority,
        OriError::Unauthorized
    );
    require!(
        ctx.accounts.scoring_engine.deprecated_at == 0,
        OriError::ScoringEngineDeprecated
    );
    require!(params.credential_id != [0u8; 32], OriError::InvalidZeroHash);
    require!(params.authority_hash != [0u8; 32], OriError::InvalidZeroHash);
    require!(params.scope_nullifier != [0u8; 32], OriError::InvalidZeroHash);
    require!(params.score_tier <= MAX_SCORE_TIER, OriError::InvalidScoreTier);
    require!(params.risk_band <= MAX_RISK_BAND, OriError::InvalidRiskBand);

    let now = Clock::get()?.unix_timestamp;
    require!(params.expires_at == 0 || params.expires_at > now, OriError::InvalidExpiry);

    let rep = &mut ctx.accounts.authority_rep;
    if rep.authority_hash == [0u8; 32] {
        rep.authority_hash = params.authority_hash;
        rep.authority_status = AUTHORITY_STATUS_CLEAN;
        rep.first_credential_at = now;
        rep.bump = ctx.bumps.authority_rep;
    } else {
        require!(
            rep.authority_hash == params.authority_hash,
            OriError::AuthorityMismatch
        );
    }
    require!(
        rep.authority_status != AUTHORITY_STATUS_BLACKLISTED,
        OriError::AuthorityBlacklisted
    );
    if rep.authority_status == AUTHORITY_STATUS_FLAGGED {
        require!(
            params.score_tier <= AUTHORITY_FLAGGED_MAX_TIER,
            OriError::AuthorityFlaggedTierExceeded
        );
    }
    rep.total_credentials_issued = rep
        .total_credentials_issued
        .checked_add(1)
        .ok_or(OriError::Overflow)?;
    rep.active_credentials = rep
        .active_credentials
        .checked_add(1)
        .ok_or(OriError::Overflow)?;
    rep.last_updated = now;

    let nullifier = &mut ctx.accounts.nullifier;
    if nullifier.scope_nullifier == [0u8; 32] {
        nullifier.scope_nullifier = params.scope_nullifier;
        nullifier.scope_hash = params.scope_hash;
        nullifier.credentials_active = 0;
        nullifier.slash_count = 0;
        nullifier.reputation_score = 100;
        nullifier.last_updated = now;
        nullifier.bump = ctx.bumps.nullifier;
    } else {
        require!(nullifier.scope_hash == params.scope_hash, OriError::ScopeMismatch);
    }

    require!(
        nullifier.credentials_active < ctx.accounts.config.max_active_credentials,
        OriError::ActiveCredentialCapExceeded
    );
    nullifier.credentials_active = nullifier
        .credentials_active
        .checked_add(1)
        .ok_or(OriError::Overflow)?;
    nullifier.last_updated = now;

    let credential = &mut ctx.accounts.credential;
    credential.credential_id = params.credential_id;
    credential.agent_wallet = params.agent_wallet;
    credential.authority_hash = params.authority_hash;
    credential.scope_nullifier = params.scope_nullifier;
    credential.score_tier = params.score_tier;
    credential.risk_band = params.risk_band;
    credential.mandate_hash = params.mandate_hash;
    credential.scope_hash = params.scope_hash;
    credential.score_commitment = params.score_commitment;
    credential.scoring_engine = ctx.accounts.scoring_engine.key();
    credential.issued_at = now;
    credential.expires_at = params.expires_at;
    credential.status = STATUS_ACTIVE;
    credential.performance_count = 0;
    credential.positive_count = 0;
    credential.negative_count = 0;
    credential.slash_count = 0;
    credential.bump = ctx.bumps.credential;

    emit!(CredentialIssued {
        credential_id: params.credential_id,
        agent_wallet: params.agent_wallet,
        score_tier: params.score_tier,
        risk_band: params.risk_band,
        issued_at: now,
        expires_at: params.expires_at,
    });

    Ok(())
}
