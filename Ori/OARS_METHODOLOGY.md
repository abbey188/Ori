# OARS Methodology

Version: 0.1 draft
Date: 2026-05-01
Status: Methodology target for Ori V1

## 1. Purpose

OARS is the Ori Agent Reputation Score methodology.

It is the reference scoring and policy model for issuing Ori credentials to agent wallets. OARS is not meant to be a generic wallet leaderboard, a social status score, or a financial credit rating. It answers a narrower protocol question:

```text
What can this parent wallet safely back this agent wallet to do, and under what risk limits?
```

Ori should be positioned as a delegated reputation and credential standard. OARS gives that standard an institutional-grade methodology: explicit inputs, deterministic outputs, versioned policy, public accountability, and privacy-aware commitments.

## 2. Core Design

OARS is not only a score.

The score is useful for ranking, but protocols need actionable constraints. OARS therefore produces a risk envelope:

```text
OARS report -> score -> tier -> risk band -> confidence -> risk envelope
```

The risk envelope is the part that makes the model useful. It recommends action classes and safety controls for delegated access. It does not assign dollar limits; protocols derive value limits from their own capital, market, and risk policies.

OARS V1 issues one global agent-backing credential. Capability evidence lives in the off-chain report, not in separate trading, lending, governance, or payment credentials. A protocol should be able to inspect the same credential and ask whether the backing evidence supports its own action policy.

Example:

```json
{
  "score": 82,
  "score_tier": 3,
  "risk_band": 1,
  "confidence": 76,
  "risk_envelope": {
    "allowed_action_classes": ["read", "quote", "rebalance_small"],
    "requires_protocol_simulation": true,
    "max_credential_age_seconds": 604800
  }
}
```

The Solana program stores only compact public state:

```text
score_tier
risk_band
score_commitment
status
counters
timestamps
scoring_engine
```

The full scoring report stays off-chain and is committed on-chain through `score_commitment`.

## 3. Claims And Non-Claims

OARS claims:

- A credential was issued by a registered scoring engine.
- The engine used a versioned methodology.
- The agent wallet was granted a global backing credential.
- The credential maps to a tier and risk band.
- The report includes capability-specific assessments inferred from parent-wallet behavior.
- The credential can accumulate public accountability counters.
- A full off-chain report can be verified against the on-chain commitment if disclosed.

OARS does not claim:

- The parent wallet is private from the scoring engine in V1.
- The score predicts all future agent behavior.
- The score is suitable for regulated lending or insurance decisions.
- Higher score means unlimited autonomy.
- A strong parent wallet permanently shields a bad agent.
- On-chain data alone proves real-world identity.

## 4. Roles

`parent wallet`

The wallet whose history, capital, and accountability context back the delegated credential. The parent is never stored in Ori account state in V1.

`agent wallet`

The public wallet that presents the Ori credential to protocols.

`scoring engine`

A registered authority that produces OARS reports and issues credentials. Each scoring engine has an `algorithm_hash`, metadata hash, version, authority, and lifecycle timestamps.

`verifying protocol`

A registered or unregistered protocol that checks a credential before allowing an agent action. In V1, only a registered protocol authority can record authoritative outcomes and slashes for its context.

`observer`

Any public indexer, wallet, explorer, or analytics user reading Ori state. Observers should not learn the parent wallet from Ori account data.

`agent platform`

A product where users create or manage agents. Agent platforms can offer Ori as an option during agent creation:

```text
Back this agent with private parent-wallet reputation.
```

The platform helps create the agent wallet, context commitment, mandate commitment, and credential request. It does not need to become a protocol authority unless it wants to record outcomes or slashes.

`registered protocol`

A protocol that registers an Ori `ProtocolAccount` for a context. Registration is only required for authoritative outcome and slash writes. Reading and verifying credentials remains permissionless.

`scoring engine authority`

The authority that signs scoring reports and issues credentials through a registered scoring engine. V1 should use a multisig-controlled authority for admin and scoring-engine operations. DAO control is the V2 governance path.

## 4.1 Context And Mandate Commitments

OARS uses `context_hash` and `mandate_hash` to bind a credential without forcing public disclosure.

`context_hash` identifies the integration surface, replay boundary, or evaluation context:

```text
context_hash = sha256(canonical_context_descriptor)
```

Examples:

```text
hash("kamino:agent-access:v1")
hash("dao-treasury:agent-access:v1")
hash("payments:agent-access:v1")
hash(private context document)
```

The V1 on-chain program stores this value in the existing `scope_hash` field for compatibility with the implemented account model. Product-facing integrations should treat it as a context binding, not as a requirement to mint separate credentials for trading, lending, payments, or governance.

`mandate_hash` commits to the agent mandate or policy:

```text
mandate_hash = sha256(canonical_mandate_document_or_private_commitment)
```

Ori does not need to know the full mandate to issue an on-chain credential. If mandate details are hidden from the scoring engine, OARS must lower confidence or narrow the risk envelope. If the mandate is disclosed privately to the scoring engine, the public report can still reveal only commitments and explanations.

