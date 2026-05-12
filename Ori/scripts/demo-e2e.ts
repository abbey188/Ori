import { generateKeyPairSync, randomBytes, sign } from "crypto";
import { createInterface } from "readline";
import { stdin as input, stdout as output } from "process";
import { AnchorProvider, web3 } from "@coral-xyz/anchor";

import {
  AdapterEvidence,
  DuneSimAdapter,
  GoldRushAdapter,
  HeliusAdapter,
  HeliusWalletDiagnostics,
  OriHistoryAdapter,
  SolanaRpcAdapter,
  mergeAdapterEvidence,
} from "../sdk/src/adapters";
import {
  AgentComplianceReport,
  evaluateAgentCompliance,
  observationFromDuneSnapshot,
  observationFromHeliusSnapshot,
} from "../sdk/src/agent-compliance";
import { IssueCredentialInput, OriClient } from "../sdk/src/client";
import { ORI_PROGRAM_ID } from "../sdk/src/constants";
import {
  bytesToHex,
  deriveAuthorityHash,
  deriveContextHash,
  deriveMandateHash,
  deriveScopeNullifier,
  hexToBytes,
  sha256Bytes,
} from "../sdk/src/crypto";
import {
  buildCredentialPresentation,
  buildCredentialPresentationPayload,
  credentialPresentationMessage,
  validateCredentialPresentation,
} from "../sdk/src/oars";
import {
  deriveCredentialPda,
  deriveNullifierPda,
  deriveScoringEnginePda,
} from "../sdk/src/pdas";
import { deriveAgentReputationIdentity } from "../sdk/src/reputation";
import { buildOarsReport } from "../sdk/src/scoring";
import {
  AgentMandate,
  OarsBehaviorProfile,
  OarsReport,
  ParentReputationContext,
} from "../sdk/src/types";
import { loadLocalEnv } from "./local-env";

loadLocalEnv();

type Cluster = "mainnet-beta" | "devnet";

interface CliOptions {
  parent: string;
  agent?: string;
  cluster: Cluster;
  devnetCluster: "devnet" | "localnet";
  duneSimTransactionLimit: number;
  duneSimTransactionPages: number;
  heliusTransactionLimit: number;
  heliusTransactionPages: number;
  json: boolean;
  send: boolean;
  help: boolean;
}

interface ScoreWalletOutput {
  command: "score-wallet";
  cluster: Cluster;
  parent_wallet: string;
  agent_wallet: string;
  parent_reputation_context?: ParentReputationContext;
  sybil_risk_flags?: string[];
  agent_reputation_identity?: unknown;
  oars_result: {
    score: number;
    score_tier: number;
    risk_band: number;
    confidence: number;
    risk_envelope: {
      allowed_action_classes: string[];
      requires_protocol_simulation: boolean;
      max_credential_age_seconds: number;
      monitoring_level?: string;
    };
    report_hash: string;
    score_commitment: string;
  };
  report: OarsReport;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    printUsage();
    return;
  }

  const agentSigner = options.agent ? undefined : generatePresentationSigner();
  const agentWallet = options.agent ?? agentSigner!.agentWallet.toBase58();
  const score = await runScoreWallet(options, agentWallet);
  const issuePlan = buildIssuePlan(score, options.parent, options.devnetCluster);
  const presentation = agentSigner
    ? buildPresentation(score.report, agentSigner.privateKey)
    : {
      skipped: true,
      reason: "agent public key was supplied without a local demo signer",
    };
  const compliance = await runCompliance(score, agentWallet, options);
  const finalIdentity = deriveAgentReputationIdentity({
    report: score.report,
    parentContext: score.parent_reputation_context,
    mandate: compliance.mandate,
    complianceReport: compliance.report,
  });
  const onChainResult = options.send
    ? await sendAndVerifyCredential(score, issuePlan, options)
    : undefined;

  const output = {
    command: "demo-e2e",
    dry_run: !options.send,
    send_performed: Boolean(onChainResult?.sent),
    signing_note: options.send
      ? "Transaction was simulated, confirmed by operator, submitted, and verified."
      : "No transaction was signed or submitted by demo:e2e.",
    score_summary: {
      score: score.oars_result.score,
      tier: score.oars_result.score_tier,
      risk_band: score.oars_result.risk_band,
      confidence: score.oars_result.confidence,
      report_hash: score.oars_result.report_hash,
      score_commitment: score.oars_result.score_commitment,
    },
    parent_reputation_context: score.parent_reputation_context,
    sybil_risk_flags: score.sybil_risk_flags ?? [],
    agent_reputation_identity_from_score: score.agent_reputation_identity,
    credential_presentation: presentation,
    devnet_issue_plan: issuePlan,
    on_chain_result: onChainResult,
    compliance: {
      mandate_source: "demo_assumed_policy_for_operator_check",
      mandate: compliance.mandate,
      report: compliance.report,
      observations: compliance.observations,
      source_errors: compliance.sourceErrors,
    },
    final_agent_reputation_identity: finalIdentity,
    next_commands: {
      setup_devnet_registry: `npm run demo:setup -- --cluster ${options.devnetCluster} --send`,
      issue_devnet_credential: "Use devnet_issue_plan.instruction_inputs with an issuer wallet, or run demo:issue for the existing sample issuance flow.",
      verify_after_issue: `npm run demo:verify -- --cluster ${options.devnetCluster} --credential-id ${score.report.credential_id} --agent ${agentWallet}`,
    },
  };

  if (options.json) {
    console.log(JSON.stringify(output, null, 2));
  } else {
    printSummary(output);
  }
}

