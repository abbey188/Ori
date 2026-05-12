# Ori Protocol Specification

Version: 0.2 draft
Date: 2026-05-02
Status: Core implemented on localnet and devnet; SDK foundation, reference scoring engine skeleton, adapter normalizers, read-only wallet scoring, and guarded demo lifecycle scripts implemented

Locked V1 implementation decisions:

- Build environment: WSL/Ubuntu.
- First milestone: Anchor protocol core.
- Authority model: Config PDA.
- V1 admin and scoring-engine authority operations should be controlled by multisig.
- Positive and negative outcomes: registered protocol authority only.
- Slashing: severity-based.
- Active credentials per context-bound nullifier: maximum 3.
- Deployment target: localnet first, devnet second, no mainnet for MVP.
- DAO governance is a V2 path.

Implementation runbooks:

- `LOCALNET_DEMO.md` captures the successful localnet setup, issuance, verification, outcome, and slash flow.
- `DEVNET_DEPLOY.md` defines the devnet deployment path and keeps mainnet explicitly out of scope for the MVP.

## 1. Purpose

Ori is an open Solana credential protocol for delegated agent reputation.

Parent wallets have on-chain history, capital, behavior, and social context. Agent wallets start cold. Ori lets a parent wallet delegate one global backing credential to an agent wallet so protocols can verify inherited trust, capability evidence, and public accountability without learning the parent wallet from public on-chain state.

The protocol goal is not to build a closed application. The goal is to define an open credential standard, a Solana program, a TypeScript SDK, and a reference scoring engine that other protocols can integrate.

## 2. Core Thesis

Agent registries identify agents. Ori tells protocols why an agent should be trusted.

Ori combines four ideas:

- Soulbound identity: the parent wallet is treated as an on-chain soul with persistent history.
- Anonymous credentials: the parent can back an agent without being publicly linked in normal operation.
- Accountable access control: credentials can be revoked, slashed, and bound to a context or mandate while protocols apply their own permission policy.
- On-chain credit risk scoring: delegated reputation is expressed as a risk-adjusted score, not a vague social reputation.
- Capability inference: one credential can carry trading, lending, governance, payment, treasury, NFT, read-only, and execution assessments inferred from wallet evidence.

The result is a delegated agent trust primitive:

```text
parent soul -> global agent credential -> capability report -> protocol access -> outcomes -> future reputation
```

## 2.1 Roles

`parent wallet`

The wallet whose history, capital, and accountability context back the delegated credential. The parent wallet is never stored in Ori account state in V1.

`agent wallet`

The public wallet that presents the Ori credential to protocols.

`scoring engine`

A registered engine version that produces OARS reports and issues credentials. Each scoring engine has an `algorithm_hash`, metadata hash, version, authority, and lifecycle timestamps.

`scoring engine authority`

The authority that signs scoring reports and issues credentials through a registered scoring engine. V1 should use a multisig-controlled authority for admin and scoring-engine operations. DAO control is the V2 governance path.

`verifying protocol`

A protocol that checks an Ori credential before allowing agent access, execution, or reputation-sensitive permissions.

`registered protocol`

A protocol that registers an Ori `ProtocolAccount` for a context. Registration is required for authoritative outcome and slash writes. Reading and verifying credentials remains permissionless.

`agent platform`

A product where users create or manage agents. Agent platforms can offer Ori during agent creation so users can privately back an agent with parent-wallet reputation. They do not need to become protocol authorities unless they also want to record outcomes or slashes.

`observer`

Any public indexer, wallet, explorer, or analytics user reading Ori state. Observers should not learn the parent wallet from Ori account data.

## 2.2 Integration Model

Agent platform flow:

```text
user creates agent
-> platform offers "Back this agent with Ori"
-> user connects parent wallet
-> platform creates or receives agent wallet
-> platform supplies context and mandate commitments
-> SDK derives context_hash, mandate_hash, authority_hash, and nullifier inputs
-> scoring engine evaluates parent wallet, Ori history, and capability evidence
-> one Ori credential is issued to the agent wallet
```

Verifier protocol flow:

```text
agent presents credential
-> protocol verifies agent match, context, status, tier, risk band, and counters
-> protocol optionally verifies disclosed OARS report, capability profile, and risk envelope
-> protocol maps Ori evidence into local permissions
-> protocol may record outcomes or slashes if registered
```

## 2.3 Authority Boundary

Ori is not the execution police.

Ori provides credential validity, inherited trust evidence, accountability counters, score tier, risk band, committed OARS report, optional SAS attestation, and deterministic risk-envelope recommendation.

The integrating protocol controls actual permissions, execution limits, approval thresholds, bonding or staking requirements, KYC or compliance requirements, and override decisions.

If an agent wants more execution bandwidth than the OARS risk envelope recommends, the protocol may allow it with stricter checks, require more disclosure, request a fresher credential, require a bond, or reject the request.

## 2.4 V1 Foundation Notes