V1 uses `mandate_hash` as the commitment mechanism. A dedicated `MANDATE_SCHEMA.md` will define the canonical mandate document format before the reference scoring engine becomes production-facing.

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

## 4.2 Integration Boundary

OARS produces deterministic inherited-trust evidence and an advisory risk envelope. It does not grant protocol permissions by itself.

Ori provides:

```text
valid credential state
score tier
risk band
confidence
accountability state
capability profile
report commitment
risk-envelope recommendation
```

The integrating protocol decides:

```text
minimum accepted tier
maximum accepted risk band
whether a disclosed report is required
whether to accept or override the envelope
execution limits
approval rules
bonding, KYC, or compliance rules
```

If an agent requests more bandwidth than the OARS envelope recommends, the protocol may allow it with additional controls. Ori's role is to make that decision better informed and auditable, not to police all agent execution.

## 4.3 Credential Model

OARS V1 uses one global agent-backing credential plus a capability-aware report.

User flow:

```text
Back this agent with Ori
-> parent wallet approves once
-> OARS evaluates the parent wallet globally
-> agent receives one credential
-> protocols evaluate the report against their own policy
```

Protocols should not require separate Ori credentials for trading, lending, governance, payments, or other domains. The report includes a capability profile so each protocol can ask:

```text
Does this global backing evidence support the action this agent is requesting here?
```

The low-level `scope_hash`/`context_hash` remains useful for replay boundaries, nullifier separation, and registered protocol feedback authorization. It is not the primary product primitive.

## 5. Output Model

OARS V1 produces fourteen main outputs.

```text
credential_model    global_agent_backing
context_hash        32-byte context commitment, stored as scope_hash on-chain in V1
score                0-100, off-chain
score_tier           0-3, stored on-chain
risk_band            0-3, stored on-chain
confidence           0-100, off-chain
capability_profile   off-chain domain assessments for protocol policy checks
risk_envelope        structured off-chain policy object
score_commitment     32-byte on-chain commitment
report_signature     scoring-engine signature over canonical report
tier_assignment      off-chain explanation for tier decision
risk_band_assignment off-chain explanation for risk-band decision
accountability_state off-chain Markov-style accountability state
ori_history          off-chain Ori history summary, including cold_start flag
```

### 5.1 Score

The score is a bounded numeric signal:

```text
0 = no usable support
100 = strongest support under this methodology version
```

The score is not stored on-chain in V1. The program stores tier and risk band so protocols get a small, stable verification surface without exposing the full report.

### 5.2 Score Tiers

```text
0 = Unbacked or high uncertainty     0-24
1 = Basic delegated trust           25-49
2 = Trusted delegated trust         50-74
3 = Prime delegated trust           75-100
```

Tiers are coarse by design. Protocols should not make fine-grained decisions from a hidden exact score unless the report is disclosed.

Every OARS report must explain why the tier was assigned.

Required explanation fields:

```json
{
  "assigned_tier": 3,
  "score_range": "75-100",
  "primary_drivers": ["durable_capital", "mature_wallet", "positive_ori_history"],
  "limiting_factors": ["mandate_context_private"],
  "data_gaps": ["private_agent_policy_not_disclosed"],
  "confidence_note": "High wallet evidence, but mandate context is committed rather than disclosed."
}
```

Tier assignment should be based on the score range plus explicit reasons. A builder reading a disclosed report should be able to understand why the credential landed in tier 1 rather than tier 2.

### 5.3 Risk Bands

```text
0 = Low risk
1 = Medium risk
2 = High risk
3 = Critical risk
```

Risk band and tier are intentionally separate.

A wallet can have strong backing but high operational risk. For example, a mature DeFi wallet may have strong capital and history, while the agent credential still receives a higher risk band because the mandate is private, the credential is new, or accountability history is weak.

Every OARS report must explain why the risk band was assigned.

Required explanation fields:

```json
{
  "assigned_band": 1,
  "primary_risk_drivers": ["new_agent_wallet", "private_mandate_context"],
  "mitigating_factors": ["strong_parent_history", "short_expiry", "simulation_required"],
  "policy_effect": "Execution allowed only within a capped risk envelope."
}
```

Risk-band explanation matters because risk bands drive the operational policy surface. A high score with risk band 2 should be legible to protocols.

### 5.4 Confidence

Confidence measures how much evidence supports the score.

```text
0-24   very low confidence
25-49  low confidence
50-74  usable confidence
75-100 high confidence
```

Confidence should decrease when:

- The wallet has sparse history.
- Data providers disagree.
- Recent activity dominates older history.
- The mandate is private or not disclosed to the scoring engine.
- The score depends heavily on missing adapters.
- The parent has limited Ori accountability history.

Confidence is off-chain in V1 but included in the committed report.

### 5.5 Capability Profile