async function runScoreWallet(options: CliOptions, agentWallet: string): Promise<ScoreWalletOutput> {
  const parent = new web3.PublicKey(options.parent);
  const agent = new web3.PublicKey(agentWallet);
  const issuedAt = Math.floor(Date.now() / 1000);
  const expiresAt = issuedAt + 7 * 24 * 60 * 60;
  const contextHash = deriveContextHash("ori-default-agent-context:v1");
  const mandateDocument = {
    standard: "ori-mandate-v0",
    version: "0.1",
    mandate_context_mode: "private_disclosed",
    context_hash: bytesToHex(contextHash),
    allowed_action_classes: ["read", "quote", "propose", "rebalance_small"],
    policy_commitment: "demo e2e capability assessment",
    created_at: issuedAt,
  };
  const mandateHash = deriveMandateHash(mandateDocument);
  const evidencePlan: Record<string, string> = {};
  const behaviorProfiles: OarsBehaviorProfile[] = [];
  const evidence = await collectScoreEvidence(options, parent, evidencePlan, behaviorProfiles);
  const merged = mergeAdapterEvidence(evidence);
  const behaviorProfile = behaviorProfiles[0];
  const report = buildOarsReport({
    agentWallet: agent,
    credentialNonce: random32(),
    scopeHash: contextHash,
    mandateHash,
    algorithmHash: sha256Bytes(Buffer.from("ori-oars-v0.1-reference-formula", "utf8")),
    salt: random32(),
    issuedAt,
    expiresAt,
    mandateContextMode: "private_disclosed",
    features: merged.features,
    riskPenalties: merged.riskPenalties,
    oriHistory: merged.oriHistory,
    dataSources: merged.dataSources,
    behaviorProfile,
    scoringDepth: merged.scoringDepth,
  });
  const { deriveParentReputationContext } = await import("../sdk/src/reputation");
  const parentContext = deriveParentReputationContext({
    features: report.report.features,
    behaviorProfile,
    evidencePlan,
  });
  const agentIdentity = deriveAgentReputationIdentity({
    report: report.report,
    parentContext,
  });

  return {
    command: "score-wallet",
    cluster: options.cluster,
    parent_wallet: parent.toBase58(),
    agent_wallet: agent.toBase58(),
    parent_reputation_context: parentContext,
    sybil_risk_flags: parentContext.sybil_flags,
    agent_reputation_identity: agentIdentity,
    oars_result: {
      score: report.report.score,
      score_tier: report.report.score_tier,
      risk_band: report.report.risk_band,
      confidence: report.report.confidence,
      risk_envelope: report.report.risk_envelope,
      report_hash: report.reportHash,
      score_commitment: bytesToHex(report.scoreCommitment),
    },
    report: report.report,
  };
}

