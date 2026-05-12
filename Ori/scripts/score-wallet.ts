import { randomBytes } from "crypto";
import { existsSync, readFileSync } from "fs";
import { AnchorProvider, web3 } from "@coral-xyz/anchor";

import {
  AdapterEvidence,
  DuneSimAdapter,
  DuneSimWalletSnapshot,
  GoldRushAdapter,
  GoldRushWalletSnapshot,
  HeliusAdapter,
  HeliusWalletDiagnostics,
  HeliusWalletSnapshot,
  OriHistoryAdapter,
  OriHistorySnapshot,
  SolanaRpcAdapter,
  SolanaRpcWalletSnapshot,
  mergeAdapterEvidence,
} from "../sdk/src/adapters";
import { OriClient } from "../sdk/src/client";
import { ORI_PROGRAM_ID } from "../sdk/src/constants";
import {
  CommitmentInput,
  bytesToHex,
  deriveContextHash,
  deriveMandateHash,
  sha256Bytes,
} from "../sdk/src/crypto";
import {
  deriveAgentReputationIdentity,
  deriveParentReputationContext,
} from "../sdk/src/reputation";
import { buildOarsReport } from "../sdk/src/scoring";
import {
  AgentReputationIdentity,
  OarsBehaviorProfile,
  OarsMandateContextMode,
  ParentReputationContext,
} from "../sdk/src/types";
import { loadLocalEnv } from "./local-env";

loadLocalEnv();

type Cluster = "localnet" | "devnet" | "mainnet-beta";