- `mandate_hash` is the V1 commitment mechanism for agent policy. `MANDATE_SCHEMA.md` is forthcoming.
- The V1 on-chain field named `scope_hash` is treated by product docs and SDK reports as `context_hash`. It remains in the program for compatibility and for nullifier/protocol feedback boundaries.
- V1 scores the signing parent wallet only. Multi-wallet aggregation is a V1.5 enhancement.
- Data cost model remains open and should be addressed post-hackathon with provider input, including Dune SIM, Covalent/GoldRush, Solana RPC, and enrichment-provider pricing and rate limits.
- Post-deployment monitoring is the future intelligence-layer path for score drift, protocol feedback quality, and suspicious slash behavior. It is not built in V1.

## 3. Non-Goals For V1

V1 must stay buildable on Solana today.

Do not build in V1:

- Full SNARK anonymous credentials.
- Private agent wallets.
- Global soul tokens.
- On-chain machine learning.
- Confidential transfer dependency.
- Merkle revocation trees.
- Fully private data-provider queries.
- Permissionless negative slashing.

V1 must leave a clean path to these later without pretending they already exist.

## 4. Privacy Model

V1 privacy promise:

- Parent wallet is not stored in any Ori on-chain account.
- Parent wallet is hidden from verifying protocols during normal credential use.
- Parent wallet is hidden from public state by using commitments and context-bound nullifiers.
- Agent wallet is public.
- Score tier, risk band, credential status, and aggregate accountability counters are public.
- Scoring engine may see the parent wallet in standard mode.
- Data providers may see queried wallet addresses.
- Parent wallet is revealed if the parent signs a revocation transaction.

V1 must document this exactly. It must not claim full parent privacy from all parties.

V2 privacy path:

- Client-side feature generation.
- Confidential compute for scoring.
- ZK proof of score correctness.
- Anonymous credential verification.
- Private revocation or non-membership proofs.

## 5. OARS: Ori Agent Reputation Score

OARS is the reference scoring and policy methodology for Ori credentials.

The canonical methodology now lives in `OARS_METHODOLOGY.md`. This protocol spec defines what the on-chain program stores and enforces; the methodology document defines how a scoring engine should transform evidence into a credential report.

OARS does not answer only:

```text
Is this wallet reputable?
```

It answers:

```text
What can this parent wallet safely back this agent wallet to do, and under what risk limits?
```

### 5.1 Risk Envelope Model

OARS is not only a score. A score is hard for protocols to act on by itself.

The reference model is:

```text
OARS report -> score -> tier -> risk band -> confidence -> risk envelope
```

The on-chain program stores:

```text
score_tier
risk_band
score_commitment
status
counters
timestamps
scoring_engine
```

The full off-chain report contains exact score, confidence, feature breakdown, capability profile, data-source versions, penalties, and an advisory risk envelope.

### 5.2 Capability Profile Model

Ori V1 does not require separate credentials for trading, lending, governance, payments, or other domains. The scoring engine evaluates the parent wallet globally and writes capability assessments into the committed report.

Canonical capability domains:

```text
trading
lending
governance
payments
treasury
nft
read_only
execution
```

A protocol asks a policy question against the disclosed report:

```text
Can this credential support domain=lending, action=execute_small, value=$500?
```

The SDK answers from the capability profile plus the global risk envelope. The on-chain credential remains one credential for the agent wallet.

### 5.3 Feature Buckets

OARS v0 uses six normalized feature buckets:

```text
capital_depth
wallet_maturity
activity_consistency
protocol_quality
mandate_context
ori_accountability
```

`mandate_context` replaces hard scope-fit assumptions. Ori cannot assume it knows an agent's private policy or purpose. The scoring engine can only use mandate details when they are public, privately disclosed to the engine, or represented as commitments.

Mandate context feature score mapping:

```text
public_declared      -> 80-100
private_disclosed    -> 60-79
commitment_only      -> 40-59
missing_or_unstable  -> 0-39
```

Ori-history cold start:

```text
ori-history empty     -> ori_accountability = 50
confidence            -> fixed cold-start penalty
accountability state  -> clean
ori_history flag      -> cold_start = true
```

### 5.4 Score Tiers

```text
0 = Unbacked or high uncertainty     0-24
1 = Basic delegated trust           25-49
2 = Trusted delegated trust         50-74
3 = Prime delegated trust           75-100
```

### 5.5 Risk Bands

```text
0 = Low risk
1 = Medium risk
2 = High risk
3 = Critical risk
```

Score tier and risk band are separate. A wallet can have strong general reputation but still be high operational risk because the agent is new, the mandate is private, or accountability history is thin.

### 5.6 Confidence

Confidence is an off-chain report field in V1. It measures the strength and completeness of the evidence behind the score.

Missing data, sparse wallet history, private mandate context, conflicting adapters, and low Ori accountability should lower confidence even when the raw score is not low.

### 5.7 Canonical Action Classes

OARS V1 uses a shared action-class vocabulary:

```text
read             observe state, balances, positions, or metadata; no state change
quote            compute or request quotes; no execution authority
propose          create an unsigned or approval-required action proposal
rebalance_small  execute bounded scoped rebalances under protocol-defined limits
execute_small    execute scoped actions under protocol-defined small-action limits
execute_scoped   execute scoped actions under protocol-defined scoped limits
execute_full     protocol-defined high authority; not recommended by OARS V1 by default
```