async function collectScoreEvidence(
  options: CliOptions,
  parent: web3.PublicKey,
  evidencePlan: Record<string, string>,
  behaviorProfiles: OarsBehaviorProfile[]
): Promise<AdapterEvidence[]> {
  const parts: AdapterEvidence[] = [];
  const duneKey = process.env.DUNE_SIM_API_KEY ?? process.env.SIM_API_KEY;

  if (duneKey) {
    evidencePlan.dune_sim = "live";
    const snapshot = await DuneSimAdapter.fetchWalletSnapshot(parent, {
      apiKey: duneKey,
      chains: "solana",
      transactionLimit: options.duneSimTransactionLimit,
      transactionPages: options.duneSimTransactionPages,
    });
    const diagnostics = DuneSimAdapter.walletDiagnostics(snapshot);
    evidencePlan.dune_sim_transactions = String(snapshot.transactions?.length ?? 0);
    evidencePlan.dune_sim_next_offset = snapshot.nextTransactionOffset ? "available" : "none";
    evidencePlan.dune_sim_timestamped_transactions = String(diagnostics.timestampCount);
    evidencePlan.dune_sim_query_window = diagnostics.queryWindow;
    evidencePlan.dune_sim_active_days = String(diagnostics.activeDays);
    evidencePlan.dune_sim_failed_transactions = String(diagnostics.failedTransactionCount);
    evidencePlan.dune_sim_failed_ratio_bps = String(diagnostics.failedTransactionRatioBps);
    evidencePlan.dune_sim_protocol_interactions = String(diagnostics.protocolInteractionCount);
    behaviorProfiles.push(buildDuneBehaviorProfile(diagnostics));
    parts.push(DuneSimAdapter.normalizeWalletSnapshot(snapshot));
  } else {
    evidencePlan.dune_sim = "missing_api_key";
    parts.push(missingEvidence("dune-sim", "missing_api_key"));
  }

  if (process.env.HELIUS_API_KEY) {
    evidencePlan.helius = "live";
    const snapshot = await HeliusAdapter.fetchWalletSnapshot(parent, {
      apiKey: process.env.HELIUS_API_KEY,
      cluster: options.cluster,
      limit: options.heliusTransactionLimit,
      pages: options.heliusTransactionPages,
    });
    const diagnostics = HeliusAdapter.walletDiagnostics(snapshot);
    evidencePlan.helius_transactions = String(snapshot.transactions?.length ?? 0);
    evidencePlan.helius_timestamped_transactions = String(diagnostics.timestampCount);
    evidencePlan.helius_query_window = diagnostics.queryWindow;
    evidencePlan.helius_active_days = String(diagnostics.activeDays);
    evidencePlan.helius_failed_transactions = String(diagnostics.failedTransactionCount);
    evidencePlan.helius_failed_ratio_bps = String(diagnostics.failedTransactionRatioBps);
    evidencePlan.helius_top_types = diagnostics.topTypes.join(",");
    evidencePlan.helius_top_sources = diagnostics.topSources.join(",");
    evidencePlan.helius_semantic_counts = `swaps=${diagnostics.swapCount},transfers=${diagnostics.transferCount},nfts=${diagnostics.nftCount}`;
    enrichBehaviorProfileWithHelius(behaviorProfiles[0], diagnostics);
    parts.push(HeliusAdapter.normalizeWalletSnapshot(snapshot));
  } else {
    evidencePlan.helius = "missing_api_key";
  }

  if (process.env.GOLDRUSH_API_KEY || process.env.COVALENT_API_KEY) {
    evidencePlan.goldrush = "live_disabled";
    const snapshot = await GoldRushAdapter.fetchWalletSnapshot(parent, {
      apiKey: process.env.GOLDRUSH_API_KEY ?? process.env.COVALENT_API_KEY ?? "",
      chainName: "solana-mainnet",
      includeTransactions: false,
    });
    parts.push(GoldRushAdapter.normalizeWalletSnapshot(snapshot));
  } else {
    evidencePlan.goldrush = "missing_api_key";
    parts.push(missingEvidence("goldrush", "missing_api_key"));
  }

  evidencePlan.solana_rpc = "live";
  const connection = new web3.Connection(defaultRpcUrl(options.cluster), "confirmed");
  const rpcSnapshot = await SolanaRpcAdapter.fetchWalletSnapshot(connection, parent);
  parts.push(SolanaRpcAdapter.normalizeSnapshot({
    ...rpcSnapshot,
    currentBlockTime: Math.floor(Date.now() / 1000),
  }));
  const stakingSnapshot = await SolanaRpcAdapter.fetchStakingSnapshot(connection, parent);
  evidencePlan.staking_snapshot = stakingSnapshot.fetchFailed
    ? "unavailable"
    : (stakingSnapshot.stakeAccounts?.length ?? 0) > 0
      ? "live"
      : "missing";
  evidencePlan.stake_accounts = String(stakingSnapshot.stakeAccounts?.length ?? 0);
  parts.push(SolanaRpcAdapter.normalizeStakingSnapshot(stakingSnapshot));

  evidencePlan.ori_history = "cold_start";
  parts.push(OriHistoryAdapter.normalizeHistory({}));
  return parts;
}