interface CliOptions {
  cluster: Cluster;
  rpcUrl?: string;
  parent: string;
  agent?: string;
  context?: string;
  mandate?: string;
  mandateJson?: string;
  mandateMode: OarsMandateContextMode;
  duneSimJson?: string;
  duneSimApiKey?: string;
  duneSimChains: string;
  duneSimTransactionLimit: number;
  duneSimTransactionPages: number;
  skipDuneSim: boolean;
  heliusJson?: string;
  heliusApiKey?: string;
  heliusTransactionLimit: number;
  heliusTransactionPages: number;
  skipHelius: boolean;
  goldrushJson?: string;
  goldrushApiKey?: string;
  goldrushChain: string;
  goldrushIncludeTransactions: boolean;
  skipGoldrush: boolean;
  solanaRpcJson?: string;
  skipSolanaRpc: boolean;
  oriHistoryJson?: string;
  credentialId?: string;
  scopeNullifier?: string;
  protocolId?: string;
  algorithmHash?: string;
  issuedAt: number;
  expiresInSeconds: number;
  summary: boolean;
  help: boolean;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));

  if (options.help) {
    printUsage();
    return;
  }

  const parent = new web3.PublicKey(options.parent);
  const agent = options.agent
    ? { publicKey: new web3.PublicKey(options.agent), generated: false }
    : { publicKey: web3.Keypair.generate().publicKey, generated: true };
  const rpcUrl = options.rpcUrl ?? defaultRpcUrl(options.cluster);
  const connection = new web3.Connection(rpcUrl, "confirmed");
  const issuedAt = options.issuedAt;
  const expiresAt = issuedAt + options.expiresInSeconds;
  const contextDescriptor = parseJsonOrString(options.context ?? "ori-default-agent-context:v1");
  const contextHash = deriveContextHash(contextDescriptor);
  const mandateDocument = loadMandate(options, contextHash);
  const mandateHash = deriveMandateHash(mandateDocument);
  const evidencePlan: Record<string, string> = {};
  const behaviorProfiles: OarsBehaviorProfile[] = [];
  const evidence = await collectEvidence(options, parent, connection, evidencePlan, behaviorProfiles);
  const behaviorProfile = behaviorProfiles[0];
  const merged = mergeAdapterEvidence(evidence);
  const salt = random32();
  const report = buildOarsReport({
    agentWallet: agent.publicKey,
    credentialNonce: random32(),
    scopeHash: contextHash,
    mandateHash,
    algorithmHash: bytes32Option(options.algorithmHash, "ori-oars-v0.1-reference-formula"),
    salt,
    issuedAt,
    expiresAt,
    mandateContextMode: options.mandateMode,
    features: merged.features,
    riskPenalties: merged.riskPenalties,
    oriHistory: merged.oriHistory,
    dataSources: merged.dataSources,
    behaviorProfile,
    scoringDepth: merged.scoringDepth,
  });
  const parentReputationContext = deriveParentReputationContext({
    features: report.report.features,
    behaviorProfile,
    evidencePlan,
  });
  const agentReputationIdentity = deriveAgentReputationIdentity({
    report: report.report,
    parentContext: parentReputationContext,
  });

  const output: ScoreWalletOutput = {
    command: "score-wallet",
    dry_run: true,
    cluster: options.cluster,
    rpc_url: rpcUrl,
    program_id: ORI_PROGRAM_ID.toBase58(),
    parent_wallet: parent.toBase58(),
    agent_wallet: agent.publicKey.toBase58(),
    generated_agent: agent.generated,
    context_hash: bytesToHex(contextHash),
    mandate_hash: bytesToHex(mandateHash),
    evidence_plan: evidencePlan,
    behavior_profile: behaviorProfile,
    parent_reputation_context: parentReputationContext,
    sybil_risk_flags: parentReputationContext.sybil_flags,
    agent_reputation_identity: agentReputationIdentity,
    merged_features: merged.features,
    merged_penalties: merged.riskPenalties,
    oars_result: {
      score: report.report.score,
      score_tier: report.report.score_tier,
      risk_band: report.report.risk_band,
      confidence: report.report.confidence,
      capability_profile: report.report.capability_profile,
      accountability_state: report.report.accountability_state.current_state,
      risk_envelope: report.report.risk_envelope,
      report_hash: report.reportHash,
      score_commitment: bytesToHex(report.scoreCommitment),
      sas_attestation: report.sasAttestation,
    },
    commitment_material: {
      salt: bytesToHex(salt),
      score_commitment: bytesToHex(report.scoreCommitment),
    },
    privacy_checks: {
      parent_wallet_in_report: JSON.stringify(report.report).includes(parent.toBase58()),
      parent_wallet_stored_on_chain: false,
    },
    data_sources: report.report.data_sources,
    scoring_depth: report.report.scoring_depth,
    report: report.report,
  };

  if (options.summary) {
    printSummary(output);
  } else {
    console.log(JSON.stringify(output, null, 2));
  }
}