The capability profile is the bridge between global wallet evidence and protocol-specific decisions.

OARS V1 derives capability assessments from the same global feature set, penalties, confidence, and risk band. The user does not need to request a separate lending credential, trading credential, governance credential, or payment credential. A protocol evaluates the relevant capability entry from the disclosed report.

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

Each domain assessment has:

```json
{
  "score": 82,
  "confidence": 79,
  "risk_band": 1,
  "evidence": ["durable_capital_depth", "quality_protocol_interactions"],
  "limitations": ["private_mandate_context"],
  "recommended_action_classes": ["read", "quote", "propose", "rebalance_small", "execute_small"]
}
```

Capability scores are not identity labels. They are policy evidence. For example, a parent wallet may have a strong trading capability score and a weaker lending capability score if the wallet has durable DEX and portfolio behavior but liquidation events or limited borrowing history.

### 5.6 Risk Envelope

The risk envelope converts score outputs into capability recommendations. It intentionally avoids static dollar caps because those caps are protocol-owned and must be tied to actual parent capital, available liquidity, market conditions, and integration-specific controls.

Ori separates the scored report from product-layer reputation identifiers. The report remains a compact credential artifact. Product APIs can additionally return derived identifiers such as `parent_reputation_context`, `sybil_risk_flags`, and `agent_reputation_identity`. These expose useful public-history inferences such as capital depth band, protocol exposure, DeFi roles, execution quality, and gaming-risk flags without exposing the parent wallet address or raw parent transaction history by default.

The purpose is not to label a parent wallet as good or bad. The purpose is to say what kind of backing the parent can responsibly provide, whether the mandate fits that backing, and whether the agent's observed behavior stays inside that declared scope.

On-chain accountability is tracked through `AuthorityReputationAccount`, derived from `authority_hash`. This account accumulates credentials issued, active credentials, outcomes, slashes, severe slashes, and authority status across all agents backed by the same private parent fingerprint. A frozen/slashed agent therefore dirties the backing authority, not only the disposable agent wallet. New agents from flagged authorities are tier-capped, and blacklisted authorities cannot issue new credentials.

Required fields:

```json
{
  "allowed_action_classes": [],
  "requires_protocol_simulation": true,
  "max_credential_age_seconds": 0
}
```

Optional fields:

```json
{
  "max_daily_actions": 0,
  "blocked_action_classes": [],
  "requires_fresh_verification": true,
  "monitoring_level": "standard"
}
```

The risk envelope is advisory for V1. Verifying protocols decide how strictly to enforce it. The demo protocol should enforce it strictly to show the intended integration pattern.

Canonical action classes:

```text
read             observe state, balances, positions, or metadata; no state change
quote            compute or request quotes; no execution authority
propose          create an unsigned or approval-required action proposal
rebalance_small  execute bounded scoped rebalances under protocol-defined limits
execute_small    execute scoped actions under protocol-defined small-action limits
execute_scoped   execute scoped actions under protocol-defined scoped limits
execute_full     protocol-defined high authority; not recommended by OARS V1 by default
```

OARS V1 can recommend up to `execute_scoped`. `execute_full` is included in the vocabulary so protocols have a shared label for explicit overrides, but it should require protocol-side controls such as human approval, multisig, KYC, bonding, or a separate permission system.

### 5.7 Risk Envelope Derivation

The risk envelope must be deterministic. It is a recommendation, not a permission grant.

V1 derives action classes and simulation requirements from `score_tier`, `risk_band`, `confidence`, accountability state, mandate context, and protocol action policy. Protocols can use the same report to derive their own value limits, but those limits are not part of the OARS risk envelope.

Reference tier base limits:

```text
tier 0 -> $0
tier 1 -> $250
tier 2 -> $2,500
tier 3 -> $10,000
```

Reference multipliers:

```text
risk band 0 -> 1.00
risk band 1 -> 0.50
risk band 2 -> 0.10
risk band 3 -> 0.00
```

```text
confidence 75-100 -> 1.00
confidence 50-74  -> 0.50
confidence 25-49  -> 0.25
confidence 0-24   -> 0.00
```

```text
accountability clean       -> 1.00
accountability watch       -> 0.50
accountability constrained -> 0.10
accountability recovery    -> 0.25
accountability frozen      -> 0.00
```

```text
mandate public_declared     -> 1.00
mandate private_disclosed   -> 0.75
mandate commitment_only     -> 0.50
mandate missing_or_unstable -> 0.10
```

Protocol policy is applied after the OARS recommendation. A protocol can cap lower, require stricter approval, require a bond, request more disclosure, or allow higher bandwidth using its own controls.

Example:

```text
tier 2 base limit:          $2,500
risk band 1:                0.50
confidence 74:              0.50
accountability watch:       0.50
private mandate disclosed:  0.75

max_action_value = 2500 * 0.50 * 0.50 * 0.50 * 0.75
                 = $234.375
rounded down     = $200
```

The report should explain this derivation so a protocol can decide whether to accept, tighten, or override the envelope.