function buildDuneBehaviorProfile(
  diagnostics: ReturnType<typeof DuneSimAdapter.walletDiagnostics>
): OarsBehaviorProfile {
  const interpretation: string[] = [];
  if (diagnostics.transactionCount === 0) {
    interpretation.push("no_recent_dune_transactions");
  }
  if (diagnostics.transactionCount >= 1000 && diagnostics.activeDays <= 1) {
    interpretation.push("high_volume_same_day_activity");
  }
  if (diagnostics.failedTransactionRatioBps >= 5000) {
    interpretation.push("high_failed_transaction_ratio");
  } else if (diagnostics.failedTransactionRatioBps >= 2000) {
    interpretation.push("elevated_failed_transaction_ratio");
  }
  if (diagnostics.protocolInteractionCount >= 25) {
    interpretation.push("broad_protocol_surface");
  }
  if (diagnostics.queryWindow === "unknown" && diagnostics.timestampCount > 0) {
    interpretation.push("recent_window_does_not_establish_long_range_maturity");
  }

  const archetype = diagnostics.transactionCount === 0
    ? "cold_start"
    : diagnostics.timestampCount === 0
      ? "insufficient_evidence"
      : diagnostics.failedTransactionRatioBps >= 5000
        ? "risky_execution"
        : diagnostics.transactionCount >= 1000 && diagnostics.activeDays <= 2
          ? "bot_or_searcher"
          : diagnostics.protocolInteractionCount >= 25 && diagnostics.failedTransactionRatioBps < 1000
            ? "protocol_power_user"
            : diagnostics.activeDays >= 30 ? "steady_human_wallet" : "insufficient_evidence";

  return {
    archetype,
    recent_window: {
      transactions: diagnostics.transactionCount,
      timestamped_transactions: diagnostics.timestampCount,
      active_days: diagnostics.activeDays,
      query_window: diagnostics.queryWindow,
      failed_transactions: diagnostics.failedTransactionCount,
      failed_ratio_bps: diagnostics.failedTransactionRatioBps,
      protocol_interactions: diagnostics.protocolInteractionCount,
    },
    time_series: diagnostics.timeSeries,
    interpretation: interpretation.length > 0 ? interpretation : ["no_material_recent_behavior_flags"],
    recommended_controls: archetype === "risky_execution" ? ["read", "quote"] : ["read", "quote", "propose"],
  };
}

function enrichBehaviorProfileWithHelius(
  profile: OarsBehaviorProfile | undefined,
  diagnostics: HeliusWalletDiagnostics
) {
  if (!profile) {
    return;
  }

  const additions: string[] = [];
  if (diagnostics.topSources.length > 0) {
    additions.push(`helius_top_sources_${diagnostics.topSources.slice(0, 3).join("_")}`);
  }
  if (diagnostics.topTypes.length > 0) {
    additions.push(`helius_top_types_${diagnostics.topTypes.slice(0, 3).join("_")}`);
  }
  if (diagnostics.swapCount > 0) {
    additions.push("helius_observed_swaps");
  }
  profile.interpretation = Array.from(new Set([...profile.interpretation, ...additions])).sort();
}

