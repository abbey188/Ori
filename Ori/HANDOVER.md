# Ori/OARS Handover

Date: 2026-05-09

## Current State Summary

The core MVP primitive is working on devnet:

```text
score wallet -> issue credential -> verify credential -> slash credential
-> authority reputation gets flagged -> high-tier reissue is blocked
```

Latest proven devnet accounts:

```text
program: BEP9KGF6vYMB1LwGymsPZSYtkEXDU15NHUjAb9HMvPF3
config: HD2YTj1j6MKszPyMopwaetiCUzfoMfzLVfq1EH9SHRK1
scoring_engine: xUBLkNB4brXD985FnofwXUmZ58s7dBKk4wp91jiBTmT
default_context_protocol: GQmkZ2ktNRxM5gYaUkkka9cpnaTciJVtsKyx8chQHMuT
authority_rep: BP8RADoguhWCpayu69bczmHBsndLRuX83uPuswpcUM2a
```

Latest demonstrated credential lifecycle:

```text
credential_id: e508ee725b94efe5f47f7b79a0411b6ac9260a2c3051192b8653e6672cd41beb
credential_pda: 7sdgz6F4LVqT2aUsrgX7wfTszsNE3pcunEJAQukokpjk
issue_tx: 3HBKrkNfwE8CwGaiU8ukVAQLs4JXbreG2xbrKQQwE1qizjhwtKs9rCjy5ZkEYGU9cXatbWdHGdbSFCCANK4i5jvD
slash_tx: 2VC3daUAF5c9A4DLmbEMVrrDd5NjN7D69rrp6dxmTGT1fheDaC2BKeCzzHJ2XXKibjMaAzoALSt6gyy76t2qC2nM
post_slash_status: credential_status=2, authority_status=1, total_slashes=2, severe_slashes=2
high_tier_reissue_probe: blocked=true, expected_result=AuthorityFlaggedTierExceeded
```

REST verification is also working:

```text
GET  /v1/credential/<credential_id>
POST /v1/verify
```

For the slashed credential above, `/v1/verify` returns `is_valid=false`, `authority_acceptable=false`, and `policy_valid=false`.

The short reproducible runbook is now `MVP_DEMO.md`.

## Current Goal

Ori is a Solana credential protocol for delegated agent reputation.

The current product model is:

- A parent wallet privately backs an agent wallet.
- Ori issues one global agent-backing credential to the agent wallet.
- The full OARS report stays off-chain and is committed on-chain through `score_commitment`.
- Protocols evaluate the disclosed report's `capability_profile` and `risk_envelope`; they do not need separate credentials for lending, trading, payments, governance, etc.
- V1 still stores `scope_hash` on-chain, but product docs now treat it as `context_hash` for nullifier and feedback boundaries, not as a per-domain credential scope.

## Deployed Program State

Program ID:

```text
BEP9KGF6vYMB1LwGymsPZSYtkEXDU15NHUjAb9HMvPF3
```

Current devnet setup:

```text
config: HD2YTj1j6MKszPyMopwaetiCUzfoMfzLVfq1EH9SHRK1
scoring_engine: xUBLkNB4brXD985FnofwXUmZ58s7dBKk4wp91jiBTmT
default_context_protocol: GQmkZ2ktNRxM5gYaUkkka9cpnaTciJVtsKyx8chQHMuT
authority_rep: BP8RADoguhWCpayu69bczmHBsndLRuX83uPuswpcUM2a
```

Latest clean credential/API policy behavior from final inspection:

```text
credential_id: 567023f51629200bf0b0ae084fe7d73eb5dc836cb4394c0b9686f16de31397a8
agent: 3Ne4hKmGvgQc8UHhFhcF55AjHL45fqugncQibZM4C4dt
credential_pda: 8GxMnKMAoHvWCshWJC9r5ULYN2KLDRU65q6y79kWr5tx
credential_status: active
authority_status: flagged
api_policy: is_valid=true, authority_acceptable=false, policy_valid=false
permitted_action_classes: read, quote
```

## Data Architecture Decision

Do not make one provider the product assumption. The scoring engine should consume normalized adapter evidence.

Current provider roles:

- `DuneSimAdapter`: primary V1 Solana wallet history source. Used for Solana balances and raw transaction history.
- `HeliusAdapter`: semantic transaction enrichment for transaction type, source, swaps, transfers, NFT activity, and failure context.
- `GoldRushAdapter`: Solana balance/portfolio support. GoldRush Solana transaction endpoints are not reliable enough for the default path.
- `SolanaRpcAdapter`: native fallback for balance/signature/token-account evidence and current stake-account snapshot evidence.
- `OriHistoryAdapter`: Ori accountability evidence from credentials, nullifiers, protocol stats, outcomes, slashes, and revocations.

Current V1 scoring depth:

- `behavior_profile.time_series` buckets timestamped activity into `0_30d`, `31_180d`, `181_365d`, and `365d_plus`.
- `scoring_depth.time_series_activity` reports `live`, `partial`, or `missing` coverage.
- `scoring_depth.staking_snapshot` reports current stake-account coverage as `live`, `missing`, or `unavailable`.
- Full stake/unstake lifecycle history, Realms governance vote history, and DeFi position lifecycle history are intentionally marked `planned` until indexed adapters are built.

Important correction from provider testing:

- GoldRush Solana balances worked.
- GoldRush Solana transaction endpoints returned `501` unsupported.
- GoldRush cross-chain address activity rejected Solana base58 addresses.
- Therefore GoldRush is balance-focused by default, and transaction endpoints are opt-in only.

## Latest Implementation

Implemented Dune SIM support.

Files changed:

- `sdk/src/adapters.ts`
  - Added `DuneSimAdapter`.
  - Added Dune SIM balance/transaction snapshot types.
  - Fetches:
    - `GET https://api.sim.dune.com/beta/svm/balances/{address}?chains=solana&limit=1000`
    - `GET https://api.sim.dune.com/beta/svm/transactions/{address}?limit=100`
  - Uses `X-Sim-Api-Key`.
  - Normalizes Dune SIM data into OARS features:
    - `capital_depth`
    - `wallet_maturity`
    - `activity_consistency`
    - `protocol_quality`
  - Fails closed with penalties when Dune SIM balance or transaction data is unavailable.
  - Parses string, seconds, milliseconds, and microseconds-style timestamps.
  - Samples multiple transaction pages by default.

- `scripts/score-wallet.ts`
  - Added CLI/env support:
    - `--dune-sim-api-key`
    - `DUNE_SIM_API_KEY`
    - `SIM_API_KEY`
    - `--dune-sim-chains`
    - `--dune-sim-transaction-pages`
    - `--dune-sim-json`
    - `--skip-dune-sim`
  - GoldRush transaction fetch is now opt-in through:
    - `--goldrush-include-transactions`
  - Output now includes Dune SIM evidence plan fields:
    - `dune_sim`
    - `dune_sim_transactions`
    - `dune_sim_next_offset`
    - Dune SIM error fields when present.

- `tests/sdk/adapters.ts`
  - Added Dune SIM fetch/parse/normalize tests.
  - Added Dune SIM unavailable/fail-closed test.
  - Added Dune SIM into merged report evidence test.

- Docs updated:
  - `README.md`
  - `DEVNET_DEPLOY.md`
  - `ORI_PROTOCOL_SPEC.md`
  - `OARS_METHODOLOGY.md`

## Verification Status

Passing:

```bash
npm run test:sdk
```

Result:

```text
36 passing
```

Passing:

```bash
npm run build:demo --silent
```

Passing:

```bash
node node_modules/typescript/bin/tsc -p tsconfig.scripts.json --noEmit
```

Known caveat:

```bash
node node_modules/typescript/bin/tsc -p tsconfig.json --noEmit
```

still hits existing Anchor-generated account typing issues in `tests/ori.ts`. This is not from the Dune SIM adapter work. The working project verification path has been `npm run test:sdk` and WSL `NO_DNA=1 anchor test`.

Earlier WSL full Anchor tests passed before the latest Dune SIM patch:

```text
51 passing
```

After latest patch, rerun full Anchor tests from WSL when ready.

## Latest Live Score Run

Command used:

```bash
npm run score:wallet -- \
  --cluster mainnet-beta \
  --parent "3dozCLAkkP2crzAggABNwFejj2LjAAFJSpDkVDDoBWwu" \
  --agent "3Ne4hKmGvgQc8UHhFhcF55AjHL45fqugncQibZM4C4dt"
```