OARS V1 can recommend up to `execute_scoped`. `execute_full` is included so protocols have a shared label for explicit overrides.

### 5.8 Risk Envelope Policy Table

Reference V1 default mapping:

```text
tier 0, any risk     -> no autonomous actions
tier 1, risk 0-1     -> read, quote, propose
tier 1, risk 2-3     -> read, quote
tier 2, risk 0       -> read, quote, propose, rebalance_small, execute_small
tier 2, risk 1       -> read, quote, propose, rebalance_small
tier 2, risk 2-3     -> read, quote, propose
tier 3, risk 0       -> read, quote, propose, rebalance_small, execute_small, execute_scoped
tier 3, risk 1       -> read, quote, propose, rebalance_small, execute_small
tier 3, risk 2       -> read, quote, propose, rebalance_small, human-approved execution only
tier 3, risk 3       -> read, quote
```

Protocols should treat freeze slashes as an immediate invalid credential, regardless of tier.

### 5.9 Lifecycle Weight Shift

Inherited reputation should solve cold start, not permanently shield bad agents.

OARS should shift from parent backing toward observed agent performance over time. The exact lifecycle weights are specified in `OARS_METHODOLOGY.md` and versioned by scoring-engine `algorithm_hash`.

## 6. Data Sources

The reference implementation should use adapter boundaries.

Reference adapters:

```text
DuneSimAdapter
HeliusAdapter
GoldRushAdapter
SolanaRpcAdapter
SolanaStakingSnapshotAdapter
OriHistoryAdapter
ProtocolFeedbackAdapter
```

Optional later adapters:

```text
AgentRegistryAdapter
StakingHistoryAdapter
GovernanceAdapter
DeFiProtocolAdapter
ConfidentialComputeAdapter
```

Dune SIM is the default V1 adapter for Solana wallet balances and raw transaction history. Helius enriches observed behavior with semantic transaction labels. GoldRush is useful for balance and portfolio evidence. Solana RPC is used for verification, fallback reads, and current stake-account snapshot evidence. Full staking lifecycle history, Realms governance vote history, and DeFi position lifecycle history are explicit future indexed adapters. The scoring engine must make the data-source list and `scoring_depth` explicit in every signed scoring report.

Reference protocol feedback weighting for the scoring engine:

```text
registered + context-matched   -> 1.0x
registered + context-mismatched -> 0.3x
unregistered                   -> 0.0x
slash feedback                 -> 3.0x ordinary outcome weight
```

Age decay formula:

```text
feedback_age_weight = max(0.5, 1.0 - 0.5 * age_days / 90)
```

Age decay is linear over 90 days to a `0.5x` floor. The off-chain scoring engine applies these weights when evaluating historical feedback.

## 7. On-Chain Accounts

### 7.1 CredentialAccount

Seeds:

```text
["credential", credential_id]
```

Fields:

```rust
pub struct CredentialAccount {
    pub credential_id: [u8; 32],
    pub agent_wallet: Pubkey,
    pub authority_hash: [u8; 32],
    pub scope_nullifier: [u8; 32],
    pub score_tier: u8,
    pub risk_band: u8,
    pub mandate_hash: [u8; 32],
    pub scope_hash: [u8; 32],
    pub score_commitment: [u8; 32],
    pub scoring_engine: Pubkey,
    pub issued_at: i64,
    pub expires_at: i64,
    pub status: u8,
    pub performance_count: u64,
    pub positive_count: u64,
    pub negative_count: u64,
    pub slash_count: u64,
    pub bump: u8,
}
```

`scope_hash` is the on-chain name for the V1 context hash. It should not be interpreted as a requirement to issue a separate credential for every capability domain.

Status values:

```text
0 = Active
1 = ParentRevoked
2 = ProtocolSlashed
3 = Expired
```

`Expired` can be derived from time, but the status value is useful for events and SDK UX.

### 7.2 ScoringEngineAccount

### 7.0 ConfigAccount

Seeds:

```text
["config"]
```

Fields:

```rust
pub struct ConfigAccount {
    pub admin: Pubkey,
    pub config_version: u64,
    pub max_active_credentials: u8,
    pub positive_outcomes_protocol_only: bool,
    pub bump: u8,
}
```

V1 uses `max_active_credentials = 3` and protocol-authority-only positive outcomes.

Seeds:

```text
["scoring_engine", engine_id]
```

Fields:

```rust
pub struct ScoringEngineAccount {
    pub engine_id: [u8; 32],
    pub authority: Pubkey,
    pub algorithm_hash: [u8; 32],
    pub metadata_uri_hash: [u8; 32],
    pub version: u8,
    pub deployed_at: i64,
    pub deprecated_at: i64,
    pub bump: u8,
}
```

V1 ships one official reference engine, but the standard must support multiple engines.

### 7.3 ProtocolAccount

Seeds:

```text
["protocol", protocol_id]
```

Fields:

```rust
pub struct ProtocolAccount {
    pub protocol_id: [u8; 32],
    pub authority: Pubkey,
    pub scope_hash: [u8; 32],
    pub name_hash: [u8; 32],
    pub is_active: bool,
    pub bump: u8,
}
```