async function collectEvidence(
  options: CliOptions,
  parent: web3.PublicKey,
  connection: web3.Connection,
  evidencePlan: Record<string, string>,
  behaviorProfiles: OarsBehaviorProfile[]
): Promise<AdapterEvidence[]> {
  const parts: AdapterEvidence[] = [];

  if (options.duneSimJson) {
    evidencePlan.dune_sim = "json";
    const snapshot = readJson<DuneSimWalletSnapshot>(options.duneSimJson);
    const diagnostics = DuneSimAdapter.walletDiagnostics(snapshot);
    evidencePlan.dune_sim_transactions = String(snapshot.transactions?.length ?? 0);
    evidencePlan.dune_sim_timestamped_transactions = String(diagnostics.timestampCount);
    evidencePlan.dune_sim_query_window = diagnostics.queryWindow;
    evidencePlan.dune_sim_active_days = String(diagnostics.activeDays);
    evidencePlan.dune_sim_failed_transactions = String(diagnostics.failedTransactionCount);
    evidencePlan.dune_sim_failed_ratio_bps = String(diagnostics.failedTransactionRatioBps);
    evidencePlan.dune_sim_protocol_interactions = String(diagnostics.protocolInteractionCount);
    behaviorProfiles.push(buildDuneBehaviorProfile(diagnostics));
    parts.push(DuneSimAdapter.normalizeWalletSnapshot(snapshot));
  } else if (options.skipDuneSim) {
    evidencePlan.dune_sim = "skipped";
    parts.push(missingEvidence("dune-sim", "skipped_by_operator"));
  } else if (options.duneSimApiKey) {
    evidencePlan.dune_sim = "live";
    const snapshot = await DuneSimAdapter.fetchWalletSnapshot(parent, {
      apiKey: options.duneSimApiKey,
      chains: options.duneSimChains,
      transactionLimit: options.duneSimTransactionLimit,
      transactionPages: options.duneSimTransactionPages,
    });
    evidencePlan.dune_sim = snapshot.transactionFetchFailed
      ? "live_transaction_unavailable"
      : "live";
    evidencePlan.dune_sim_transactions = String(snapshot.transactions?.length ?? 0);
    evidencePlan.dune_sim_next_offset = snapshot.nextTransactionOffset ? "available" : "none";
    const diagnostics = DuneSimAdapter.walletDiagnostics(snapshot);
    evidencePlan.dune_sim_timestamped_transactions = String(diagnostics.timestampCount);
    evidencePlan.dune_sim_query_window = diagnostics.queryWindow;
    evidencePlan.dune_sim_active_days = String(diagnostics.activeDays);
    evidencePlan.dune_sim_failed_transactions = String(diagnostics.failedTransactionCount);
    evidencePlan.dune_sim_failed_ratio_bps = String(diagnostics.failedTransactionRatioBps);
    evidencePlan.dune_sim_protocol_interactions = String(diagnostics.protocolInteractionCount);
    behaviorProfiles.push(buildDuneBehaviorProfile(diagnostics));
    if (snapshot.balanceErrors && snapshot.balanceErrors.length > 0) {
      evidencePlan.dune_sim_balance_errors = snapshot.balanceErrors.join(" | ");
    }
    if (snapshot.transactionErrors && snapshot.transactionErrors.length > 0) {
      evidencePlan.dune_sim_transaction_errors = snapshot.transactionErrors.join(" | ");
    }
    parts.push(DuneSimAdapter.normalizeWalletSnapshot(snapshot));
  } else {
    evidencePlan.dune_sim = "missing_api_key";
    parts.push(missingEvidence("dune-sim", "missing_api_key"));
  }

  if (options.heliusJson) {
    evidencePlan.helius = "json";
    const snapshot = readJson<HeliusWalletSnapshot>(options.heliusJson);
    const diagnostics = HeliusAdapter.walletDiagnostics(snapshot);
    addHeliusEvidencePlan(evidencePlan, diagnostics, snapshot);
    enrichBehaviorProfileWithHelius(behaviorProfiles[0], diagnostics);
    parts.push(HeliusAdapter.normalizeWalletSnapshot(snapshot));
  } else if (options.skipHelius) {
    evidencePlan.helius = "skipped";
  } else if (options.heliusApiKey) {
    evidencePlan.helius = "live";
    const snapshot = await HeliusAdapter.fetchWalletSnapshot(parent, {
      apiKey: options.heliusApiKey,
      cluster: options.cluster === "devnet" ? "devnet" : "mainnet-beta",
      limit: options.heliusTransactionLimit,
      pages: options.heliusTransactionPages,
    });
    evidencePlan.helius = snapshot.transactionFetchFailed ? "live_transaction_unavailable" : "live";
    addHeliusEvidencePlan(evidencePlan, HeliusAdapter.walletDiagnostics(snapshot), snapshot);
    enrichBehaviorProfileWithHelius(behaviorProfiles[0], HeliusAdapter.walletDiagnostics(snapshot));
    parts.push(HeliusAdapter.normalizeWalletSnapshot(snapshot));
  } else {
    evidencePlan.helius = "missing_api_key";
  }

  if (options.goldrushJson) {
    evidencePlan.goldrush = "json";
    parts.push(GoldRushAdapter.normalizeWalletSnapshot(readJson<GoldRushWalletSnapshot>(options.goldrushJson)));
  } else if (options.skipGoldrush) {
    evidencePlan.goldrush = "skipped";
    parts.push(missingEvidence("goldrush", "skipped_by_operator"));
  } else if (options.goldrushApiKey) {
    evidencePlan.goldrush = "live";
    const snapshot = await GoldRushAdapter.fetchWalletSnapshot(parent, {
      apiKey: options.goldrushApiKey,
      chainName: options.goldrushChain,
      includeTransactions: options.goldrushIncludeTransactions,
    });
    evidencePlan.goldrush = snapshot.transactionHistoryStatus
      ? `live_${snapshot.transactionHistoryStatus}`
      : "live";
    if (snapshot.transactionHistoryErrors && snapshot.transactionHistoryErrors.length > 0) {
      evidencePlan.goldrush_transaction_errors = snapshot.transactionHistoryErrors.join(" | ");
    }
    parts.push(GoldRushAdapter.normalizeWalletSnapshot(snapshot));
  } else {
    evidencePlan.goldrush = "missing_api_key";
    parts.push(missingEvidence("goldrush", "missing_api_key"));
  }

  if (options.solanaRpcJson) {
    evidencePlan.solana_rpc = "json";
    parts.push(SolanaRpcAdapter.normalizeSnapshot(readJson<SolanaRpcWalletSnapshot>(options.solanaRpcJson)));
  } else if (options.skipSolanaRpc) {
    evidencePlan.solana_rpc = "skipped";
    parts.push(missingEvidence("solana-rpc", "skipped_by_operator"));
  } else {
    evidencePlan.solana_rpc = "live";
    const snapshot = await SolanaRpcAdapter.fetchWalletSnapshot(connection, parent);
    parts.push(SolanaRpcAdapter.normalizeSnapshot({
      ...snapshot,
      currentBlockTime: options.issuedAt,
    }));
    const stakingSnapshot = await SolanaRpcAdapter.fetchStakingSnapshot(connection, parent);
    evidencePlan.staking_snapshot = stakingSnapshot.fetchFailed
      ? "unavailable"
      : (stakingSnapshot.stakeAccounts?.length ?? 0) > 0
        ? "live"
        : "missing";
    evidencePlan.stake_accounts = String(stakingSnapshot.stakeAccounts?.length ?? 0);
    parts.push(SolanaRpcAdapter.normalizeStakingSnapshot(stakingSnapshot));
  }

  if (options.oriHistoryJson) {
    evidencePlan.ori_history = "json";
    parts.push(OriHistoryAdapter.normalizeHistory(readJson<OriHistorySnapshot>(options.oriHistoryJson)));
  } else if (options.credentialId || options.scopeNullifier || options.protocolId) {
    evidencePlan.ori_history = "live";
    const provider = readonlyProvider(connection);
    const client = OriClient.fromProvider(provider);
    const snapshot = await OriHistoryAdapter.fetchHistorySnapshot(client, {
      credentialId: options.credentialId,
      scopeNullifier: options.scopeNullifier,
      protocolId: options.protocolId,
    });
    parts.push(OriHistoryAdapter.normalizeHistory(snapshot));
  } else {
    evidencePlan.ori_history = "cold_start";
    parts.push(OriHistoryAdapter.normalizeHistory({}));
  }

  return parts;
}