function buildIssuePlan(score: ScoreWalletOutput, parentWallet: string, cluster: "devnet" | "localnet") {
  const engineId = sha256Bytes(Buffer.from("ori-reference-oars-engine-v0.1", "utf8"));
  const scopeHash = hexToBytes(score.report.scope_hash);
  const credentialId = hexToBytes(score.report.credential_id);
  const scoreCommitment = hexToBytes(score.oars_result.score_commitment);
  const nullifierSecret = sha256Bytes(
    Buffer.from("ori-demo-e2e-nullifier-secret", "utf8"),
    credentialId
  );
  const scopeNullifier = deriveScopeNullifier(parentWallet, scopeHash, nullifierSecret);
  const credentialPda = deriveCredentialPda(credentialId)[0];
  const nullifierPda = deriveNullifierPda(scopeNullifier)[0];
  const scoringEnginePda = deriveScoringEnginePda(engineId)[0];
  const demoIssuer = web3.Keypair.generate().publicKey;

  return {
    cluster,
    program_id: ORI_PROGRAM_ID.toBase58(),
    send_status: "not_sent",
    derived_accounts: {
      credential: credentialPda.toBase58(),
      nullifier: nullifierPda.toBase58(),
      scoring_engine: scoringEnginePda.toBase58(),
    },
    instruction_inputs: {
      engine_id: bytesToHex(engineId),
      issuer_placeholder: demoIssuer.toBase58(),
      credential_id: score.report.credential_id,
      agent_wallet: score.report.agent_wallet,
      authority_hash: bytesToHex(deriveAuthorityHash(parentWallet)),
      scope_nullifier: bytesToHex(scopeNullifier),
      score_tier: score.report.score_tier,
      risk_band: score.report.risk_band,
      mandate_hash: score.report.mandate_hash,
      scope_hash: score.report.scope_hash,
      score_commitment: bytesToHex(scoreCommitment),
      expires_at: score.report.expires_at,
    },
    raw_material: {
      engine_id: bytesToHex(engineId),
      credential_id: score.report.credential_id,
      authority_hash: bytesToHex(deriveAuthorityHash(parentWallet)),
      scope_nullifier: bytesToHex(scopeNullifier),
      mandate_hash: score.report.mandate_hash,
      scope_hash: score.report.scope_hash,
      score_commitment: bytesToHex(scoreCommitment),
    },
  };
}

async function sendAndVerifyCredential(
  score: ScoreWalletOutput,
  issuePlan: ReturnType<typeof buildIssuePlan>,
  options: CliOptions
) {
  const rpcUrl = issueRpcUrl(options.devnetCluster);
  normalizeAnchorEnvironment(rpcUrl);
  const provider = AnchorProvider.local(rpcUrl, { commitment: "confirmed" });
  const client = OriClient.fromProvider(provider);
  const issuer = provider.wallet.publicKey;
  const issueInput: IssueCredentialInput = {
    engineId: hexToBytes(issuePlan.raw_material.engine_id),
    issuer,
    payer: issuer,
    credentialId: hexToBytes(issuePlan.raw_material.credential_id),
    agentWallet: score.report.agent_wallet,
    authorityHash: hexToBytes(issuePlan.raw_material.authority_hash),
    scopeNullifier: hexToBytes(issuePlan.raw_material.scope_nullifier),
    scoreTier: score.report.score_tier,
    riskBand: score.report.risk_band,
    mandateHash: hexToBytes(issuePlan.raw_material.mandate_hash),
    scopeHash: hexToBytes(issuePlan.raw_material.scope_hash),
    scoreCommitment: hexToBytes(issuePlan.raw_material.score_commitment),
    expiresAt: score.report.expires_at,
  };
  const builder = client.issueCredential(issueInput);
  const pubkeys = await builder.pubkeys();

  console.log("\nPreflight transaction pubkeys for issueCredential:");
  console.log(JSON.stringify(toBase58Record(pubkeys), null, 2));
  console.log("\nIssue credential params:");
  console.log(JSON.stringify({
    cluster: options.devnetCluster,
    rpc_url: rpcUrl,
    issuer: issuer.toBase58(),
    credential_id: score.report.credential_id,
    agent_wallet: score.report.agent_wallet,
    score_tier: score.report.score_tier,
    risk_band: score.report.risk_band,
    score_commitment: issuePlan.raw_material.score_commitment,
    expires_at: score.report.expires_at,
  }, null, 2));
  console.log("\nSimulating issueCredential transaction...");

  let issueSimulation: Awaited<ReturnType<typeof builder.simulate>>;
  try {
    issueSimulation = await builder.simulate({ commitment: "confirmed" });
  } catch (error) {
    console.error("\nissueCredential simulation failed before submission.");
    printDetailedError(error);
    throw error;
  }
  console.log(JSON.stringify({
    instruction: "issueCredential",
    simulation_ok: true,
    logs: issueSimulation.raw,
  }, null, 2));

  const confirmation = await promptForConfirmation("issueCredential", options.devnetCluster, issuer.toBase58());
  if (confirmation !== "SEND") {
    throw new Error("confirmation failed; transaction was not sent");
  }

  const signature = await builder.rpc({ commitment: "confirmed" });
  await confirmSignature(provider, signature);

  const credentialPda = client.credentialPda(issueInput.credentialId);
  const verifySimulation = await client.verifyCredential({
    credentialId: issueInput.credentialId,
    agentWallet: score.report.agent_wallet,
    authorityHash: issueInput.authorityHash,
    credential: credentialPda,
  }).simulate({ commitment: "confirmed" });

  return {
    sent: true,
    cluster: options.devnetCluster,
    rpc_url: rpcUrl,
    signature,
    credential_id: score.report.credential_id,
    credential_pda: credentialPda.toBase58(),
    verified_on_chain: true,
    verify_simulation: verifySimulation.raw,
  };
}

