use anchor_lang::prelude::*;

use crate::constants::{
    AUTHORITY_REP_SEED, CREDENTIAL_SEED, NULLIFIER_SEED, STATUS_ACTIVE, STATUS_PARENT_REVOKED,
};
use crate::errors::OriError;
use crate::events::CredentialRevoked;
use crate::state::{AuthorityReputationAccount, CredentialAccount, NullifierAccount};
use solana_sha256_hasher::hashv;

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct RevokeCredentialParams {
    pub credential_id: [u8; 32],
}

#[derive(Accounts)]
#[instruction(params: RevokeCredentialParams)]
pub struct RevokeCredential<'info> {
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
        mut,
        seeds = [AUTHORITY_REP_SEED, credential.authority_hash.as_ref()],
        bump = authority_rep.bump
    )]
    pub authority_rep: Account<'info, AuthorityReputationAccount>,

    pub parent: Signer<'info>,
}

pub fn handler(ctx: Context<RevokeCredential>, _params: RevokeCredentialParams) -> Result<()> {
    require!(ctx.accounts.credential.status == STATUS_ACTIVE, OriError::CredentialNotActive);

    let parent_hash = hashv(&[ctx.accounts.parent.key().as_ref()]).to_bytes();
    require!(
        parent_hash == ctx.accounts.credential.authority_hash,
        OriError::AuthorityMismatch
    );

    let now = Clock::get()?.unix_timestamp;
    let credential = &mut ctx.accounts.credential;
    credential.status = STATUS_PARENT_REVOKED;

    let nullifier = &mut ctx.accounts.nullifier;
    if nullifier.credentials_active > 0 {
        nullifier.credentials_active = nullifier
            .credentials_active
            .checked_sub(1)
            .ok_or(OriError::Overflow)?;
    }
    nullifier.last_updated = now;

    let rep = &mut ctx.accounts.authority_rep;
    require!(
        rep.authority_hash == credential.authority_hash,
        OriError::AuthorityMismatch
    );
    if rep.active_credentials > 0 {
        rep.active_credentials = rep
            .active_credentials
            .checked_sub(1)
            .ok_or(OriError::Overflow)?;
    }
    rep.last_updated = now;

    emit!(CredentialRevoked {
        credential_id: credential.credential_id,
        revoked_at: now,
    });

    Ok(())
}