function buildDuneBehaviorProfile(
  diagnostics: ReturnType<typeof DuneSimAdapter.walletDiagnostics>
): OarsBehaviorProfile {
  const interpretation: string[] = [];

  if (diagnostics.transactionCount === 0) {
    interpretation.push("no_recent_dune_transactions");
  }

  if (diagnostics.timestampCount < diagnostics.transactionCount) {
    interpretation.push("partial_timestamp_coverage");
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

  const archetype = (() => {
    if (diagnostics.transactionCount === 0) {
      return "cold_start";
    }

    if (diagnostics.timestampCount === 0) {
      return "insufficient_evidence";
    }

    if (diagnostics.failedTransactionRatioBps >= 5000) {
      return "risky_execution";
    }

    if (diagnostics.transactionCount >= 1000 && diagnostics.activeDays <= 2) {
      return "bot_or_searcher";
    }

    if (diagnostics.protocolInteractionCount >= 25 && diagnostics.failedTransactionRatioBps < 1000) {
      return "protocol_power_user";
    }

    return diagnostics.activeDays >= 30 ? "steady_human_wallet" : "insufficient_evidence";
  })();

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
    recommended_controls: archetype === "risky_execution"
      ? ["read", "quote"]
      : archetype === "bot_or_searcher" || archetype === "insufficient_evidence"
        ? ["read", "quote", "propose"]
        : ["read", "quote", "propose", "rebalance_small", "execute_small"],
  };
}

