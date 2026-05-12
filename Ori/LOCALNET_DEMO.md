# Ori Localnet Demo Runbook

This runbook reproduces the current working localnet milestone.

The demo issues one global agent-backing credential. The issue output includes a capability profile and risk envelope; protocols use those report fields to decide whether an agent can take a requested action. The program still stores `scope_hash` as the V1 context binding.

OARS V1 reports can now include `behavior_profile.time_series` buckets for `0_30d`, `31_180d`, `181_365d`, and `365d_plus`, plus `scoring_depth` metadata. On localnet, live provider coverage is usually limited, so `time_series_activity` and `staking_snapshot` may be `missing` unless fixture JSON or live RPC/provider evidence is supplied. Full staking lifecycle history, Realms governance history, and DeFi position lifecycle history are planned indexed adapters, not localnet demo claims.

## Prerequisites

Run these commands from WSL/Ubuntu.

Required tools:

- Rust and Cargo.
- Solana CLI.
- Anchor CLI.
- Node and npm.

The wallet path used by the scripts is:

```bash
export ANCHOR_WALLET="$HOME/.config/solana/id.json"
```

## 1. Start Local Validator

Terminal 1:

```bash
cd /mnt/c/Users/ASUS/Ori
solana-test-validator --reset
```

Keep this terminal open.

## 2. Build And Deploy

Terminal 2:

```bash
cd /mnt/c/Users/ASUS/Ori

export ANCHOR_WALLET="$HOME/.config/solana/id.json"
solana config set --url localhost --keypair "$ANCHOR_WALLET"
solana airdrop 10

NO_DNA=1 anchor build
NO_DNA=1 anchor deploy --provider.cluster localnet
```

Expected deployed program ID:

```text
BEP9KGF6vYMB1LwGymsPZSYtkEXDU15NHUjAb9HMvPF3
```

## 3. Setup Ori Registry State

```bash
npm run demo:setup -- --cluster localnet --send
```

Type `SEND` when prompted for each transaction.

This initializes:

- Config account.
- OARS reference scoring engine.
- Demo protocol account.

## 4. Issue A Credential

```bash
PARENT=$(solana-keygen pubkey "$ANCHOR_WALLET")
solana-keygen new --no-bip39-passphrase --outfile /tmp/ori-agent.json --force
AGENT=$(solana-keygen pubkey /tmp/ori-agent.json)

echo "Parent: $PARENT"
echo "Agent:  $AGENT"

npm run demo:issue -- --cluster localnet --send --parent "$PARENT" --agent "$AGENT"
```

Type `SEND` when prompted.

Copy the credential ID from:

```text
oars_result.sas_attestation.credential_id
```

## 5. Verify The Credential

```bash
CRED=<credential_id_from_issue_output>

npm run demo:verify -- --cluster localnet --credential-id "$CRED" --agent "$AGENT"
```

Expected:

```json
"is_valid": true
```

## 5.1 Score A Wallet Without Issuing

This command is read-only.

```bash
npm run score:wallet -- --cluster localnet --parent "$PARENT" --agent "$AGENT" --skip-goldrush
```

If a local validator is not running, also pass `--skip-solana-rpc` to exercise the fail-closed missing-data path.

Inspect the full JSON output for:

```text
behavior_profile.time_series
scoring_depth.time_series_activity
scoring_depth.staking_snapshot
scoring_depth.staking_history
scoring_depth.governance_history
scoring_depth.defi_position_history
```

## 6. Record A Positive Outcome

```bash
npm run demo:outcome -- --cluster localnet --send --credential-id "$CRED" --positive
npm run demo:verify -- --cluster localnet --credential-id "$CRED" --agent "$AGENT"
```

Expected counters:

```json
"performance_count": 1,
"positive_count": 1
```

## 7. Apply A Warning Slash

```bash
npm run demo:slash -- --cluster localnet --send --credential-id "$CRED" --severity 0
npm run demo:verify -- --cluster localnet --credential-id "$CRED" --agent "$AGENT"
```

Expected state:

```json
"is_valid": true,
"not_slashed": false,
"slash_count": 1
```

## 8. Optional Invalidity Tests

Freeze slash:

```bash
npm run demo:slash -- --cluster localnet --send --credential-id "$CRED" --severity 2
npm run demo:verify -- --cluster localnet --credential-id "$CRED" --agent "$AGENT"
```

Expected:

```json
"is_valid": false,
"not_frozen": false,
"status": 2
```

Parent revoke:

```bash
npm run demo:revoke -- --cluster localnet --send --credential-id "$CRED"
npm run demo:verify -- --cluster localnet --credential-id "$CRED" --agent "$AGENT"
```

Expected:

```json
"is_valid": false,
"not_revoked": false,
"status": 1
```

Use a fresh credential if you want to test both freeze and revoke, because each invalidates the credential.

## Known Successful Localnet Proof

The first full localnet proof produced:

```text
credential_id: 120d02fc7d39717111803178c5c365000d6a41e96bd0a7ada13a53ec2a7c6d59
agent: C67wJy1jrWMpmgpVavB7K94vcfYN87itCVVayJKaduTU
positive_count: 1
slash_count: 1
is_valid_after_warning_slash: true
not_slashed_after_warning_slash: false
```
