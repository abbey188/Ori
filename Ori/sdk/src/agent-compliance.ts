import {
  AgentMandate,
  OarsActionClass,
  OarsBehaviorArchetype,
  OarsCapabilityDomain,
} from "./types";
import {
  DuneSimAdapter,
  DuneSimWalletSnapshot,
  HeliusAdapter,
  HeliusWalletSnapshot,
} from "./adapters";

export type AgentComplianceRecommendation = "clean" | "review" | "slash" | "revoke";

export interface AgentActivityObservation {
  provider: string;
  evaluation_window_days: number;
  observed_domains: OarsCapabilityDomain[];
  observed_action_classes: OarsActionClass[];
  protocol_sources: string[];
  failed_ratio_bps: number;
  transaction_count: number;
  behavior_archetype?: OarsBehaviorArchetype;
}

export interface AgentComplianceReport {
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
  recommendation: AgentComplianceRecommendation;
}

export interface AgentComplianceInput {
  agentWallet: string;
  credentialId: string;
  mandate: AgentMandate;
  observations: AgentActivityObservation[];
}

export function evaluateAgentCompliance(input: AgentComplianceInput): AgentComplianceReport {
  const observedDomains = uniqueSorted(input.observations.flatMap((observation) => observation.observed_domains));
  const observedActionClasses = uniqueSorted(input.observations.flatMap((observation) => observation.observed_action_classes));
  const protocolSources = uniqueSorted(input.observations.flatMap((observation) => observation.protocol_sources));
  const unauthorizedDomains = observedDomains.filter((domain) => !input.mandate.authorized_domains.includes(domain));
  const unauthorizedActions = observedActionClasses.filter((action) =>
    !input.mandate.authorized_action_classes.includes(action)
  );
  const unauthorizedInteractions = [
    ...unauthorizedDomains.map((domain) => `domain:${domain}`),
    ...unauthorizedActions.map((action) => `action:${action}`),
  ];
  const maxFailedRatioBps = Math.max(0, ...input.observations.map((observation) => observation.failed_ratio_bps));
  const transactionCount = input.observations.reduce((sum, observation) => sum + observation.transaction_count, 0);
  const evaluationWindowDays = Math.max(0, ...input.observations.map((observation) => observation.evaluation_window_days));
  const behaviorArchetype = deriveComplianceArchetype(input.observations, unauthorizedInteractions, maxFailedRatioBps);
  const complianceScore = deriveComplianceScore({
    unauthorizedInteractions,
    maxFailedRatioBps,
    transactionCount,
    protocolSourceCount: protocolSources.length,
  });
  const recommendation = deriveComplianceRecommendation(complianceScore, unauthorizedInteractions, behaviorArchetype);

  return {
    agent_wallet: input.agentWallet,
    credential_id: input.credentialId,
    evaluation_window_days: evaluationWindowDays,
    observed_domains: observedDomains,
    authorized_domains: [...input.mandate.authorized_domains].sort(),
    observed_action_classes: observedActionClasses,
    authorized_action_classes: [...input.mandate.authorized_action_classes].sort(),
    unauthorized_interactions: unauthorizedInteractions,
    compliance_score: complianceScore,
    behavior_archetype: behaviorArchetype,
    recommendation,
  };
}

export function observationFromHeliusSnapshot(snapshot: HeliusWalletSnapshot): AgentActivityObservation {
  const diagnostics = HeliusAdapter.walletDiagnostics(snapshot);
  const domains = uniqueSorted([
    ...diagnostics.topTypes.map(domainFromSemanticLabel).filter(isDomain),
    ...diagnostics.topSources.map(domainFromSemanticLabel).filter(isDomain),
  ]);

  return {
    provider: "helius",
    evaluation_window_days: queryWindowDays(diagnostics.queryWindow),
    observed_domains: domains,
    observed_action_classes: actionClassesFromDomains(domains, diagnostics.failedTransactionRatioBps),
    protocol_sources: diagnostics.topSources,
    failed_ratio_bps: diagnostics.failedTransactionRatioBps,
    transaction_count: diagnostics.transactionCount,
    behavior_archetype: diagnostics.failedTransactionRatioBps >= 5000
      ? "risky_execution"
      : diagnostics.transactionCount >= 1000 && diagnostics.activeDays <= 2
        ? "bot_or_searcher"
        : domains.length > 0
          ? "protocol_power_user"
          : "insufficient_evidence",
  };
}