function addHeliusEvidencePlan(
  evidencePlan: Record<string, string>,
  diagnostics: HeliusWalletDiagnostics,
  snapshot: HeliusWalletSnapshot
) {
  evidencePlan.helius_transactions = String(snapshot.transactions?.length ?? 0);
  evidencePlan.helius_timestamped_transactions = String(diagnostics.timestampCount);
  evidencePlan.helius_query_window = diagnostics.queryWindow;
  evidencePlan.helius_active_days = String(diagnostics.activeDays);
  evidencePlan.helius_failed_transactions = String(diagnostics.failedTransactionCount);
  evidencePlan.helius_failed_ratio_bps = String(diagnostics.failedTransactionRatioBps);
  evidencePlan.helius_top_types = diagnostics.topTypes.join(",");
  evidencePlan.helius_top_sources = diagnostics.topSources.join(",");
  evidencePlan.helius_semantic_counts = `swaps=${diagnostics.swapCount},transfers=${diagnostics.transferCount},nfts=${diagnostics.nftCount}`;
  if (snapshot.transactionErrors && snapshot.transactionErrors.length > 0) {
    evidencePlan.helius_transaction_errors = snapshot.transactionErrors.join(" | ");
  }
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
  if (diagnostics.transferCount > 0) {
    additions.push("helius_observed_transfers");
  }
  if (diagnostics.nftCount > 0) {
    additions.push("helius_observed_nft_activity");
  }
  if (diagnostics.failedTransactionRatioBps >= 3000) {
    additions.push("helius_confirms_high_semantic_failure_ratio");
  }

  profile.interpretation = Array.from(new Set([...profile.interpretation, ...additions])).sort();
}

interface ScoreWalletOutput {
  command: "score-wallet";
  dry_run: boolean;
  cluster: Cluster;
  rpc_url: string;
  program_id: string;
  parent_wallet: string;
  agent_wallet: string;
  generated_agent: boolean;
  context_hash: string;
  mandate_hash: string;
  evidence_plan: Record<string, string>;
  behavior_profile?: OarsBehaviorProfile;
  parent_reputation_context: ParentReputationContext;
  sybil_risk_flags: string[];
  agent_reputation_identity: AgentReputationIdentity;
  merged_features: {
    capital_depth: number;
    wallet_maturity: number;
    activity_consistency: number;
    protocol_quality: number;
    mandate_context?: number;
    ori_accountability?: number;
  };
  merged_penalties: Array<{ code: string; value: number }>;
  oars_result: {
    score: number;
    score_tier: number;
    risk_band: number;
    confidence: number;
    capability_profile: unknown;
    accountability_state: string;
    risk_envelope: {
      allowed_action_classes: string[];
      requires_protocol_simulation: boolean;
      max_credential_age_seconds: number;
      monitoring_level?: string;
    };
    report_hash: string;
    score_commitment: string;
    sas_attestation: unknown;
  };
  commitment_material: {
    salt: string;
    score_commitment: string;
  };
  privacy_checks: {
    parent_wallet_in_report: boolean;
    parent_wallet_stored_on_chain: boolean;
  };
  data_sources: unknown[];
  scoring_depth?: unknown;
  report: unknown;
}

