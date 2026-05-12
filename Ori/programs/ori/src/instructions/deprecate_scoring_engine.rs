use anchor_lang::prelude::*;

use crate::constants::{CONFIG_SEED, SCORING_ENGINE_SEED};
use crate::errors::OriError;
use crate::events::ScoringEngineDeprecated;
use crate::state::{ConfigAccount, ScoringEngineAccount};

#[derive(Accounts)]
pub struct DeprecateScoringEngine<'info> {
    #[account(
        seeds = [CONFIG_SEED],
        bump = config.bump
    )]
    pub config: Account<'info, ConfigAccount>,

    #[account(
        mut,
        seeds = [SCORING_ENGINE_SEED, scoring_engine.engine_id.as_ref()],
        bump = scoring_engine.bump
    )]
    pub scoring_engine: Account<'info, ScoringEngineAccount>,

    pub admin: Signer<'info>,
}

pub fn handler(ctx: Context<DeprecateScoringEngine>) -> Result<()> {
    require_keys_eq!(ctx.accounts.admin.key(), ctx.accounts.config.admin, OriError::Unauthorized);

    let now = Clock::get()?.unix_timestamp;
    let scoring_engine = &mut ctx.accounts.scoring_engine;
    scoring_engine.deprecated_at = now;

    emit!(ScoringEngineDeprecated {
        engine_id: scoring_engine.engine_id,
        deprecated_at: now,
    });

    Ok(())
}