function buildPresentation(report: OarsReport, privateKey: ReturnType<typeof generateKeyPairSync>["privateKey"]) {
  const payload = buildCredentialPresentationPayload(report);
  const signature = sign(null, Buffer.from(credentialPresentationMessage(payload)), privateKey);
  const presentation = buildCredentialPresentation(payload, signature);
  const validationErrors = validateCredentialPresentation(presentation, report.issued_at);

  return {
    is_valid: validationErrors.length === 0,
    validation_errors: validationErrors,
    presentation,
  };
}

async function runCompliance(
  score: ScoreWalletOutput,
  agentWallet: string,
  options: CliOptions
): Promise<{
  mandate: AgentMandate;
  report: AgentComplianceReport;
  observations: unknown[];
  sourceErrors: string[];
}> {
  const mandate: AgentMandate = {
    version: "v1",
    agent_wallet: agentWallet,
    purpose: "Demo trading quote and proposal agent",
    authorized_domains: ["trading"],
    authorized_action_classes: ["read", "quote", "propose"],
    valid_from: score.report.issued_at,
    valid_until: score.report.expires_at,
  };
  const observations = [];
  const sourceErrors: string[] = [];
  const duneKey = process.env.DUNE_SIM_API_KEY ?? process.env.SIM_API_KEY;

  if (duneKey) {
    try {
      const snapshot = await DuneSimAdapter.fetchWalletSnapshot(agentWallet, {
        apiKey: duneKey,
        includeBalances: false,
        transactionLimit: Math.min(options.duneSimTransactionLimit, 100),
        transactionPages: 1,
      });
      observations.push(observationFromDuneSnapshot(snapshot));
    } catch (error) {
      sourceErrors.push(`dune-sim:${error instanceof Error ? error.message : String(error)}`);
    }
  } else {
    sourceErrors.push("dune-sim:missing_api_key");
  }

  if (process.env.HELIUS_API_KEY) {
    try {
      const snapshot = await HeliusAdapter.fetchWalletSnapshot(agentWallet, {
        apiKey: process.env.HELIUS_API_KEY,
        cluster: options.cluster,
        limit: Math.min(options.heliusTransactionLimit, 100),
        pages: 1,
      });
      observations.push(observationFromHeliusSnapshot(snapshot));
    } catch (error) {
      sourceErrors.push(`helius:${error instanceof Error ? error.message : String(error)}`);
    }
  } else {
    sourceErrors.push("helius:missing_api_key");
  }

  const report = evaluateAgentCompliance({
    agentWallet,
    credentialId: score.report.credential_id,
    mandate,
    observations,
  });

  return { mandate, report, observations, sourceErrors };
}

function generatePresentationSigner() {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const spki = publicKey.export({ format: "der", type: "spki" }) as Buffer;
  return {
    privateKey,
    agentWallet: new web3.PublicKey(spki.subarray(spki.length - 32)),
  };
}