### 5.8 SAS Attestation

OARS may emit an optional SAS attestation at credential issuance. This is additive and does not change the account model.

Minimum SAS attestation:

```json
{
  "score_tier": 3,
  "risk_band": 1,
  "context_hash": "hex-32",
  "scope_hash": "hex-32",
  "credential_id": "hex-32"
}
```

The SAS attestation is a small integration plug for agent platforms, registries, and verifier protocols that need a compact credential summary without the full OARS report. The full OARS report and on-chain credential remain the source of truth.

## 6. Feature Buckets

OARS V1 uses six feature buckets.

```text
capital_depth
wallet_maturity
activity_consistency
protocol_quality
mandate_context
ori_accountability
```

Every bucket is normalized to `0-100`.

### 6.1 capital_depth

Measures whether the parent wallet has enough liquid and durable capital to support the requested agent capability and risk envelope.

Signals:

- Native SOL balance.
- Stablecoin balance.
- Portfolio value.
- Liquid asset depth.
- Asset diversity.
- Duration of capital held.

Do not over-weight short-lived deposits. Flashy temporary balances should contribute less than durable capital.

### 6.2 wallet_maturity

Measures persistence and history depth.

Signals:

- Wallet age.
- Active days.
- Transaction count.
- Long-lived balances.
- Long-lived positions.
- Prior recovery from volatile periods.

Maturity should reduce cold-start uncertainty, not reward spam.

### 6.3 activity_consistency

Measures whether behavior is coherent and sustained.

Signals:

- Regular non-spam usage.
- Stable transaction cadence.
- Repeated meaningful interactions.
- Absence of obvious farm-and-discard behavior.
- Lower churn between unrelated low-signal protocols.

Consistency is a quality filter. It should penalize wallets that look active only because of automated farming.

### 6.4 protocol_quality

Measures the quality of protocols and assets the parent wallet has used.

Signals:

- Interaction with credible Solana protocols.
- Governance participation.
- Staking, lending, vault, or LP behavior.
- Use of battle-tested token programs.
- Lower weight for low-signal token churn.
- Penalty for exploit-linked or suspicious contracts.

Protocol quality must be versioned because protocol reputation changes over time.

### 6.5 mandate_context

Measures how much mandate context was available to the scoring engine and how well that context can be bound to the credential.

This is not a claim that Ori always knows what the agent is being created for. Ori is not necessarily the agent deployer, and the agent's detailed policy may be private.

The on-chain program only sees:

```text
context_hash stored as scope_hash in V1
mandate_hash
```

These hashes bind a credential to a context and mandate commitment. They do not reveal the underlying policy.

The scoring engine may receive one of three mandate modes:

```text
public_declared     mandate details are disclosed in the report
private_disclosed   mandate details are disclosed privately to the scoring engine
commitment_only     only context_hash and mandate_hash are available
missing_or_unstable mandate context is absent, unstable, or unverifiable
```

`mandate_context` scores evidence quality, not guessed purpose.

Examples:

```text
public trading mandate with verifiable policy       -> higher context
private mandate disclosed to scoring engine         -> medium/high context, lower public explainability
commitment-only mandate hash                        -> neutral context, lower confidence
missing or changing mandate commitment              -> lower context
```

Reference feature score mapping:

```text
public_declared   -> 80-100
private_disclosed -> 60-79
commitment_only   -> 40-59
missing_or_unstable -> 0-39
```

If the mandate is private or commitment-only, OARS should not pretend to know how well the agent policy fits the parent's history. It should lower confidence, narrow the risk envelope, or add a risk-band driver such as `private_mandate_context`.

Optional capability profiles:

```text
trading agent       -> trading, DEX, risk-management history
DAO agent           -> governance, multisig, treasury history
payment agent       -> stablecoin, commerce, payment history
data/API agent      -> service payments and API-consumption history
portfolio agent     -> vault, rebalancing, lending, LP history
```

These profiles are only used when disclosed. They are not assumed from the existence of an agent credential.

### 6.6 ori_accountability

Measures prior Ori-specific behavior.

Signals:

- Positive outcomes.
- Negative outcomes.
- Slash count.
- Severity of slashes.
- Parent revocation patterns.
- Credential churn.
- Context-bound nullifier reputation.
- Protocol-weighted feedback.

Ori accountability should grow more important as the protocol matures.

Cold-start behavior:

```text
ori-history empty        -> ori_accountability = 50
confidence adjustment    -> subtract fixed cold-start confidence penalty
accountability state     -> clean
slash/outcome counters   -> zero
ori_history flag         -> cold_start = true
```

The default `50` is neutral, not positive. It prevents new users from being treated as slashed or guilty while still reducing confidence because there is no Ori-native evidence yet.

## 7. Penalties

Risk penalties are applied after the weighted base score.

Penalty categories:

```text
liquidation_events
bad_debt_or_insolvency_exposure
exploit_linked_interactions
high_risk_protocol_concentration
credential_churn
revocation_churn
declared_mandate_mismatch
private_or_missing_mandate_context
recent_negative_outcomes
slash_history
data_quality_gap
```

Penalties should be bounded, deterministic, and visible in the disclosed report.

## 8. Formula V1

The V1 reference formula is intentionally simple and auditable.

```text
base_score =
  0.22 * capital_depth
+ 0.18 * wallet_maturity
+ 0.16 * activity_consistency
+ 0.14 * protocol_quality
+ 0.10 * mandate_context
+ 0.20 * ori_accountability

final_score = clamp(base_score - risk_penalties, 0, 100)
```

The changed weighting from the early protocol spec reduces mandate guessing and gives more room to Ori accountability. That matters because Ori is not only inheriting a parent's past. It is building a delegated accountability loop.

## 9. Lifecycle Weighting

OARS should shift trust from inherited backing to observed agent behavior over time.

Cold-start credential:

```text
parent_backing       75%
agent_performance     0%
context_reputation   10%
ori_accountability    5%
risk_penalties       10%
```

Early agent history:

```text
parent_backing       50%
agent_performance    25%
context_reputation   10%
ori_accountability    5%
risk_penalties       10%
```

Mature agent history:

```text
parent_backing       25%
agent_performance    50%
context_reputation   10%
ori_accountability    5%
risk_penalties       10%
```

Inherited reputation solves cold start. It must not become permanent immunity.

## 10. Accountability Feedback

Outcome events and slashes feed future scoring.

Positive outcomes:

- Increase `ori_accountability`.
- Improve context-specific and capability-specific confidence.
- May increase future risk envelope limits.
- Should be weighted by protocol credibility and context match.

Negative outcomes:

- Reduce `ori_accountability`.
- Reduce confidence.
- May narrow allowed action classes.
- Should be weighted by severity and recency.

Slashes:

```text
severity 0 warning -> counter signal, credential remains usable
severity 1 risk    -> stronger penalty, credential remains technically active
severity 2 freeze  -> credential becomes invalid for verification
```

Future scoring must distinguish a single warning from repeated high-severity slashes.

## 10.1 Accountability State Model

OARS should use basic Markov-chain principles for accountability. The point is not complex machine learning. The point is to make reputation state transitions explicit and repeatable.

The next accountability state depends on:

```text
previous_state
new_outcome_or_slash
event_severity
time_since_last_event
protocol_feedback_weight
```

Reference states:

```text
clean        no meaningful negative Ori history
watch        warning signs or one low-severity issue
constrained  repeated issues or one medium-severity issue
frozen       freeze slash or severe protocol violation
recovery     improving behavior after prior constrained or frozen state
```

Reference transitions:

```text
clean + positive_outcome        -> clean
clean + warning_slash           -> watch
watch + positive_streak         -> clean
watch + risk_slash              -> constrained
constrained + positive_streak   -> recovery
constrained + warning_slash     -> constrained
constrained + freeze_slash      -> frozen
frozen + new_credential_attempt -> constrained or frozen, depending on governance policy
recovery + positive_streak      -> clean or watch
recovery + negative_outcome     -> constrained
```

This state should influence:

- `ori_accountability`
- `risk_band`
- `confidence`
- `risk_envelope`
- tier assignment limiting factors

The Markov state is off-chain in V1 and should be included in the committed report. On-chain counters provide the public evidence needed to recompute or challenge the state.

## 11. Protocol Feedback Weighting

Not all feedback should have equal influence.

Feedback weight should consider:

- Whether the protocol is registered and active.
- Whether the protocol context matches the credential context.
- The protocol's own credibility.
- The age of the feedback.
- Whether the feedback came from a slash or ordinary outcome.
- Whether the protocol has a history of abusive or noisy feedback.

V1 on-chain enforcement already requires registered active protocol authority and context match. The off-chain scoring engine should additionally apply protocol feedback weights.

Reference V1 formula:

```text
registered + context-matched   -> 1.0x
registered + context-mismatched -> 0.3x
unregistered                   -> 0.0x
slash feedback                 -> 3.0x ordinary outcome weight
```

Age decay:

```text
feedback_age_weight = max(0.5, 1.0 - 0.5 * age_days / 90)
```

The age decay is linear over 90 days to a `0.5x` floor. A registered context-matched negative outcome from today has full weight; after 90 days it still contributes at half weight. Slash feedback multiplies the resulting outcome weight by `3.0x`.

## 12. Data Sources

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

Optional future adapters:

```text
AgentRegistryAdapter
GovernanceAdapter
DeFiProtocolAdapter
StakingHistoryAdapter
ConfidentialComputeAdapter
```

Every OARS report must include:

- Data-source names.
- Adapter versions.
- Query window.
- Chain or cluster.
- Missing-data notes.
- Feature extraction version.
- Scoring-depth metadata.

The scoring engine should fail closed or lower confidence when required data is unavailable.