`scope_hash` is the registered context hash. Protocols must register before they can record authoritative outcomes or slash credentials.

### 7.4 NullifierAccount

Seeds:

```text
["nullifier", scope_nullifier]
```

Fields:

```rust
pub struct NullifierAccount {
    pub scope_nullifier: [u8; 32],
    pub scope_hash: [u8; 32],
    pub credentials_active: u8,
    pub slash_count: u8,
    pub reputation_score: u8,
    pub last_updated: i64,
    pub bump: u8,
}
```

The nullifier is context-bound, not global. It should not let observers correlate a parent across all protocols.

### 7.5 ProtocolCredentialStats

Seeds:

```text
["protocol_stats", protocol_id, credential_id]
```

Fields:

```rust
pub struct ProtocolCredentialStats {
    pub credential_id: [u8; 32],
    pub protocol_id: [u8; 32],
    pub positive_count: u64,
    pub negative_count: u64,
    pub slash_count: u64,
    pub last_outcome_at: i64,
    pub bump: u8,
}
```

This avoids creating a new PDA for every outcome in V1 while still tracking useful accountability aggregates.

### 7.6 AuthorityReputationAccount

Seeds:

```text
["authority_rep", authority_hash]
```

Fields:

```rust
pub struct AuthorityReputationAccount {
    pub authority_hash: [u8; 32],
    pub total_credentials_issued: u64,
    pub active_credentials: u64,
    pub total_slashes: u64,
    pub severe_slashes: u64,
    pub warning_slashes: u64,
    pub risk_slashes: u64,
    pub positive_outcomes: u64,
    pub negative_outcomes: u64,
    pub authority_status: u8,
    pub first_credential_at: i64,
    pub last_updated: i64,
    pub bump: u8,
}
```

`authority_hash` is the private parent fingerprint. The parent public key is not stored. This account lets protocols see whether the anonymous backing authority behind an agent has cumulative slash history across all agents it has backed.

Authority status:

```text
0 clean
1 flagged
2 blacklisted
```

V1 behavior:

- Freeze slashes increment `severe_slashes`.
- One severe slash flags the authority.
- Three severe slashes blacklist the authority.
- Flagged authorities cannot issue credentials above tier 1.
- Blacklisted authorities cannot issue new credentials.
- `verifyCredential` surfaces `authority_status`; protocols decide whether to reject flagged authorities.

## 8. Instructions

### 8.1 register_scoring_engine

Registers a scoring engine version.

Authority:

```text
admin
```

Validations:

- Admin must sign.
- Engine ID must be unique.
- Algorithm hash must be non-zero.

### 8.2 deprecate_scoring_engine

Marks a scoring engine as deprecated.

Authority:

```text
admin
```

Deprecated engines cannot issue new credentials.

### 8.3 register_protocol

Registers a protocol that can later record authoritative negative outcomes or slashes.

Authority:

```text
protocol authority
```

### 8.4 issue_credential

Issues a delegated reputation credential to an agent wallet.

Authority:

```text
scoring engine authority
```

Validations:

- Scoring engine exists.
- Scoring engine is not deprecated.
- Issuer signer matches scoring engine authority.
- Score tier is 0-3.
- Risk band is 0-3.
- Expiry is 0 or future timestamp.
- Credential PDA is derived from credential ID.
- Context-bound active credential count must stay at or below 3.

State changes:

- Initializes CredentialAccount.
- Initializes or updates NullifierAccount.
- Increments context-bound active credential count.

### 8.5 verify_credential

Verifies an agent credential for protocol use.

Authority:

```text
permissionless
```

V1 design decision:

`verify_credential` should be non-throwing for normal invalid credential states. It should emit a result with booleans so protocols can consume a simple verifier interface.

Verification result:

```text
agent_match
not_revoked
not_expired
not_frozen
not_slashed
is_valid
score_tier
risk_band
performance_count
positive_count
negative_count
slash_count
```

Only malformed accounts or invalid PDA constraints should fail the transaction.

### 8.6 record_outcome

Records a credential outcome.

Authority:

```text
registered protocol authority
```

MVP rule:

- Positive and negative outcomes both require registered active protocol authority in V1.

State changes:

- Increments positive or negative counters.
- Updates ProtocolCredentialStats.
- Updates last outcome timestamp.
- Rejects if protocol context does not match credential context.

### 8.7 slash_credential

Records a severe protocol-level accountability event.

Authority:

```text
registered protocol authority
```

State changes:

- Increments credential slash count.
- Increments protocol stats slash count.
- Increments context-bound nullifier slash count.
- Severity 0 = warning: credential remains active, but `not_slashed=false`.
- Severity 1 = risk: credential remains active, but slash counters increase.
- Severity 2 = freeze: credential status becomes ProtocolSlashed, active nullifier count is decremented, and verification is invalid.
- Rejects if protocol context does not match credential context.

Slashing must not reveal the parent wallet.

### 8.8 revoke_credential

Lets the parent revoke a credential.

Authority:

```text
parent wallet
```

Validation:

```text
sha256(parent_pubkey) == credential.authority_hash
```

State changes:

- Sets status to ParentRevoked.
- Decrements active credential count.
- Emits revocation event.

Privacy note:

The parent wallet becomes visible in the revocation transaction. This is intentional hard accountability.

## 9. Cryptographic Commitments

Credential ID:

```text
credential_id = sha256(agent_pubkey || nonce || timestamp)
```

Authority hash:

```text
authority_hash = sha256(parent_pubkey)
```

Context-bound nullifier (`scope_nullifier` in V1 code):

```text
scope_nullifier = sha256(parent_pubkey || scope_hash || secret)
```

Score commitment:

```text
score_commitment = sha256(canonical_score_report || salt)
```

Mandate hash:

```text
mandate_hash = sha256(canonical_mandate_document_or_private_commitment)
```

V1 uses `mandate_hash` as the commitment mechanism for agent policy. `MANDATE_SCHEMA.md` is forthcoming.

Minimum V1 mandate commitment input should include:

```text
standard
version
mandate_context_mode
context_hash
allowed_action_classes
policy_commitment
created_at
```

Context hash:

```text
context_hash = sha256(canonical_context_descriptor)
```

V1 stores `context_hash` in the on-chain `scope_hash` field.

All JSON commitments must use canonical JSON serialization in the SDK.

## 10. Events

Required events:

```rust
CredentialIssued
CredentialVerified
CredentialRevoked
ProtocolRegistered
ScoringEngineRegistered
ScoringEngineDeprecated
OutcomeRecorded
CredentialSlashed
```

`CredentialVerified` must include:

```text
credential_id
agent_wallet
agent_match
not_revoked
not_expired
not_slashed
is_valid
score_tier
risk_band
performance_count
positive_count
negative_count
slash_count
```

## 11. SDK Surface

The TypeScript SDK should expose:

```typescript
class OriClient {
  registerScoringEngine(...)
  deprecateScoringEngine(...)
  registerProtocol(...)
  issueCredential(...)
  verifyCredential(...)
  recordOutcome(...)
  slashCredential(...)
  revokeCredential(...)
  fetchCredential(...)
  fetchProtocolStats(...)
  deriveCredentialId(...)
  deriveAuthorityHash(...)
  deriveContextHash(...)
  deriveScopeHash(...)
  deriveMandateHash(...)
  deriveContextNullifier(...)
  deriveScopeNullifier(...)
  deriveScoreCommitment(...)
  verifyScoreCommitment(...)
  deriveRiskEnvelope(scoreTier, riskBand, confidence, options)
  deriveCapabilityProfile(features, confidence, riskBand, penalties, overrides)
  evaluateCapabilityPolicy(report, policy)
  calculateOarsScore(features, penalties)
  deriveMandateContextScore(mandateContextMode)
  buildOarsReport(normalizedInputs)
  buildOarsCredential(normalizedInputsWithParentAndEngine)
  buildSasAttestation(report)
}
```

`buildSasAttestation(report)` is the canonical SDK function name because SAS is derived from an OARS report in V1. Higher-level apps may expose user-facing "issue SAS attestation" or "verify SAS attestation" commands, but those wrappers should call `buildSasAttestation` and normal report/credential verification helpers.

Use modern Solana client patterns for new code. If Anchor-generated clients require web3.js types, keep compatibility at the SDK boundary.

## 12. Reference Scoring Report

The scoring engine should produce a signed report. The `capability_profile` example is abbreviated; SDK-valid reports include every canonical capability domain:

```json
{
  "standard": "ori-oars-v0",
  "methodology_version": "0.1",
  "credential_model": "global_agent_backing",
  "credential_id": "base58-or-hex",
  "agent_wallet": "base58",
  "context_hash": "hex",
  "scope_hash": "hex",
  "mandate_hash": "hex",
  "score": 82,
  "score_tier": 3,
  "risk_band": 1,
  "confidence": 76,
  "features": {
    "capital_depth": 90,
    "wallet_maturity": 80,
    "activity_consistency": 75,
    "protocol_quality": 85,
    "mandate_context": 60,
    "ori_accountability": 72
  },
  "capability_profile": {
    "trading": {
      "score": 84,
      "confidence": 78,
      "risk_band": 1,
      "evidence": ["consistent_activity", "quality_protocol_interactions"],
      "limitations": ["private_mandate_context"],
      "recommended_action_classes": ["read", "quote", "propose", "rebalance_small", "execute_small"]
    },
    "lending": {
      "score": 72,
      "confidence": 76,
      "risk_band": 1,
      "evidence": ["durable_capital_depth", "mature_wallet_history"],
      "limitations": ["private_mandate_context"],
      "recommended_action_classes": ["read", "quote", "propose", "rebalance_small", "execute_small"]
    }
  },
  "tier_assignment": {
    "assigned_tier": 3,
    "score_range": "75-100",
    "primary_drivers": ["durable_capital", "mature_wallet", "positive_ori_history"],
    "limiting_factors": ["mandate_context_private"],
    "data_gaps": ["private_agent_policy_not_disclosed"],
    "next_tier_path": "Already at the highest OARS tier; maintain clean accountability and fresh credentials.",
    "confidence_note": "High wallet evidence, but mandate context is committed rather than public."
  },
  "risk_band_assignment": {
    "assigned_band": 1,
    "primary_risk_drivers": ["new_agent_wallet", "private_mandate_context"],
    "mitigating_factors": ["short_expiry", "protocol_simulation_required"],
    "policy_effect": "Execution allowed only inside a capped risk envelope."
  },
  "accountability_state": {
    "previous_state": "clean",
    "current_state": "watch",
    "transition_reason": ["new_agent_wallet", "private_mandate_context"],
    "transition_period_seconds": 2592000
  },
  "ori_history": {
    "cold_start": false,
    "positive_count": 14,
    "negative_count": 1,
    "slash_count": 1,
    "revocation_count": 1
  },
  "risk_penalties": {
    "total": 4,
    "items": [
      {
        "code": "private_mandate_context",
        "value": 2
      },
      {
        "code": "data_quality_gap",
        "value": 2
      }
    ]
  },
  "risk_envelope": {
    "allowed_action_classes": ["read", "quote", "propose", "rebalance_small", "execute_small", "execute_scoped"],
    "requires_protocol_simulation": true,
    "max_credential_age_seconds": 604800
  },
  "data_sources": [
    "goldrush",
    "solana-rpc",
    "ori-history"
  ],
  "algorithm_hash": "hex",
  "report_hash": "hex",
  "issued_at": 0,
  "expires_at": 0
}
```