function printSummary(output: ScoreWalletOutput) {
  const behavior = output.behavior_profile;
  const parentContext = output.parent_reputation_context;
  const agentIdentity = output.agent_reputation_identity;
  const recent = behavior?.recent_window;
  const envelope = output.oars_result.risk_envelope;
  const penalties = output.merged_penalties.map((penalty) => `${penalty.code}:${penalty.value}`);
  const sources = output.data_sources
    .map((source) => {
      if (typeof source === "string") {
        return source;
      }
      if (isRecord(source) && typeof source.name === "string") {
        return source.query_window ? `${source.name}(${source.query_window})` : source.name;
      }
      return "unknown";
    })
    .join(", ");

  console.log([
    "Ori OARS Wallet Score",
    `Cluster: ${output.cluster}`,
    `Agent: ${output.agent_wallet}${output.generated_agent ? " (generated)" : ""}`,
    `Score: ${output.oars_result.score} | Tier: ${output.oars_result.score_tier} | Risk band: ${output.oars_result.risk_band} | Confidence: ${output.oars_result.confidence}`,
    `Behavior: ${behavior?.archetype ?? "not_classified"}`,
    recent
      ? `Recent window: ${recent.transactions} txs, ${recent.active_days} active day(s), ${formatBps(recent.failed_ratio_bps)} failed, ${recent.protocol_interactions} protocol surfaces`
      : "Recent window: unavailable",
    `Interpretation: ${(behavior?.interpretation ?? ["no_behavior_profile"]).join(", ")}`,
    `Parent context: capital=${parentContext.capital_depth_band}, execution=${parentContext.execution_quality}, sybil=${parentContext.sybil_risk}, roles=${parentContext.defi_roles.length > 0 ? parentContext.defi_roles.join(",") : "none"}`,
    `Agent identity: ${agentIdentity.identity_state}, backing=${agentIdentity.backing_quality}, mandate_fit=${agentIdentity.mandate_fit}`,
    `Controls: ${(behavior?.recommended_controls ?? envelope.allowed_action_classes).join(", ")}`,
    `Risk envelope: allowed=${envelope.allowed_action_classes.join(", ")}, simulation=${String(envelope.requires_protocol_simulation)}, monitoring=${envelope.monitoring_level ?? "unspecified"}`,
    `Features: capital=${output.merged_features.capital_depth}, maturity=${output.merged_features.wallet_maturity}, activity=${output.merged_features.activity_consistency}, protocol=${output.merged_features.protocol_quality}, accountability=${output.merged_features.ori_accountability}`,
    `Penalties: ${penalties.length > 0 ? penalties.join(", ") : "none"}`,
    `Sources: ${sources}`,
    `Privacy: parent_in_report=${String(output.privacy_checks.parent_wallet_in_report)}, parent_on_chain=${String(output.privacy_checks.parent_wallet_stored_on_chain)}`,
    `Report hash: ${output.oars_result.report_hash}`,
    `Score commitment: ${output.oars_result.score_commitment}`,
  ].join("\n"));
}

