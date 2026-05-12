use anchor_lang::prelude::*;

use crate::constants::CONFIG_SEED;
use crate::errors::OriError;
use crate::events::ConfigInitialized;
use crate::state::ConfigAccount;

#[derive(Accounts)]
pub struct InitializeConfig<'info> {
    #[account(
        init,
        payer = admin,
        space = ConfigAccount::SPACE,
        seeds = [CONFIG_SEED],
        bump
    )]
    pub config: Account<'info, ConfigAccount>,

    #[account(mut)]
    pub admin: Signer<'info>,

    pub system_program: Program<'info, System>,
}

pub fn handler(ctx: Context<InitializeConfig>, max_active_credentials: u8) -> Result<()> {
    require!(max_active_credentials > 0, OriError::ActiveCredentialCapExceeded);

    let config = &mut ctx.accounts.config;
    config.admin = ctx.accounts.admin.key();
    config.config_version = 1;
    config.max_active_credentials = max_active_credentials;
    config.positive_outcomes_protocol_only = true;
    config.bump = ctx.bumps.config;

    emit!(ConfigInitialized {
        admin: config.admin,
        max_active_credentials,
    });

    Ok(())
}