The full report stays off-chain. The on-chain account stores only the tier, risk band, and commitment. `OARS_METHODOLOGY.md` is the canonical report schema for SDK implementation.

Cold-start report excerpt:

```json
{
  "features": {
    "ori_accountability": 50
  },
  "accountability_state": {
    "previous_state": "clean",
    "current_state": "clean",
    "transition_reason": ["ori_history_cold_start"],
    "transition_period_seconds": 0
  },
  "ori_history": {
    "cold_start": true,
    "positive_count": 0,
    "negative_count": 0,
    "slash_count": 0,
    "revocation_count": 0
  }
}
```

Optional SAS attestation at issuance:

```json
{
  "score_tier": 3,
  "risk_band": 1,
  "context_hash": "hex-32",
  "scope_hash": "hex-32",
  "credential_id": "hex-32"
}
```

SAS is an additive compact attestation for platforms, registries, and verifiers that need a small credential summary. It does not replace the OARS report or on-chain credential.

The reference scoring engine skeleton lives in the TypeScript SDK. It accepts normalized evidence inputs, applies the OARS V1 weighted formula, derives confidence, risk band, capability profile, accountability state, behavior profile, risk envelope, report commitment, SAS attestation, and program-ready `issueCredential` params. Dune SIM Solana balance/transaction, Helius semantic transaction labels, GoldRush balance, Solana RPC, Solana staking snapshot, and Ori-history adapter normalizers feed this normalized input layer rather than changing the scoring formula directly. The behavior profile classifies observed execution patterns such as `risky_execution` or `bot_or_searcher` without attributing intent, and now includes time-series activity buckets for `0_30d`, `31_180d`, `181_365d`, and `365d_plus`. Helius enriches this classification with transaction type, source, transfer/swap/NFT/payment labels, and transaction-error context. The report also includes `scoring_depth`, which marks time-series activity and staking snapshot coverage as live, partial, missing, or unavailable while keeping full staking lifecycle history, Realms governance history, and DeFi position lifecycle history as planned indexed adapters. The SDK can evaluate protocol capability questions against one global report. The `score:wallet` command collects live read-only evidence and builds an OARS report without signing or sending a transaction; `--summary` prints a compact operator view. The guarded demo scripts now cover setup, issuance, verification, outcome recording, slashing, and parent revocation. Verification fetches a credential account and simulates `verifyCredential` without submitting a transaction. Write scripts default to dry-run, are limited to localnet/devnet, use the configured Anchor wallet, simulate first, and require explicit operator confirmation before submission.

Mandates are typed before hashing:

```ts
interface AgentMandate {
  version: "v1";
  agent_wallet: string;
  purpose: string;
  authorized_domains: OarsCapabilityDomain[];
  authorized_action_classes: OarsActionClass[];
  valid_from: number;
  valid_until: number;
}
```

Agent compliance reports compare observed agent-wallet activity against this mandate and produce `clean`, `review`, `slash`, or `revoke` recommendations. These reports are the off-chain bridge between agent behavior monitoring and the on-chain accountability instructions (`record_outcome`, `slash_credential`, and revocation).

Credential presentations are compact signed JSON envelopes:

```ts
interface CredentialPresentation {
  standard: "ori-credential-presentation-v1";
  credential_id: string;
  agent_wallet: string;
  score_tier: number;
  risk_band: number;
  context_hash: string;
  scope_hash: string;
  issued_at: number;
  expires_at: number;
  verify_at: string;
  program_id: string;
  agent_signature: string;
}
```

The agent signs the canonical payload without `agent_signature`. Protocols verify the agent signature, confirm `verify_at` matches the credential PDA, fetch the on-chain credential, and then optionally request the full OARS report for deeper policy decisions.

The read-only REST wrapper exposes:

```text
GET  /v1/credential/:credentialId
GET  /v1/credential/:credentialId/authority
GET  /v1/authority/:authorityHash
GET  /v1/score?parent=:pubkey&agent=:pubkey
POST /v1/verify
POST /v1/presentation/verify
POST /v1/compliance
POST /v1/webhooks/register
```

The API does not sign or submit transactions. It wraps scoring, credential fetching, read-only credential verification, presentation verification, and read-only agent-compliance reporting for non-Solana-native backends. `/v1/verify` verifies from fetched account state by default and returns:

```ts
{
  is_valid: boolean;              // credential-level validity
  authority_acceptable: boolean;  // default policy rejects flagged/blacklisted authorities
  policy_valid: boolean;          // is_valid && authority_acceptable
  agent_match: boolean;
  not_expired: boolean;
  not_frozen: boolean;
  not_revoked: boolean;
  not_slashed: boolean;
  authority_reputation: {
    authority_status: 0 | 1 | 2;
    total_credentials_issued: string;
    total_slashes: string;
    severe_slashes: string;
  };
  permitted_action_classes: OarsActionClass[];
}
```

Callers may pass `{ "simulate": true }` to request a best-effort on-chain `verifyCredential` simulation, but the REST policy decision does not depend on simulation.

The webhook registration endpoint stores V1 JSON registry entries:

```ts
{
  protocolId: string;  // hex32
  webhookUrl: string; // https, localhost, or 127.0.0.1
  secret: string;     // HMAC key
}
```

The event indexer watches Ori program logs and dispatches signed webhook POSTs for `CredentialSlashed`, `AuthorityStatusChanged`, and `CredentialRevoked`. Webhook recipients verify `x-ori-signature` as `HMAC_SHA256(secret, timestamp + "." + body)` using the `x-ori-timestamp` header.

The repo includes `npm run demo:e2e -- --parent <pubkey>` as the operator MVP loop. It scores a parent, derives the agent identity, creates a devnet issuance plan, validates a signed demo presentation when it controls the demo agent signer, runs compliance against a conservative demo policy, and prints the final recommendation. It is read-only unless `--send` is passed. In `--send` mode it uses `ANCHOR_WALLET`, simulates `issueCredential`, requires typing `SEND`, submits on devnet/localnet, and then simulates `verifyCredential`.

OARS also emits product-layer reputation identifiers that are derived from the private parent context but do not expose the parent wallet identifier:

```ts
interface ParentReputationContext {
  privacy_level: "derived_only";
  capital_depth_band: "none" | "thin" | "moderate" | "meaningful" | "large";
  active_day_count: number;
  recent_transaction_count: number;
  recent_query_window: string;
  protocol_surface_count: number;
  protocol_exposure: string[];
  defi_roles: string[];
  behavior_archetype: OarsBehaviorArchetype;
  execution_quality: "clean" | "mixed" | "high_failure" | "unknown";
  sybil_risk: "low" | "medium" | "high" | "unknown";
  sybil_flags: string[];
  evidence_limitations: string[];
}

interface AgentReputationIdentity {
  identity_state: string;
  backing_quality: string;
  mandate_fit: string;
  behavior_state: string;
  sybil_risk: "low" | "medium" | "high" | "unknown";
  recommended_authority: OarsActionClass[];
  requires_simulation: boolean;
  escalation_path: string;
  privacy_boundary: "parent_derived_no_parent_identifier";
}
```

These identifiers let protocols reason about contextual reputation: who backs the agent in derived form, what the mandate permits, how the agent behaves, and whether those layers agree.

### Authority Reputation

Ori also maintains an on-chain reputation account for the backing authority fingerprint, not the parent public key:

```text
PDA: ["authority_rep", authority_hash]
```

This preserves parent privacy while making accountability cumulative across every agent backed by the same private authority.

```ts
interface AuthorityReputationAccount {
  authority_hash: bytes32;
  total_credentials_issued: u64;
  active_credentials: u64;
  total_slashes: u64;
  severe_slashes: u64;
  warning_slashes: u64;
  risk_slashes: u64;
  positive_outcomes: u64;
  negative_outcomes: u64;
  authority_status: 0 | 1 | 2; // clean, flagged, blacklisted
  first_credential_at: i64;
  last_updated: i64;
}
```

`issue_credential` initializes and updates this account. `slash_credential` increments cumulative slash counters and escalates authority status. `record_outcome` mirrors positive/negative outcomes. `revoke_credential` decrements active credential count. `verify_credential` emits the current authority status so protocols can reject agents backed by flagged or blacklisted authorities even when an individual credential looks new.

Authority status policy:

```text
CLEAN       -> normal issuance
FLAGGED     -> tier capped to 1
BLACKLISTED -> issuance blocked
```

This closes the accountability loop without revealing the parent wallet.

## 13. Demo Protocol

The demo must prove the protocol loop, not act as a consumer app.

Flow:

```text
1. Register OARS reference scoring engine.
2. Register demo protocol.
3. Score parent wallet.
4. Issue credential to agent wallet.
5. Verify credential from demo protocol.
6. Gate action by score tier and risk band.
7. Record positive outcome.
8. Record slash.
9. Issue a future global credential with a narrower capability profile due to slash history.
```

