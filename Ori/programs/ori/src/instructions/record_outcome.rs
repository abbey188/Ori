use anchor_lang::prelude::*;

use crate::constants::{
    AUTHORITY_REP_SEED, CONFIG_SEED, CREDENTIAL_SEED, PROTOCOL_SEED, PROTOCOL_STATS_SEED,
    STATUS_ACTIVE,
};
use crate::errors::OriError;
use crate::events::OutcomeRecorded;
use crate::state::{
    AuthorityReputationAccount, ConfigAccount, CredentialAccount, ProtocolAccount,
    ProtocolCredentialStats,
};

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct RecordOutcomeParams {
    pub credential_id: [u8; 32],
    pub protocol_id: [u8; 32],
    pub positive: bool,
}

#[derive(Accounts)]
#[instruction(params: RecordOutcomeParams)]
pub struct RecordOutcome<'info> {
    #[account(
        seeds = [CONFIG_SEED],
        bump = config.bump
    )]
    pub config: Account<'info, ConfigAccount>,

    #[account(
        mut,
        seeds = [CREDENTIAL_SEED, params.credential_id.as_ref()],
        bump = credential.bump
    )]
    pub credential: Account<'info, CredentialAccount>,

    #[account(
        seeds = [PROTOCOL_SEED, params.protocol_id.as_ref()],
        bump = protocol.bump
    )]
    pub protocol: Account<'info, ProtocolAccount>,

    #[account(
        init_if_needed,
        payer = payer,
        space = ProtocolCredentialStats::SPACE,
        seeds = [PROTOCOL_STATS_SEED, params.protocol_id.as_ref(), params.credential_id.as_ref()],
        bump
    )]
    pub stats: Account<'info, ProtocolCredentialStats>,

    // authority_rep is always created during issue_credential; it must exist here
    #[account(
        mut,
        seeds = [AUTHORITY_REP_SEED, credential.authority_hash.as_ref()],
        bump = authority_rep.bump
    )]
    pub authority_rep: Account<'info, AuthorityReputationAccount>,

    pub authority: Signer<'info>,

    #[account(mut)]
    pub payer: Signer<'info>,

    pub system_program: Program<'info, System>,
}

pub fn handler(ctx: Context<RecordOutcome>, params: RecordOutcomeParams) -> Result<()> {
    require!(ctx.accounts.protocol.is_active, OriError::ProtocolInactive);
    // Negative outcomes always require the protocol authority.
    // Positive outcomes require it when positive_outcomes_protocol_only = true (default).
    // When false, any signer may record a positive outcome (e.g. self-reported agent positive).
    if !params.positive || ctx.accounts.config.positive_outcomes_protocol_only {
        require_keys_eq!(
            ctx.accounts.authority.key(),
            ctx.accounts.protocol.authority,
            OriError::Unauthorized
        );
    }
    require!(
        ctx.accounts.protocol.scope_hash == ctx.accounts.credential.scope_hash,
        OriError::ScopeMismatch
    );
    require!(ctx.accounts.credential.status == STATUS_ACTIVE, OriError::CredentialNotActive);

    let now = Clock::get()?.unix_timestamp;
    require!(
        ctx.accounts.credential.expires_at == 0 || ctx.accounts.credential.expires_at > now,
        OriError::CredentialExpired
    );
    let authority_hash = ctx.accounts.credential.authority_hash;

    let credential = &mut ctx.accounts.credential;
    credential.performance_count = credential
        .performance_count
        .checked_add(1)
        .ok_or(OriError::Overflow)?;

    let stats = &mut ctx.accounts.stats;
    if stats.credential_id == [0u8; 32] {
        stats.credential_id = params.credential_id;
        stats.protocol_id = params.protocol_id;
        stats.positive_count = 0;
        stats.negative_count = 0;
        stats.slash_count = 0;
        stats.last_outcome_at = 0;
        stats.bump = ctx.bumps.stats;
    }

    if params.positive {
        credential.positive_count = credential
            .positive_count
            .checked_add(1)
            .ok_or(OriError::Overflow)?;
        stats.positive_count = stats
            .positive_count
            .checked_add(1)
            .ok_or(OriError::Overflow)?;
    } else {
        credential.negative_count = credential
            .negative_count
            .checked_add(1)
            .ok_or(OriError::Overflow)?;
        stats.negative_count = stats
            .negative_count
            .checked_add(1)
            .ok_or(OriError::Overflow)?;
    }

    let rep = &mut ctx.accounts.authority_rep;
    require!(
        rep.authority_hash == authority_hash,
        OriError::AuthorityMismatch
    );
    if params.positive {
        rep.positive_outcomes = rep
            .positive_outcomes
            .checked_add(1)
            .ok_or(OriError::Overflow)?;
    } else {
        rep.negative_outcomes = rep
            .negative_outcomes
            .checked_add(1)
            .ok_or(OriError::Overflow)?;
    }
    rep.last_updated = now;

    stats.last_outcome_at = now;

    emit!(OutcomeRecorded {
        credential_id: params.credential_id,
        protocol_id: params.protocol_id,
        positive: params.positive,
        performance_count: credential.performance_count,
        positive_count: credential.positive_count,
        negative_count: credential.negative_count,
    });

    Ok(())
}