V1 scores the signing parent wallet only. Multi-wallet aggregation is a V1.5 enhancement because it requires stronger linking, consent, and privacy controls.

V1 now distinguishes live scoring coverage from roadmap coverage through `scoring_depth`:

```json
{
  "time_series_activity": "live",
  "staking_snapshot": "live",
  "staking_history": "planned",
  "governance_history": "planned",
  "defi_position_history": "planned",
  "notes": [
    "staking_history_requires_indexed_stake_account_lifecycle",
    "governance_history_requires_realms_vote_record_indexing",
    "defi_position_history_requires_protocol_position_lifecycle_indexing"
  ]
}
```

This lets Ori make the V1 claim precisely: the scoring engine uses live wallet evidence, time-series transaction buckets, current stake-account evidence, and on-chain Ori accountability today; deeper staking lifecycle, Realms governance vote history, and DeFi position lifecycle scoring are planned indexed adapters, not completed V1 claims.

## 13. Behavior Profile

OARS separates behavioral classification from intent attribution. A wallet can show a risky execution pattern without the report claiming the operator is malicious.

The optional `behavior_profile` summarizes recent high-resolution evidence that protocols need for controls:

```json
{
  "archetype": "risky_execution",
  "recent_window": {
    "transactions": 5000,
    "timestamped_transactions": 5000,
    "active_days": 1,
    "query_window": "unknown",
    "failed_transactions": 4280,
    "failed_ratio_bps": 8560,
    "protocol_interactions": 42
  },
  "time_series": {
    "0_30d": {
      "transactions": 5000,
      "timestamped_transactions": 5000,
      "active_days": 1,
      "failed_transactions": 4280,
      "failed_ratio_bps": 8560,
      "protocol_interactions": 42
    },
    "31_180d": {
      "transactions": 0,
      "timestamped_transactions": 0,
      "active_days": 0,
      "failed_transactions": 0,
      "failed_ratio_bps": 0,
      "protocol_interactions": 0
    },
    "181_365d": {
      "transactions": 0,
      "timestamped_transactions": 0,
      "active_days": 0,
      "failed_transactions": 0,
      "failed_ratio_bps": 0,
      "protocol_interactions": 0
    },
    "365d_plus": {
      "transactions": 0,
      "timestamped_transactions": 0,
      "active_days": 0,
      "failed_transactions": 0,
      "failed_ratio_bps": 0,
      "protocol_interactions": 0
    }
  },
  "interpretation": [
    "high_volume_same_day_activity",
    "high_failed_transaction_ratio",
    "recent_window_does_not_establish_long_range_maturity"
  ],
  "recommended_controls": ["read", "quote"]
}
```

Initial V1 archetypes:

```text
cold_start
steady_human_wallet
protocol_power_user
bot_or_searcher
airdrop_or_farm
risky_execution
insufficient_evidence
```

Provider roles:

- Dune SIM supplies high-volume raw Solana transaction sampling.
- Helius supplies semantic enrichment for transaction type, source, transfer/swap/NFT/payment labels, and transaction errors.
- Solana RPC supplies native fallback, first-seen/signature baseline, and a best-effort current staking snapshot.
- GoldRush supplies Solana balance/portfolio evidence.
- Ori history supplies accountability outcomes.

The behavior profile should affect protocol controls and operator explanations. It should not directly override the global score without a versioned methodology update.

## 14. Agent Mandate Schema

The mandate hash commits to a typed mandate document. When an integrating platform provides and discloses this document, `mandate_context_mode` can be `public_declared`, which gives protocols a concrete basis for authorized domains and action classes.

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

The canonical commitment is:

```text
mandate_hash = sha256("ori.mandate.v1" || canonical_json(AgentMandate))
```

The mandate defines intended authorization. The behavior profile and later agent-compliance reports compare observed behavior against this declared authorization.

## 15. Agent Compliance Report

After issuance, Ori monitors the agent wallet against its mandate. This closes the loop:

```text
credential issued -> agent operates -> compliance report -> outcome/slash/revoke decision -> future reputation impact
```

The SDK compliance layer consumes normalized activity observations from providers such as Helius and Dune SIM and returns:

```ts
interface AgentComplianceReport {
  agent_wallet: string;
  credential_id: string;
  evaluation_window_days: number;
  observed_domains: OarsCapabilityDomain[];
  authorized_domains: OarsCapabilityDomain[];
  observed_action_classes: OarsActionClass[];
  authorized_action_classes: OarsActionClass[];
  unauthorized_interactions: string[];
  compliance_score: number;
  behavior_archetype: OarsBehaviorArchetype;
  recommendation: "clean" | "review" | "slash" | "revoke";
}
```

Compliance recommendations are advisory by default. Protocols decide whether to call `record_outcome`, submit a slash, or revoke access, but the report provides a deterministic basis for that decision.

## 16. Credential Presentation

