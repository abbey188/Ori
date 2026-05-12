use anchor_lang::prelude::*;

use crate::constants::{CONFIG_SEED, PROTOCOL_SEED};
use crate::errors::OriError;
use crate::events::ProtocolActiveSet;
use crate::state::{ConfigAccount, ProtocolAccount};

#[derive(Accounts)]
pub struct SetProtocolActive<'info> {
    #[account(
        seeds = [CONFIG_SEED],
        bump = config.bump
    )]
    pub config: Account<'info, ConfigAccount>,

    #[account(
        mut,
        seeds = [PROTOCOL_SEED, protocol.protocol_id.as_ref()],
        bump = protocol.bump
    )]
    pub protocol: Account<'info, ProtocolAccount>,

    pub authority: Signer<'info>,
}

pub fn handler(ctx: Context<SetProtocolActive>, is_active: bool) -> Result<()> {
    let signer = ctx.accounts.authority.key();
    require!(
        signer == ctx.accounts.protocol.authority || signer == ctx.accounts.config.admin,
        OriError::Unauthorized
    );

    let protocol = &mut ctx.accounts.protocol;
    protocol.is_active = is_active;

    emit!(ProtocolActiveSet {
        protocol_id: protocol.protocol_id,
        is_active,
    });

    Ok(())
}
