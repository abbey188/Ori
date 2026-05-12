use anchor_lang::prelude::*;

use crate::constants::{
    AUTHORITY_BLACKLIST_THRESHOLD, AUTHORITY_FLAG_THRESHOLD, AUTHORITY_REP_SEED,
    AUTHORITY_STATUS_BLACKLISTED, AUTHORITY_STATUS_FLAGGED, CREDENTIAL_SEED, NULLIFIER_SEED,
    PROTOCOL_SEED, PROTOCOL_STATS_SEED, SLASH_FREEZE, SLASH_RISK, SLASH_WARNING, STATUS_ACTIVE,
    STATUS_PROTOCOL_SLASHED,
};
use crate::errors::OriError;
use crate::events::{AuthorityStatusChanged, CredentialSlashed};
use crate::state::{
    AuthorityReputationAccount, CredentialAccount, NullifierAccount, ProtocolAccount,
    ProtocolCredentialStats,
};

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct SlashCredentialParams {
    pub credential_id: [u8; 32],
    pub protocol_id: [u8; 32],
    pub severity: u8,
}

#[derive(Accounts)]
#[instruction(params: SlashCredentialParams)]
pub struct SlashCredential<'info> {
    #[account(
        mut,
        seeds = [CREDENTIAL_SEED, params.credential_id.as_ref()],
        bump = credential.bump
    )]
    pub credential: Account<'info, CredentialAccount>,

    #[account(
        mut,
        seeds = [NULLIFIER_SEED, credential.scope_nullifier.as_ref()],
        bump = nullifier.bump
    )]
    pub nullifier: Account<'info, NullifierAccount>,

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

pub fn handler(ctx: Context<SlashCredential>, params: SlashCredentialParams) -> Result<()> {
    require!(params.severity <= SLASH_FREEZE, OriError::InvalidSlashSeverity);
    require!(ctx.accounts.protocol.is_active, OriError::ProtocolInactive);
    require_keys_eq!(
        ctx.accounts.authority.key(),
        ctx.accounts.protocol.authority,
        OriError::Unauthorized
    );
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
    credential.slash_count = credential
        .slash_count
        .checked_add(1)
        .ok_or(OriError::Overflow)?;

    let nullifier = &mut ctx.accounts.nullifier;
    nullifier.slash_count = nullifier
        .slash_count
        .checked_add(1)
        .ok_or(OriError::Overflow)?;
    if params.severity == SLASH_FREEZE {
        credential.status = STATUS_PROTOCOL_SLASHED;
        if nullifier.credentials_active > 0 {
            nullifier.credentials_active = nullifier
                .credentials_active
                .checked_sub(1)
                .ok_or(OriError::Overflow)?;
        }
    }
    nullifier.last_updated = now;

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
    stats.slash_count = stats.slash_count.checked_add(1).ok_or(OriError::Overflow)?;
    stats.last_outcome_at = now;

    emit!(CredentialSlashed {
        credential_id: params.credential_id,
        protocol_id: params.protocol_id,
        severity: params.severity,
        slash_count: credential.slash_count,
    });

    let rep = &mut ctx.accounts.authority_rep;
    require!(
        rep.authority_hash == authority_hash,
        OriError::AuthorityMismatch
    );

    rep.total_slashes = rep.total_slashes.checked_add(1).ok_or(OriError::Overflow)?;
    match params.severity {
        SLASH_WARNING => {
            rep.warning_slashes = rep
                .warning_slashes
                .checked_add(1)
                .ok_or(OriError::Overflow)?;
        }
        SLASH_RISK => {
            rep.risk_slashes = rep.risk_slashes.checked_add(1).ok_or(OriError::Overflow)?;
        }
        _ => {
            rep.severe_slashes = rep
                .severe_slashes
                .checked_add(1)
                .ok_or(OriError::Overflow)?;
            if rep.active_credentials > 0 {
                rep.active_credentials = rep
                    .active_credentials
                    .checked_sub(1)
                    .ok_or(OriError::Overflow)?;
            }
        }
    }

    let old_status = rep.authority_status;
    let new_status = if rep.severe_slashes >= AUTHORITY_BLACKLIST_THRESHOLD {
        AUTHORITY_STATUS_BLACKLISTED
    } else if rep.severe_slashes >= AUTHORITY_FLAG_THRESHOLD {
        AUTHORITY_STATUS_FLAGGED
    } else {
        old_status
    };

    if new_status != old_status {
        rep.authority_status = new_status;
        emit!(AuthorityStatusChanged {
            authority_hash: rep.authority_hash,
            old_status,
            new_status,
            severe_slashes: rep.severe_slashes,
            changed_at: now,
        });
    }
    rep.last_updated = now;

    Ok(())
}