function parseArgs(args: string[]): CliOptions {
  const raw = new Map<string, string | boolean>();
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (!arg.startsWith("--")) {
      throw new Error(`unexpected positional argument: ${arg}`);
    }

    const [flag, inlineValue] = arg.slice(2).split("=", 2);
    if (["json", "send", "help"].includes(flag)) {
      raw.set(flag, true);
      continue;
    }

    const value = inlineValue ?? args[index + 1];
    if (value === undefined || value.startsWith("--")) {
      throw new Error(`missing value for --${flag}`);
    }
    raw.set(flag, value);

    if (inlineValue === undefined) {
      index += 1;
    }
  }

  const parent = stringValue(raw, "parent") ?? process.env.ORI_DEMO_PARENT;
  if (!parent && !Boolean(raw.get("help"))) {
    throw new Error("--parent is required, or set ORI_DEMO_PARENT in .env");
  }

  const cluster = stringValue(raw, "cluster") ?? "mainnet-beta";
  if (cluster !== "mainnet-beta" && cluster !== "devnet") {
    throw new Error("--cluster must be mainnet-beta or devnet");
  }

  const devnetCluster = stringValue(raw, "devnet-cluster") ?? "devnet";
  if (devnetCluster !== "devnet" && devnetCluster !== "localnet") {
    throw new Error("--devnet-cluster must be devnet or localnet");
  }

  return {
    parent: parent ?? "",
    agent: stringValue(raw, "agent") ?? process.env.ORI_DEMO_AGENT,
    cluster,
    devnetCluster,
    duneSimTransactionLimit: integerValue(raw, "dune-sim-transaction-limit") ?? 1000,
    duneSimTransactionPages: integerValue(raw, "dune-sim-transaction-pages") ?? 3,
    heliusTransactionLimit: integerValue(raw, "helius-transaction-limit") ?? 100,
    heliusTransactionPages: integerValue(raw, "helius-transaction-pages") ?? 2,
    json: Boolean(raw.get("json") ?? false),
    send: Boolean(raw.get("send") ?? false),
    help: Boolean(raw.get("help") ?? false),
  };
}

function printSummary(output: any) {
  const parent = output.parent_reputation_context;
  const score = output.score_summary;
  const finalIdentity = output.final_agent_reputation_identity;
  const compliance = output.compliance.report;

  console.log([
    "Ori E2E Operator Demo",
    `Dry run: ${String(output.dry_run)} | Transaction sent: ${String(output.send_performed)}`,
    `Score: ${score.score} | Tier: ${score.tier} | Risk band: ${score.risk_band} | Confidence: ${score.confidence}`,
    `Parent context: capital=${parent?.capital_depth_band ?? "unknown"}, execution=${parent?.execution_quality ?? "unknown"}, sybil=${parent?.sybil_risk ?? "unknown"}, roles=${(parent?.defi_roles ?? []).join(",") || "none"}`,
    `Presentation: ${output.credential_presentation.is_valid === true ? "valid demo signature" : output.credential_presentation.reason ?? "not valid"}`,
    `Compliance: score=${compliance.compliance_score}, recommendation=${compliance.recommendation}, behavior=${compliance.behavior_archetype}`,
    `Final identity: ${finalIdentity.identity_state}, backing=${finalIdentity.backing_quality}, mandate_fit=${finalIdentity.mandate_fit}`,
    `Authority: ${finalIdentity.recommended_authority.join(", ")} | Simulation required: ${String(finalIdentity.requires_simulation)}`,
    `Credential PDA: ${output.devnet_issue_plan.derived_accounts.credential}`,
    output.on_chain_result
      ? `On-chain: sent ${output.on_chain_result.signature}, verified=${String(output.on_chain_result.verified_on_chain)}`
      : `Verify after issue: ${output.next_commands.verify_after_issue}`,
    output.send_performed ? "Transaction was submitted after SEND confirmation." : "No transaction was signed or submitted.",
  ].join("\n"));
}

function stringValue(raw: Map<string, string | boolean>, key: string): string | undefined {
  const value = raw.get(key);
  return typeof value === "string" ? value : undefined;
}

function integerValue(raw: Map<string, string | boolean>, key: string): number | undefined {
  const value = stringValue(raw, key);
  if (value === undefined) {
    return undefined;
  }

  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new Error(`--${key} must be a positive integer`);
  }

  return parsed;
}

function missingEvidence(name: "dune-sim" | "goldrush" | "solana-rpc", reason: string): AdapterEvidence {
  return {
    features: {},
    riskPenalties: [{ code: `missing_${name.replace("-", "_")}_data`, value: 5 }],
    dataSources: [{
      name,
      version: "missing",
      cluster: reason,
      query_window: "none",
    }],
  };
}