This demonstrates delegated trust, access control, accountability, and reputation feedback.

## 14. Test Plan

Program tests:

- Registers scoring engine.
- Rejects non-admin scoring engine registration.
- Deprecates scoring engine.
- Registers protocol.
- Issues credential from active scoring engine.
- Rejects deprecated scoring engine.
- Rejects invalid score tier.
- Rejects invalid risk band.
- Rejects expired credential issuance.
- Verifies active credential.
- Emits invalid result for wrong agent wallet.
- Emits invalid result for revoked credential.
- Emits invalid result for expired credential.
- Records positive outcome.
- Rejects unauthorized negative outcome.
- Slashes from registered protocol authority.
- Rejects slash from unauthorized account.
- Parent revokes by authority hash.
- Rejects revoke by non-parent.
- Prevents counter overflow.

Privacy invariant tests:

- Parent pubkey never appears in CredentialAccount.
- Parent pubkey never appears in NullifierAccount.
- Authority hash does not equal parent pubkey bytes.
- Context nullifier differs across contexts for the same parent.
- Slashing does not reveal parent.
- Revocation reveals parent only through signer, not stored state.

Scoring tests:

- Same inputs produce same OARS.
- Score is always 0-100.
- Tier is always 0-3.
- Risk band is always 0-3.
- Empty or low-signal wallet returns low tier.
- Slash history reduces future score.
- Private, missing, or unstable mandate context lowers confidence or narrows the risk envelope.
- Ori-history cold start initializes `ori_accountability = 50`, `cold_start = true`, and accountability state `clean`.
- Capability profile covers every canonical domain and supports protocol policy evaluation from one global report.
- Protocol feedback weights follow the registered/context/age/severity formula.
- Optional SAS attestations can be derived without disclosing the full report.

## 15. Build Phases

Phase 0: Repository and toolchain

- Anchor workspace.
- Rust, Solana CLI, Anchor, Node.
- Program skeleton.

Phase 1: Standard docs

- This spec.
- OARS methodology.
- README positioning.
- ORI integration guide.

Phase 2: Core accounts

- CredentialAccount.
- ScoringEngineAccount.
- ProtocolAccount.
- NullifierAccount.
- ProtocolCredentialStats.

Phase 3: Registry instructions

- register_scoring_engine.
- deprecate_scoring_engine.
- register_protocol.

Phase 4: Credential lifecycle

- issue_credential.
- verify_credential.
- revoke_credential.

Phase 5: Accountability

- record_outcome.
- slash_credential.

Phase 6: SDK

- Derivation helpers.
- Client methods.
- Verification helpers.
- OARS report canonicalization and commitment helpers.
- Risk envelope helpers.
- Read-only wallet scoring command.

Phase 7: OARS reference engine

- Deterministic score formula.
- Dune SIM adapter.
- GoldRush adapter.
- Solana RPC adapter.
- Ori history adapter.
- Live wallet evidence collection.
- Signed OARS reports.

Phase 8: Demo protocol

- Minimal protocol integration.
- Gated action.
- Outcome and slash feedback.

Phase 9: Security and release

- Privacy invariant suite.
- Anchor tests.
- SDK tests.
- Devnet deployment.
- Open-source docs.

## 16. Dispute Mechanism V1

V1 disputes are admin/multisig mediated.

If a protocol records a false slash or false negative outcome, the affected parent, agent, platform, or protocol can submit an off-chain dispute request with:

- Credential ID.
- Protocol ID.
- Transaction signature.
- Outcome or slash being disputed.
- Evidence for why the feedback is false or abusive.

The V1 admin/multisig reviews the request and may publish a corrective scoring-engine update or rollback marker in the Ori history adapter. The current V1 on-chain program does not include mutable event deletion, so dispute handling is reflected in future scoring and public documentation rather than rewriting historical chain data. DAO-governed disputes are V2.

## 17. Versioning

The OARS methodology is versioned independently from the on-chain program.

Changes requiring a new `algorithm_hash` and new scoring engine registration:

- Feature definitions.
- Feature weights.
- Penalty rules.
- Risk envelope mappings.
- Protocol feedback weights.
- Data adapter versions.
- Mandate context mapping.
- Accountability state transition rules.

Non-breaking copy edits, examples, and integration guide clarifications do not require a new scoring engine registration.

## 18. Open Questions

These must be decided before mainnet:

- Which provider mix gives OARS v0 the best Solana history coverage, cost, and reliability on mainnet?
- What minimum scoring report should be public for auditability without weakening privacy?
- How should Ori interoperate with agent registry standards?
- What is the sustainable data cost model for scoring at scale?

## 19. Mainnet Readiness Bar

Ori should not deploy to mainnet until:

- Full localnet test suite passes.
- Devnet deployment is stable.
- SDK can verify credentials without custom glue.
- Protocol integration example is working.
- Scoring engine produces deterministic signed reports.
- Privacy model is documented in README and code.
- All authority keys are managed through multisig.
- No private keys or keypair JSON files are committed.
- External audit or serious review is completed for credential, revoke, and slash logic.
