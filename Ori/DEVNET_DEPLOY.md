# Ori Devnet Deployment Runbook

This runbook moves the localnet milestone to devnet.

Do this only after localnet tests pass.

Current product model: devnet credentials are global agent-backing credentials. The OARS report carries the capability profile and risk envelope that protocols evaluate. The on-chain `scope_hash` field is still used as the V1 context binding for nullifiers and registered protocol feedback.

## 1. Final Local Validation

From WSL:

```bash
cd /mnt/c/Users/ASUS/Ori
NO_DNA=1 anchor test
npm run test:sdk
```

## 2. Configure Devnet Wallet

```bash
cd /mnt/c/Users/ASUS/Ori

export ANCHOR_WALLET="$HOME/.config/solana/id.json"
solana config set --url devnet --keypair "$ANCHOR_WALLET"
solana balance
```

If needed:

```bash
solana airdrop 2
```

Devnet airdrops can be rate-limited. If the airdrop fails, wait and retry later.

## 3. Build And Deploy

```bash
NO_DNA=1 anchor build
NO_DNA=1 anchor deploy --provider.cluster devnet
```

Expected program ID from `Anchor.toml`:

```text
BEP9KGF6vYMB1LwGymsPZSYtkEXDU15NHUjAb9HMvPF3
```

If Anchor reports `DeclaredProgramIdMismatch`, the deployed program keypair and source `declare_id!` do not match. Run:

```bash
anchor keys list
```

Then either deploy with the configured `target/deploy/ori-keypair.json`, or intentionally rotate the program ID by syncing `Anchor.toml`, `programs/ori/src/lib.rs`, and `sdk/src/constants.ts`, rebuilding, and redeploying.

## 4. Setup Devnet Registry State

```bash
npm run demo:setup -- --cluster devnet --send
```

Type `SEND` when prompted.

This creates the devnet:

- Config account.
- OARS reference scoring engine.
- Demo protocol account scoped to `ori-default-agent-context:v1`.

## 5. Issue And Verify A Devnet Credential

```bash
PARENT=$(solana-keygen pubkey "$ANCHOR_WALLET")
solana-keygen new --no-bip39-passphrase --outfile /tmp/ori-devnet-agent.json --force
AGENT=$(solana-keygen pubkey /tmp/ori-devnet-agent.json)

npm run demo:issue -- --cluster devnet --send --parent "$PARENT" --agent "$AGENT"
```

Copy the credential ID from:

```text
oars_result.sas_attestation.credential_id
```

Then verify:

```bash
CRED=<credential_id_from_issue_output>
npm run demo:verify -- --cluster devnet --credential-id "$CRED" --agent "$AGENT"
```

Expected:

```json
"is_valid": true
```

## 6. Score A Wallet From Live Evidence

This is read-only and does not sign or send transactions.

```bash
npm run score:wallet -- --cluster devnet --parent "$PARENT" --agent "$AGENT"
```

Read-only end-to-end operator demo:

```bash
npm run demo:e2e -- --parent "$PARENT" --agent "$AGENT"
```

Omit `--agent` to let the demo generate a local presentation signer. The command scores the parent, derives the agent reputation identity, builds a devnet issuance plan, validates a credential presentation where possible, and runs compliance without signing or submitting a transaction.

To submit the e2e credential after reviewing simulation:

```bash
npm run demo:e2e -- --parent "$PARENT" --agent "$AGENT" --send
```

`--send` uses `ANCHOR_WALLET`, simulates `issueCredential`, requires typing `SEND`, submits on devnet, and then simulates `verifyCredential`.

If Dune SIM and GoldRush keys are available:

```bash
DUNE_SIM_API_KEY=<key> GOLDRUSH_API_KEY=<key> npm run score:wallet -- --cluster mainnet-beta --parent "$PARENT" --agent "$AGENT"
```

With a Dune SIM key, the command reads Solana balances and raw transaction history. That improves wallet maturity, activity consistency, and protocol-quality signals in the OARS report. Timestamped transaction evidence is bucketed into `0_30d`, `31_180d`, `181_365d`, and `365d_plus` so V1 does not treat every observed transaction as one recent window. With a Helius key, the command enriches behavior with semantic transaction type/source/error labels. With a GoldRush key, the command adds Solana balance/portfolio evidence. GoldRush transaction endpoints are opt-in through `--goldrush-include-transactions`.

The Solana RPC adapter also attempts a current stake-account snapshot for the parent authority. The full report exposes coverage through:

```json
{
  "scoring_depth": {
    "time_series_activity": "live",
    "staking_snapshot": "live",
    "staking_history": "planned",
    "governance_history": "planned",
    "defi_position_history": "planned"
  }
}
```

`staking_snapshot` can be `missing` for wallets with no discoverable stake accounts or `unavailable` when RPC does not return parsed stake accounts. Full stake/unstake lifecycle history, Realms governance vote history, and DeFi position lifecycle history are roadmap adapters, not V1 claims.

Without Dune SIM or GoldRush, the command fails closed by adding missing-data penalties and lowering confidence.

## 7. Devnet Accountability Check

```bash
npm run demo:outcome -- --cluster devnet --send --credential-id "$CRED" --positive
npm run demo:slash -- --cluster devnet --send --credential-id "$CRED" --severity 0
npm run demo:verify -- --cluster devnet --credential-id "$CRED" --agent "$AGENT"
```

Expected after warning slash:

```json
"is_valid": true,
"not_slashed": false,
"slash_count": 1
```

After the authority-reputation upgrade, slashes also update the backing authority reputation PDA. `verifyCredential` emits `authority_status`, and SDK/API clients can fetch the authority reputation PDA from the credential `authority_hash`.

To prove the full authority accountability loop, issue a fresh credential with `demo:e2e`, then run:

```bash
npm run demo:authority-rep -- --cluster devnet --credential-id "$CRED" --send
```

Expected:

```json
{
  "credential_status": 2,
  "authority_status": 1,
  "blocked": true,
  "expected_result": "AuthorityFlaggedTierExceeded"
}
```

Then confirm the REST policy response:

```bash
curl -X POST http://127.0.0.1:8787/v1/verify \
  -H "Content-Type: application/json" \
  -d "{\"credentialId\":\"$CRED\",\"agentWallet\":\"$AGENT\"}"
```

Expected after freeze slash:

```json
{
  "is_valid": false,
  "authority_acceptable": false,
  "policy_valid": false
}
```

## Mainnet Policy

Do not deploy to mainnet for the MVP.

Mainnet requires:

- Multisig admin.
- Published scoring methodology hash.
- Security review.
- Data-provider reliability plan.
- Operational monitoring.
- Clear dispute process.