function defaultRpcUrl(cluster: Cluster): string {
  return cluster === "devnet" ? "https://api.devnet.solana.com" : "https://api.mainnet-beta.solana.com";
}

function random32(): Uint8Array {
  return new Uint8Array(randomBytes(32));
}

function issueRpcUrl(cluster: "devnet" | "localnet"): string {
  return cluster === "devnet" ? "https://api.devnet.solana.com" : "http://127.0.0.1:8899";
}

function normalizeAnchorEnvironment(rpcUrl: string) {
  if (process.env.ANCHOR_WALLET) {
    process.env.ANCHOR_WALLET = process.env.ANCHOR_WALLET.trim();
  }

  if (!process.env.ANCHOR_PROVIDER_URL) {
    process.env.ANCHOR_PROVIDER_URL = rpcUrl;
  } else {
    process.env.ANCHOR_PROVIDER_URL = process.env.ANCHOR_PROVIDER_URL.trim();
  }
}

async function confirmSignature(provider: AnchorProvider, signature: string) {
  const latestBlockhash = await provider.connection.getLatestBlockhash("confirmed");
  const confirmation = await provider.connection.confirmTransaction({
    signature,
    blockhash: latestBlockhash.blockhash,
    lastValidBlockHeight: latestBlockhash.lastValidBlockHeight,
  }, "confirmed");

  if (confirmation.value.err) {
    throw new Error(`transaction failed confirmation: ${JSON.stringify(confirmation.value.err)}`);
  }
}

async function promptForConfirmation(
  instructionName: string,
  cluster: "devnet" | "localnet",
  wallet: string
): Promise<string> {
  if (!process.stdin.isTTY) {
    throw new Error("interactive terminal required for --send confirmation");
  }

  const rl = createInterface({ input, output });
  try {
    console.log(`\nReady to submit ${instructionName} on ${cluster} with wallet ${wallet}.`);
    return (await question(rl, 'Type "SEND" to sign and submit this transaction: ')).trim();
  } finally {
    rl.close();
  }
}

function question(rl: ReturnType<typeof createInterface>, prompt: string): Promise<string> {
  return new Promise((resolve) => {
    rl.question(prompt, resolve);
  });
}

function toBase58Record(value: unknown): unknown {
  if (value instanceof web3.PublicKey) {
    return value.toBase58();
  }

  if (Array.isArray(value)) {
    return value.map(toBase58Record);
  }

  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(
      Object.entries(value).map(([key, child]) => [key, toBase58Record(child)])
    );
  }

  return value;
}

function printUsage() {
  console.log(`Ori end-to-end operator demo

Usage:
  npm run demo:e2e -- --parent <parent-pubkey>
  npm run demo:e2e -- --parent <parent-pubkey> --agent <agent-pubkey> --json

Options:
  --parent <public-key>                  required unless ORI_DEMO_PARENT is set
  --agent <public-key>                   optional; generated demo signer if omitted
  --cluster mainnet-beta|devnet          scoring/compliance cluster, default mainnet-beta
  --devnet-cluster devnet|localnet       issuance target for derived plan, default devnet
  --dune-sim-transaction-limit <count>   default 1000
  --dune-sim-transaction-pages <count>   default 3
  --helius-transaction-limit <count>      default 100
  --helius-transaction-pages <count>      default 2
  --send                                  simulate, require SEND, submit devnet/localnet credential
  --json                                 print full JSON

This script is read-only unless --send is passed. In --send mode it uses ANCHOR_WALLET,
simulates issueCredential, requires typing SEND, submits the credential, and simulates
verifyCredential after confirmation.
`);
}

main().catch((error) => {
  printDetailedError(error);
  process.exit(1);
});

function printDetailedError(error: unknown) {
  if (error instanceof Error) {
    console.error(error.message || error.name || "Unknown Error");
    if (error.stack) {
      console.error(error.stack);
    }
  } else {
    console.error(error);
  }

  const details = error as Record<string, unknown>;
  for (const key of ["logs", "errorLogs", "simulationResponse", "transactionMessage"]) {
    if (details && details[key] !== undefined) {
      console.error(`${key}: ${JSON.stringify(details[key], null, 2)}`);
    }
  }
}
