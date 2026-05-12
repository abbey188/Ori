use anchor_lang::prelude::*;

use crate::constants::{CONFIG_SEED, SCORING_ENGINE_SEED};
use crate::errors::OriError;
use crate::events::ScoringEngineRegistered;
use crate::state::{ConfigAccount, ScoringEngineAccount};

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct RegisterScoringEngineParams {
    pub engine_id: [u8; 32],
    pub authority: Pubkey,
    pub algorithm_hash: [u8; 32],
    pub metadata_uri_hash: [u8; 32],
    pub version: u8,
}

#[derive(Accounts)]
#[instruction(params: RegisterScoringEngineParams)]
pub struct RegisterScoringEngine<'info> {
    #[account(
        seeds = [CONFIG_SEED],
        bump = config.bump
    )]
    pub config: Account<'info, ConfigAccount>,

    #[account(
        init,
        payer = payer,
        space = ScoringEngineAccount::SPACE,
        seeds = [SCORING_ENGINE_SEED, params.engine_id.as_ref()],
        bump
    )]
    pub scoring_engine: Account<'info, ScoringEngineAccount>,

    pub admin: Signer<'info>,

    #[account(mut)]
    pub payer: Signer<'info>,

    pub system_program: Program<'info, System>,
}

pub fn handler(ctx: Context<RegisterScoringEngine>, params: RegisterScoringEngineParams) -> Result<()> {
    require_keys_eq!(ctx.accounts.admin.key(), ctx.accounts.config.admin, OriError::Unauthorized);
    require!(params.engine_id != [0u8; 32], OriError::InvalidZeroHash);
    require!(params.algorithm_hash != [0u8; 32], OriError::InvalidZeroHash);
    require!(params.authority != Pubkey::default(), OriError::Unauthorized);

    let now = Clock::get()?.unix_timestamp;
    let scoring_engine = &mut ctx.accounts.scoring_engine;
    scoring_engine.engine_id = params.engine_id;
    scoring_engine.authority = params.authority;
    scoring_engine.algorithm_hash = params.algorithm_hash;
    scoring_engine.metadata_uri_hash = params.metadata_uri_hash;
    scoring_engine.version = params.version;
    scoring_engine.deployed_at = now;
    scoring_engine.deprecated_at = 0;
    scoring_engine.bump = ctx.bumps.scoring_engine;

    emit!(ScoringEngineRegistered {
        engine_id: params.engine_id,
        authority: params.authority,
        version: params.version,
        deployed_at: now,
    });

    Ok(())
}
