use anchor_lang::prelude::*;

use crate::constants::CONFIG_SEED;
use crate::errors::OriError;
use crate::events::ConfigAdminUpdated;
use crate::state::ConfigAccount;

#[derive(Accounts)]
pub struct UpdateConfigAdmin<'info> {
    #[account(
        mut,
        seeds = [CONFIG_SEED],
        bump = config.bump
    )]
    pub config: Account<'info, ConfigAccount>,

    pub admin: Signer<'info>,
}

pub fn handler(ctx: Context<UpdateConfigAdmin>, new_admin: Pubkey) -> Result<()> {
    require_keys_eq!(ctx.accounts.admin.key(), ctx.accounts.config.admin, OriError::Unauthorized);

    let config = &mut ctx.accounts.config;
    let old_admin = config.admin;
    config.admin = new_admin;
    config.config_version = config
        .config_version
        .checked_add(1)
        .ok_or(OriError::Overflow)?;

    emit!(ConfigAdminUpdated {
        old_admin,
        new_admin,
        config_version: config.config_version,
    });

    Ok(())
}