Agents present a compact signed credential envelope to protocols. The presentation does not replace the full OARS report or the on-chain credential; it is a transport-friendly proof that lets protocols locate and verify the credential quickly.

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

The agent signs the canonical JSON payload without `agent_signature`. A verifier should:

1. Validate the presentation schema and expiry.
2. Verify `agent_signature` against `agent_wallet`.
3. Confirm `verify_at` is the credential PDA for `credential_id` and `program_id`.
4. Fetch the on-chain credential at `verify_at` and confirm status, tier, risk band, agent wallet, and context hash.
5. Request the full OARS report when deeper policy evidence is needed.

Data cost model remains an open question. It should be addressed after the hackathon through provider discussions, including Dune SIM, Covalent/GoldRush, Solana RPC, and enrichment-provider pricing and rate-limit assumptions.

Post-deployment monitoring is the intelligence-layer path. Ori should eventually monitor credential health, protocol feedback quality, scoring-engine drift, and suspicious slash patterns, but that layer is not built in V1.

## 13. Privacy Boundary

OARS V1 protects the parent from public on-chain state, not from every participant.

Stored on-chain:

```text
agent_wallet
authority_hash
scope_nullifier
score_tier
risk_band
score_commitment
status
counters
timestamps
```

Not stored on-chain:

```text
parent_pubkey
exact_score
raw wallet history
feature details
full scoring report
risk envelope
```

Known V1 privacy limits:

- The scoring engine may observe the parent wallet.
- Data providers may observe wallet queries.
- Parent revocation reveals the parent as a transaction signer.
- The agent wallet is public.
- Public counters can reveal credential-level accountability.

The report must not contain a raw parent wallet unless explicitly disclosed in a private audit context.

## 14. Commitment Model

The scoring engine commits to the full report:

```text
score_commitment = sha256(canonical_oars_report || salt)
```

The report must use canonical JSON serialization. The salt prevents simple guessing when reports are partly predictable.

A disclosed report verifies if:

```text
sha256(canonical_oars_report || salt) == on_chain_score_commitment
```

The SDK must provide this verification helper.

## 15. Canonical Report Schema

Minimum OARS V1 report. The `capability_profile` example is abbreviated for readability; a valid SDK report must include every canonical capability domain.

```json
{
  "standard": "ori-oars-v0",
  "methodology_version": "0.1",
  "credential_model": "global_agent_backing",
  "credential_id": "hex-32",
  "agent_wallet": "base58",
  "context_hash": "hex-32",
  "scope_hash": "hex-32",
  "mandate_hash": "hex-32",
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
    {
      "name": "goldrush",
      "version": "v1",
      "cluster": "mainnet-beta",
      "query_window": "365d"
    },
    {
      "name": "solana-rpc",
      "version": "agave-3",
      "cluster": "mainnet-beta",
      "query_window": "365d"
    },
    {
      "name": "ori-history",
      "version": "v0",
      "cluster": "devnet",
      "query_window": "all"
    }
  ],
  "algorithm_hash": "hex-32",
  "report_hash": "hex-32",
  "issued_at": 0,
  "expires_at": 0
}
```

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

The report signature is separate:

```json
{
  "report_hash": "hex-32",
  "scoring_engine": "base58",
  "signature": "base58"
}
```

The signature proves the scoring engine endorsed the report. The on-chain credential proves the registered scoring engine issued the credential.

## 16. Risk Envelope Policy Table

Reference V1 default mapping:

```text
tier 0, any risk     -> no autonomous actions
tier 1, risk 0-1     -> read/quote/action proposals
tier 1, risk 2-3     -> read/quote only
tier 2, risk 0       -> limited autonomous execution under protocol limits
tier 2, risk 1       -> proposals plus small execution after simulation
tier 2, risk 2-3     -> proposals only
tier 3, risk 0       -> broad context-bound execution within protocol limit
tier 3, risk 1       -> context-bound execution with stricter protocol controls
tier 3, risk 2       -> proposals or human-approved execution
tier 3, risk 3       -> no autonomous execution
```

Protocols should treat freeze slashes as an immediate invalid credential, regardless of tier.

## 17. Versioning

The methodology must be versioned independently from the on-chain program.

Versioned items:

- Feature definitions.
- Feature weights.
- Penalty rules.
- Risk envelope mappings.
- Protocol feedback weights.
- Data adapter versions.
- Algorithm hash.

Breaking methodology changes require a new `algorithm_hash` and should be registered as a new scoring engine version.

## 18. Dispute Mechanism V1

V1 disputes are admin-mediated.

If a protocol records a false slash or false negative outcome, the affected parent, agent, platform, or protocol can submit an off-chain dispute request with:

- Credential ID.
- Protocol ID.
- Transaction signature.
- Outcome or slash being disputed.
- Evidence for why the feedback is false or abusive.

The V1 admin/multisig reviews the request and may publish a corrective scoring-engine update or rollback marker in the Ori history adapter. The current V1 on-chain program does not include a mutable event deletion system, so dispute handling is reflected in future scoring and public documentation rather than rewriting historical chain data. DAO-governed disputes are V2.

