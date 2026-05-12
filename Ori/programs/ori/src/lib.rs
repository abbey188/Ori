use anchor_lang::prelude::*;

pub mod constants;
pub mod errors;
pub mod events;
pub mod instructions;
pub mod state;

use instructions::*;

declare_id!("BEP9KGF6vYMB1LwGymsPZSYtkEXDU15NHUjAb9HMvPF3");

#[program]
pub mod ori {
    use super::*;

    pub fn initialize_config(ctx: Context<InitializeConfig>, max_active_credentials: u8) -> Result<()> {
        instructions::initialize_config::handler(ctx, max_active_credentials)
    }

    pub fn update_config_admin(ctx: Context<UpdateConfigAdmin>, new_admin: Pubkey) -> Result<()> {
        instructions::update_config_admin::handler(ctx, new_admin)
    }

    pub fn register_scoring_engine(
        ctx: Context<RegisterScoringEngine>,
        params: RegisterScoringEngineParams,
    ) -> Result<()> {
        instructions::register_scoring_engine::handler(ctx, params)
    }

    pub fn deprecate_scoring_engine(ctx: Context<DeprecateScoringEngine>) -> Result<()> {
        instructions::deprecate_scoring_engine::handler(ctx)
    }

    pub fn register_protocol(ctx: Context<RegisterProtocol>, params: RegisterProtocolParams) -> Result<()> {
        instructions::register_protocol::handler(ctx, params)
    }

    pub fn set_protocol_active(ctx: Context<SetProtocolActive>, is_active: bool) -> Result<()> {
        instructions::set_protocol_active::handler(ctx, is_active)
    }

    pub fn issue_credential(ctx: Context<IssueCredential>, params: IssueCredentialParams) -> Result<()> {
        instructions::issue_credential::handler(ctx, params)
    }

    pub fn verify_credential(ctx: Context<VerifyCredential>, params: VerifyCredentialParams) -> Result<()> {
        instructions::verify_credential::handler(ctx, params)
    }

    pub fn record_outcome(ctx: Context<RecordOutcome>, params: RecordOutcomeParams) -> Result<()> {
        instructions::record_outcome::handler(ctx, params)
    }

    pub fn slash_credential(ctx: Context<SlashCredential>, params: SlashCredentialParams) -> Result<()> {
        instructions::slash_credential::handler(ctx, params)
    }

    pub fn revoke_credential(ctx: Context<RevokeCredential>, params: RevokeCredentialParams) -> Result<()> {
        instructions::revoke_credential::handler(ctx, params)
    }
}
