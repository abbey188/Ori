# Ori MVP Demo

This is the shortest proven devnet flow for the Ori MVP primitive:

```text
score wallet -> issue credential -> verify credential -> slash credential
-> authority reputation gets flagged -> high-tier reissue is blocked
```

The commands below assume:

- You are in `/mnt/c/Users/ASUS/Ori`.
- `ANCHOR_WALLET` points to the devnet operator keypair.
- The operator wallet is the registered config admin, scoring-engine authority, and demo protocol authority.
- `.env` contains optional `DUNE_SIM_API_KEY` and `HELIUS_API_KEY` for richer scoring.
- V1 scoring includes live time-series activity buckets when timestamped transaction evidence is available, plus a current Solana staking snapshot when stake accounts are discoverable. Full staking history, Realms governance history, and DeFi position lifecycle history remain planned indexed adapters.

## 1. Validate And Deploy

```bash
NO_DNA=1 anchor test
NO_DNA=1 anchor build
NO_DNA=1 anchor deploy --provider.cluster devnet
```

## 2. Setup Devnet Registry

```bash
npm run demo:setup -- \
  --cluster devnet \
  --send
```

Expected:

```text
setup_complete: true
config: HD2YTj1j6MKszPyMopwaetiCUzfoMfzLVfq1EH9SHRK1
scoring_engine: xUBLkNB4brXD985FnofwXUmZ58s7dBKk4wp91jiBTmT
```

The default demo protocol is scoped to `ori-default-agent-context:v1`, which matches credentials issued by `demo:e2e`.

## 3. Score Wallet

Read-only scoring:

```bash
npm run score:wallet -- \
  --cluster mainnet-beta \
  --parent "3dozCLAkkP2crzAggABNwFejj2LjAAFJSpDkVDDoBWwu" \
  --agent "3Ne4hKmGvgQc8UHhFhcF55AjHL45fqugncQibZM4C4dt" \
  --dune-sim-transaction-limit 1000 \
  --dune-sim-transaction-pages 3 \
  --helius-transaction-limit 100 \
  --helius-transaction-pages 2 \
  --summary
```

Expected shape:

```text
Ori OARS Wallet Score
Score: <number> | Tier: <0-3> | Risk band: <0-3> | Confidence: <number>
Risk envelope: allowed=read, quote, simulation=true
Privacy: parent_in_report=false, parent_on_chain=false
```

In the full JSON output, inspect:

```json
{
  "behavior_profile": {
    "time_series": {
      "0_30d": { "transactions": 0 },
      "31_180d": { "transactions": 0 },
      "181_365d": { "transactions": 0 },
      "365d_plus": { "transactions": 0 }
    }
  },
  "scoring_depth": {
    "time_series_activity": "live",
    "staking_snapshot": "live",
    "staking_history": "planned",
    "governance_history": "planned",
    "defi_position_history": "planned"
  }
}
```

The exact counts depend on the wallet and provider coverage.

## 4. Issue Credential

```bash
npm run demo:e2e -- \
  --parent "3dozCLAkkP2crzAggABNwFejj2LjAAFJSpDkVDDoBWwu" \
  --agent "3Ne4hKmGvgQc8UHhFhcF55AjHL45fqugncQibZM4C4dt" \
  --send
```

Review the simulation and type `SEND`.

Expected:

```text
Transaction sent: true
On-chain: sent <signature>, verified=true
Credential PDA: <credential_pda>
```

Save:

```bash
CRED=<credential_id_from_demo_e2e>
AGENT=3Ne4hKmGvgQc8UHhFhcF55AjHL45fqugncQibZM4C4dt
```

## 5. Verify Credential

```bash
npm run demo:verify -- \
  --cluster devnet \
  --credential-id "$CRED" \
  --agent "$AGENT"
```

Expected before slashing:

```json
{
  "is_valid": true,
  "authority_status": 0
}
```

## 6. Slash Credential And Flag Authority

```bash
npm run demo:authority-rep -- \
  --cluster devnet \
  --credential-id "$CRED" \
  --send
```

Review the freeze-slash simulation and type `SEND`.

Expected post-state:

```json
{
  "post_slash_state": {
    "credential_status": 2,
    "credential_slash_count": 1,
    "authority_reputation": {
      "authority_status": 1,
      "total_slashes": 1,
      "severe_slashes": 1
    }
  },
  "high_tier_reissue_probe": {
    "attempted_score_tier": 3,
    "expected_result": "AuthorityFlaggedTierExceeded",
    "blocked": true,
    "error_summary": "AnchorError thrown in programs/ori/src/instructions/issue_credential.rs:..."
  }
}
```

If the same authority has already been slashed in earlier demos, `total_slashes` and `severe_slashes` will be higher. The important checks are `credential_status: 2`, `authority_status: 1`, and `blocked: true`.

## 7. Verify REST Policy Response

Start the API:

```bash
ORI_API_CLUSTER=devnet npm run api
```

Fetch credential state:

```bash
curl "http://127.0.0.1:8787/v1/credential/$CRED"
```

Expected after freeze slash:

```json
{
  "status": 2,
  "is_active": false,
  "authority_reputation": {
    "authority_status": 1
  }
}
```

Verify policy:

```bash
curl -X POST http://127.0.0.1:8787/v1/verify \
  -H "Content-Type: application/json" \
  -d "{\"credentialId\":\"$CRED\",\"agentWallet\":\"$AGENT\"}"
```

Expected:

```json
{
  "is_valid": false,
  "authority_acceptable": false,
  "policy_valid": false,
  "permitted_action_classes": ["read", "quote"],
  "agent_match": true,
  "not_frozen": false,
  "not_slashed": false
}
```

Fetch the authority directly:

```bash
AUTHORITY_HASH=$(curl -s "http://127.0.0.1:8787/v1/credential/$CRED" | node -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>console.log(JSON.parse(d).authority_reputation.authority_hash))")
curl "http://127.0.0.1:8787/v1/authority/$AUTHORITY_HASH"
curl "http://127.0.0.1:8787/v1/credential/$CRED/authority"
```

Register a webhook receiver:

```bash
curl -X POST http://127.0.0.1:8787/v1/webhooks/register \
  -H "Content-Type: application/json" \
  -d '{"protocolId":"e1cfc359b67cb3f4f05ea8f18102018b3e3ebfbd72f724ac55c6efdb83f29d9b","webhookUrl":"http://127.0.0.1:9999/ori","secret":"dev-secret"}'
```

Run the indexer:

```bash
ORI_API_CLUSTER=devnet npm run event:indexer
```

## Product Meaning

The demo proves the primitive:

```text
agent credential misbehaves
-> protocol freezes/slashes credential
-> anonymous backing authority reputation is updated
-> same authority cannot issue high-tier credentials
-> REST policy rejects the frozen/flagged credential
```

The parent wallet is still not stored on-chain. Accountability attaches to `authority_hash`, not the parent public key.