## 19. Governance

V1 scoring engine registration is admin-controlled through the Ori config authority and should be operated by a multisig. DAO control is the V2 path.

Before mainnet, Ori should move operational control to a multisig and document:

- Who can register engines.
- Who can deprecate engines.
- How methodology changes are reviewed.
- How data adapters are audited.
- How malicious scoring engines are removed.
- How protocols can dispute bad feedback.

## 20. SDK Requirements

The TypeScript SDK must provide:

- `deriveAuthorityHash(parentPubkey)`
- `deriveContextHash(contextDescriptor)`
- `deriveScopeHash(scopeDescriptor)`
- `deriveMandateHash(mandateDocumentOrCommitment)`
- `deriveContextNullifier(parentPubkey, contextHash, secret)`
- `deriveScopeNullifier(parentPubkey, scopeHash, secret)`
- `deriveScoreCommitment(report, salt)`
- `verifyScoreCommitment(report, salt, commitment)`
- `canonicalizeOarsReport(report)`
- `validateOarsReport(report)`
- `deriveTier(score)`
- `deriveRiskEnvelope(scoreTier, riskBand, confidence, options)`
- `deriveCapabilityProfile(features, confidence, riskBand, penalties, overrides)`
- `evaluateCapabilityPolicy(report, policy)`
- `calculateOarsScore(features, penalties)`
- `deriveMandateContextScore(mandateContextMode)`
- `buildOarsReport(normalizedInputs)`
- `buildOarsCredential(normalizedInputsWithParentAndEngine)`
- `verifyReportSignature(reportHash, scoringEngine, signature)`
- `buildSasAttestation(report)`

The SDK must keep Anchor/web3.js compatibility at the boundary and avoid leaking private parent data into logs, errors, or generated reports.

## 21. Acceptance Criteria

OARS V1 methodology is acceptable when:

- The same canonical inputs produce the same score.
- Score is always `0-100`.
- Tier is always `0-3`.
- Risk band is always `0-3`.
- Confidence is always `0-100`.
- Low-signal wallets return low tier or low confidence.
- Slash history reduces future score or narrows risk envelope.
- Private, missing, or unstable mandate context lowers confidence or narrows the risk envelope.
- Missing data lowers confidence.
- Tier assignment includes primary drivers, limiting factors, and data gaps.
- Risk-band assignment includes risk drivers, mitigating factors, and policy effect.
- Capability profile includes every canonical domain with score, confidence, risk band, evidence, limitations, and recommended actions.
- A protocol can evaluate a requested capability against one global report without requiring a separate domain credential.
- Accountability state transitions are deterministic from prior state and new feedback.
- Ori-history cold start initializes accountability neutrally and lowers confidence.
- Protocol feedback weights follow the registered/context/age/severity formula.
- The report can be committed and verified through the SDK.
- Optional SAS attestations can be derived without disclosing the full report.
- On-chain credentials never store the parent wallet.
- A protocol can enforce access from tier, risk band, capability profile, and risk envelope.

## 22. Next Build Step

The TypeScript SDK now has the foundation for privacy helpers, PDA derivations, report validation, commitment generation, SAS attestation, a deterministic reference scoring engine skeleton, deterministic adapter normalizers, live read-only Dune SIM Solana balance/transaction evidence, Helius semantic transaction evidence, GoldRush balance evidence, Solana RPC evidence, current Solana staking snapshot evidence, Ori-history evidence collection, `behavior_profile.time_series`, `scoring_depth`, and guarded demo lifecycle scripts.

The setup script registers the config, reference scoring engine, and demo protocol. The issuance script builds a program-ready credential from normalized OARS evidence. The `score:wallet` script builds a read-only OARS report from live or fixture adapter evidence without signing or sending a transaction. The verification script fetches the credential state and simulates `verifyCredential` without submitting a transaction. Outcome, slash, and revoke scripts exercise the accountability lifecycle. Write scripts support dry-run by default and guarded localnet/devnet send mode. Send mode uses the configured Anchor wallet, prints the transaction summary, simulates first, and requires the operator to type `SEND` before submission.

The next milestone is production-grade adapter depth:

- Rich GoldRush portfolio, NFT, and deeper protocol-interaction evidence.
- Deeper Dune SIM raw-transaction classification for lending, trading, governance, and payments behavior.
- Full staking lifecycle history: stake age, validator diversity over time, stake/unstake frequency, and delegated stake persistence.
- Realms governance history: vote records, DAO participation, proposal creation/signoff/execution, and voting consistency.
- DeFi position lifecycle history: LP open/close, lend/borrow/repay, liquidation events, and long-lived position quality.
- Solana RPC program-interaction classification beyond current snapshot evidence.
- Ori-history indexing across credentials, nullifiers, protocol stats, outcomes, and slashes.
- Provider retry, rate-limit, and data-cost policy.