function formatBps(value: number): string {
  return `${(value / 100).toFixed(2)}%`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseArgs(args: string[]): CliOptions {
  const raw = new Map<string, string | boolean>();

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (!arg.startsWith("--")) {
      throw new Error(`unexpected positional argument: ${arg}`);
    }

    const [flag, inlineValue] = arg.slice(2).split("=", 2);
    if ([
      "help",
      "skip-dune-sim",
      "skip-helius",
      "skip-goldrush",
      "goldrush-include-transactions",
      "skip-solana-rpc",
      "summary",
    ].includes(flag)) {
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

  const cluster = stringValue(raw, "cluster") ?? "devnet";
  if (!isCluster(cluster)) {
    throw new Error("--cluster must be localnet, devnet, or mainnet-beta");
  }

  const parent = stringValue(raw, "parent");
  if (!parent) {
    throw new Error("--parent is required");
  }

  const mandateMode = stringValue(raw, "mandate-mode") ?? "private_disclosed";
  if (!isMandateMode(mandateMode)) {
    throw new Error("--mandate-mode is invalid");
  }

  return {
    cluster,
    rpcUrl: stringValue(raw, "rpc-url"),
    parent,
    agent: stringValue(raw, "agent"),
    context: stringValue(raw, "context"),
    mandate: stringValue(raw, "mandate"),
    mandateJson: stringValue(raw, "mandate-json"),
    mandateMode,
    duneSimJson: stringValue(raw, "dune-sim-json"),
    duneSimApiKey: stringValue(raw, "dune-sim-api-key") ?? process.env.DUNE_SIM_API_KEY ?? process.env.SIM_API_KEY,
    duneSimChains: stringValue(raw, "dune-sim-chains") ?? "solana",
    duneSimTransactionLimit: integerValue(raw, "dune-sim-transaction-limit") ?? 1000,
    duneSimTransactionPages: integerValue(raw, "dune-sim-transaction-pages") ?? 3,
    skipDuneSim: Boolean(raw.get("skip-dune-sim") ?? false),
    heliusJson: stringValue(raw, "helius-json"),
    heliusApiKey: stringValue(raw, "helius-api-key") ?? process.env.HELIUS_API_KEY,
    heliusTransactionLimit: integerValue(raw, "helius-transaction-limit") ?? 100,
    heliusTransactionPages: integerValue(raw, "helius-transaction-pages") ?? 2,
    skipHelius: Boolean(raw.get("skip-helius") ?? false),
    goldrushJson: stringValue(raw, "goldrush-json"),
    goldrushApiKey: stringValue(raw, "goldrush-api-key") ?? process.env.GOLDRUSH_API_KEY ?? process.env.COVALENT_API_KEY,
    goldrushChain: stringValue(raw, "goldrush-chain") ?? "solana-mainnet",
    goldrushIncludeTransactions: Boolean(raw.get("goldrush-include-transactions") ?? false),
    skipGoldrush: Boolean(raw.get("skip-goldrush") ?? false),
    solanaRpcJson: stringValue(raw, "solana-rpc-json"),
    skipSolanaRpc: Boolean(raw.get("skip-solana-rpc") ?? false),
    oriHistoryJson: stringValue(raw, "ori-history-json"),
    credentialId: stringValue(raw, "credential-id"),
    scopeNullifier: stringValue(raw, "scope-nullifier"),
    protocolId: stringValue(raw, "protocol-id"),
    algorithmHash: stringValue(raw, "algorithm-hash"),
    issuedAt: integerValue(raw, "issued-at") ?? Math.floor(Date.now() / 1000),
    expiresInSeconds: integerValue(raw, "expires-in-seconds") ?? 7 * 24 * 60 * 60,
    summary: Boolean(raw.get("summary") ?? false),
    help: Boolean(raw.get("help") ?? false),
  };
}

function readonlyProvider(connection: web3.Connection): AnchorProvider {
  const keypair = web3.Keypair.generate();
  const wallet = {
    publicKey: keypair.publicKey,
    signTransaction: async <T>(transaction: T) => transaction,
    signAllTransactions: async <T>(transactions: T[]) => transactions,
  };

  return new AnchorProvider(connection, wallet as any, { commitment: "confirmed" });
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

function loadMandate(options: CliOptions, contextHash: Uint8Array): CommitmentInput {
  if (options.mandateJson) {
    return readJson<CommitmentInput>(options.mandateJson);
  }

  return {
    standard: "ori-mandate-v0",
    version: "0.1",
    mandate_context_mode: options.mandateMode,
    context_hash: bytesToHex(contextHash),
    allowed_action_classes: ["read", "quote", "propose", "rebalance_small"],
    policy_commitment: options.mandate ?? "score-wallet capability assessment",
    created_at: options.issuedAt,
  };
}

function readJson<T>(path: string): T {
  if (!existsSync(path)) {
    throw new Error(`JSON file not found: ${path}`);
  }

  return JSON.parse(readFileSync(path, "utf8")) as T;
}

function parseJsonOrString(value: string): CommitmentInput {
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

function defaultRpcUrl(cluster: Cluster): string {
  switch (cluster) {
    case "localnet":
      return "http://127.0.0.1:8899";
    case "devnet":
      return "https://api.devnet.solana.com";
    case "mainnet-beta":
      return "https://api.mainnet-beta.solana.com";
  }
}

function bytes32Option(value: string | undefined, fallbackLabel: string): Uint8Array {
  const source = value ?? fallbackLabel;
  if (/^(0x)?[0-9a-fA-F]{64}$/.test(source)) {
    return new Uint8Array(Buffer.from(source.startsWith("0x") ? source.slice(2) : source, "hex"));
  }

  return sha256Bytes(Buffer.from(source, "utf8"));
}

function random32(): Uint8Array {
  return new Uint8Array(randomBytes(32));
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
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    throw new Error(`--${key} must be a non-negative safe integer`);
  }

  return parsed;
}

function isCluster(value: string): value is Cluster {
  return value === "localnet" || value === "devnet" || value === "mainnet-beta";
}

function isMandateMode(value: string): value is OarsMandateContextMode {
  return ["public_declared", "private_disclosed", "commitment_only", "missing_or_unstable"].includes(value);
}

function printUsage() {
  console.log(`Ori wallet scoring

Usage:
  npm run score:wallet -- --cluster devnet --parent <parent-pubkey> --agent <agent-pubkey>
  DUNE_SIM_API_KEY=<key> npm run score:wallet -- --cluster mainnet-beta --parent <parent-pubkey> --agent <agent-pubkey>

Options:
  --cluster localnet|devnet|mainnet-beta
  --rpc-url <url>
  --parent <public-key>                  required
  --agent <public-key>                   generated if omitted
  --context <string-or-json>
  --mandate <string-or-json>
  --mandate-json <path>
  --mandate-mode public_declared|private_disclosed|commitment_only|missing_or_unstable
  --dune-sim-api-key <key>              or DUNE_SIM_API_KEY/SIM_API_KEY
  --dune-sim-chains <chains>             default solana
  --dune-sim-transaction-limit <count>   default 1000
  --dune-sim-transaction-pages <count>   default 3
  --dune-sim-json <path>
  --skip-dune-sim
  --helius-api-key <key>                 or HELIUS_API_KEY
  --helius-transaction-limit <count>      default 100
  --helius-transaction-pages <count>      default 2
  --helius-json <path>
  --skip-helius
  --goldrush-api-key <key>               or GOLDRUSH_API_KEY/COVALENT_API_KEY
  --goldrush-chain <chain-name>           default solana-mainnet
  --goldrush-include-transactions         opt into GoldRush transaction endpoints
  --goldrush-json <path>
  --skip-goldrush
  --solana-rpc-json <path>
  --skip-solana-rpc
  --ori-history-json <path>
  --credential-id <hex32>
  --scope-nullifier <hex32>
  --protocol-id <hex32>
  --algorithm-hash <hex32-or-label>
  --issued-at <unix-seconds>
  --expires-in-seconds <seconds>
  --summary                            print compact operator summary instead of JSON

This command is read-only. It does not sign or send transactions.
`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