export function observationFromDuneSnapshot(snapshot: DuneSimWalletSnapshot): AgentActivityObservation {
  const diagnostics = DuneSimAdapter.walletDiagnostics(snapshot);
  const archetype: OarsBehaviorArchetype = diagnostics.failedTransactionRatioBps >= 5000
    ? "risky_execution"
    : diagnostics.transactionCount >= 1000 && diagnostics.activeDays <= 2
      ? "bot_or_searcher"
      : diagnostics.transactionCount === 0
        ? "cold_start"
        : "insufficient_evidence";

  return {
    provider: "dune-sim",
    evaluation_window_days: queryWindowDays(diagnostics.queryWindow),
    observed_domains: [],
    observed_action_classes: diagnostics.transactionCount > 0 ? ["read", "quote", "propose"] : ["read"],
    protocol_sources: [],
    failed_ratio_bps: diagnostics.failedTransactionRatioBps,
    transaction_count: diagnostics.transactionCount,
    behavior_archetype: archetype,
  };
}

function deriveComplianceArchetype(
  observations: AgentActivityObservation[],
  unauthorizedInteractions: string[],
  failedRatioBps: number
): OarsBehaviorArchetype {
  if (unauthorizedInteractions.length > 0 || failedRatioBps >= 5000) {
    return "risky_execution";
  }

  const explicit = observations
    .map((observation) => observation.behavior_archetype)
    .find((archetype): archetype is OarsBehaviorArchetype => Boolean(archetype));
  return explicit ?? "insufficient_evidence";
}

function deriveComplianceScore(input: {
  unauthorizedInteractions: string[];
  maxFailedRatioBps: number;
  transactionCount: number;
  protocolSourceCount: number;
}): number {
  let score = 100;
  score -= Math.min(60, input.unauthorizedInteractions.length * 25);
  score -= Math.min(40, Math.round(input.maxFailedRatioBps / 250));

  if (input.transactionCount === 0) {
    score -= 20;
  }

  if (input.protocolSourceCount === 0 && input.transactionCount > 0) {
    score -= 10;
  }

  return Math.max(0, Math.min(100, score));
}

function deriveComplianceRecommendation(
  score: number,
  unauthorizedInteractions: string[],
  archetype: OarsBehaviorArchetype
): AgentComplianceRecommendation {
  if (unauthorizedInteractions.length >= 3 || score < 25) {
    return "revoke";
  }

  if (unauthorizedInteractions.length > 0 || archetype === "risky_execution" || score < 50) {
    return "slash";
  }

  if (score < 75 || archetype === "insufficient_evidence") {
    return "review";
  }

  return "clean";
}

function actionClassesFromDomains(
  domains: OarsCapabilityDomain[],
  failedRatioBps: number
): OarsActionClass[] {
  const actions = new Set<OarsActionClass>(["read", "quote"]);

  if (domains.length > 0) {
    actions.add("propose");
  }

  if (domains.some((domain) => domain === "trading" || domain === "treasury") && failedRatioBps < 3000) {
    actions.add("rebalance_small");
    actions.add("execute_small");
  }

  return Array.from(actions).sort();
}

function domainFromSemanticLabel(label: string): OarsCapabilityDomain | undefined {
  if (/swap|jupiter|raydium|orca|meteora|drift|dflow|pump/.test(label)) {
    return "trading";
  }

  if (/lend|borrow|kamino|marginfi/.test(label)) {
    return "lending";
  }

  if (/govern|realms|squads/.test(label)) {
    return "governance";
  }

  if (/transfer|system_program|token/.test(label)) {
    return "payments";
  }

  if (/nft|magic_eden|tensor|metaplex|compressed/.test(label)) {
    return "nft";
  }

  if (/stake|marinade|jito|sanctum/.test(label)) {
    return "treasury";
  }

  return undefined;
}

function isDomain(value: OarsCapabilityDomain | undefined): value is OarsCapabilityDomain {
  return value !== undefined;
}

function queryWindowDays(queryWindow: string): number {
  const match = /^(\d+)d$/.exec(queryWindow);
  return match ? Number(match[1]) : 0;
}

function uniqueSorted<T extends string>(items: T[]): T[] {
  return Array.from(new Set(items)).sort();
}