Observed:

```json
{
  "evidence_plan": {
    "dune_sim": "live",
    "goldrush": "live_disabled",
    "solana_rpc": "live",
    "ori_history": "cold_start"
  },
  "merged_features": {
    "capital_depth": 69,
    "wallet_maturity": 7,
    "activity_consistency": 0,
    "protocol_quality": 27,
    "ori_accountability": 50
  },
  "score": 22,
  "score_tier": 0,
  "risk_band": 3,
  "confidence": 8,
  "privacy_parent_in_report": false
}
```

Interpretation:

- Provider wiring works.
- Privacy invariant holds: parent wallet is not in the report.
- Score is low because wallet maturity/activity/protocol-quality came through weak.
- Latest patch should improve Dune timestamp parsing and multi-page transaction sampling.

## Next Command To Run

From WSL:

```bash
cd /mnt/c/Users/ASUS/Ori

export DUNE_SIM_API_KEY="<your-dune-sim-key>"
export GOLDRUSH_API_KEY="<your-goldrush-key>"

npm run score:wallet -- \
  --cluster mainnet-beta \
  --parent "3dozCLAkkP2crzAggABNwFejj2LjAAFJSpDkVDDoBWwu" \
  --agent "3Ne4hKmGvgQc8UHhFhcF55AjHL45fqugncQibZM4C4dt" \
  --dune-sim-transaction-pages 5
```

Check these fields in the output:

```text
evidence_plan.dune_sim_transactions
evidence_plan.dune_sim_next_offset
data_sources[].query_window for dune-sim
merged_features.wallet_maturity
merged_features.activity_consistency
merged_features.protocol_quality
merged_penalties
```

If `dune_sim_transactions` is high but `wallet_maturity` or `activity_consistency` is still weak, inspect one raw Dune SIM transaction fixture and adjust parser paths.

## Useful Direct Provider Test

Do not put real API keys in committed files.

```bash
export SIM_API_KEY="<your-dune-sim-key>"
PARENT="3dozCLAkkP2crzAggABNwFejj2LjAAFJSpDkVDDoBWwu"

curl -sS \
  "https://api.sim.dune.com/beta/svm/transactions/$PARENT?limit=5" \
  -H "X-Sim-Api-Key: $SIM_API_KEY"

curl -sS \
  "https://api.sim.dune.com/beta/svm/balances/$PARENT?chains=solana&limit=1000" \
  -H "X-Sim-Api-Key: $SIM_API_KEY"
```

## Suggested Next Work

1. Rerun `score:wallet` with `--dune-sim-transaction-pages 5`.
2. If the score still looks wrong, save one Dune SIM response as a local fixture and improve parser extraction.
3. Add richer Dune SIM protocol classification:
   - lending actions
   - trading/swaps
   - governance interactions
   - payments/transfers
   - failed transaction patterns by ratio, not only count
4. Add a human-readable score summary command or output mode so operators do not have to read the whole JSON.
5. Rerun:

```bash
npm run test:sdk
npm run build:demo --silent
```

6. From WSL, rerun:

```bash
cd /mnt/c/Users/ASUS/Ori
NO_DNA=1 anchor test
```

7. Once score output is credible, issue a devnet credential using live OARS evidence instead of demo hardcoded evidence.

## Safety Notes

- API keys and seed phrases were pasted during the session. Rotate any exposed keys and do not reuse printed demo seed phrases for funds.
- `score:wallet` is read-only and does not sign or send transactions.
- Write scripts are guarded: localnet/devnet only, simulate first, and require typing `SEND`.

## New Chat Starter

Paste this into the next chat:

```text
We are in C:\Users\ASUS\Ori working on Ori/OARS, a Solana delegated agent reputation protocol. Read HANDOVER.md first. Continue from the Dune SIM adapter integration. The next task is to rerun score:wallet with --dune-sim-transaction-pages 5, inspect dune_sim_transactions/query_window/wallet_maturity/activity_consistency/protocol_quality, and patch the parser if the live Dune SIM response is not being interpreted correctly. Keep secrets out of files.
```
