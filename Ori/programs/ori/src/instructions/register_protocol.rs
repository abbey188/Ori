use anchor_lang::prelude::*;

use crate::constants::PROTOCOL_SEED;
use crate::errors::OriError;
use crate::events::ProtocolRegistered;
use crate::state::ProtocolAccount;

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct RegisterProtocolParams {
    pub protocol_id: [u8; 32],
    pub scope_hash: [u8; 32],
    pub name_hash: [u8; 32],
}

#[derive(Accounts)]
#[instruction(params: RegisterProtocolParams)]
pub struct RegisterProtocol<'info> {
    #[account(
        init,
        payer = authority,
        space = ProtocolAccount::SPACE,
        seeds = [PROTOCOL_SEED, params.protocol_id.as_ref()],
        bump
    )]
    pub protocol: Account<'info, ProtocolAccount>,

    #[account(mut)]
    pub authority: Signer<'info>,

    pub system_program: Program<'info, System>,
}

pub fn handler(ctx: Context<RegisterProtocol>, params: RegisterProtocolParams) -> Result<()> {
    require!(params.protocol_id != [0u8; 32], OriError::InvalidZeroHash);
    require!(params.scope_hash != [0u8; 32], OriError::InvalidZeroHash);

    let protocol = &mut ctx.accounts.protocol;
    protocol.protocol_id = params.protocol_id;
    protocol.authority = ctx.accounts.authority.key();
    protocol.scope_hash = params.scope_hash;
    protocol.name_hash = params.name_hash;
    protocol.is_active = true;
    protocol.bump = ctx.bumps.protocol;

    emit!(ProtocolRegistered {
        protocol_id: params.protocol_id,
        authority: protocol.authority,
        scope_hash: params.scope_hash,
    });

    Ok(())
}
