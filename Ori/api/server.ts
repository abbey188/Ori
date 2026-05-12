import { createServer, IncomingMessage, ServerResponse } from "http";
import { spawn } from "child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import { AnchorProvider, web3 } from "@coral-xyz/anchor";

import {
  evaluateAgentCompliance,
  observationFromDuneSnapshot,
  observationFromHeliusSnapshot,
} from "../sdk/src/agent-compliance";
import { DuneSimAdapter, HeliusAdapter } from "../sdk/src/adapters";
import {
  authorityStatusName,
  derivePermittedActionClasses,
} from "../sdk/src/authority-reputation";
import { OriClient } from "../sdk/src/client";
import { ORI_PROGRAM_ID, STATUS_ACTIVE } from "../sdk/src/constants";
import { bytesToHex, deriveAgentMandateHash, hexToBytes, isHex32 } from "../sdk/src/crypto";
import { validateCredentialPresentation } from "../sdk/src/oars";
import { deriveCredentialPda } from "../sdk/src/pdas";
import { deriveAgentReputationIdentity } from "../sdk/src/reputation";
import { AgentMandate } from "../sdk/src/types";
import { loadLocalEnv } from "../scripts/local-env";

loadLocalEnv();

type JsonRecord = Record<string, unknown>;

interface ApiConfig {
  cluster: "localnet" | "devnet" | "mainnet-beta";
  rpcUrl: string;
  port: number;
  webhookRegistryPath: string;
}

const config = loadConfig();

const server = createServer(async (request, response) => {
  try {
    await route(request, response);
  } catch (error) {
    writeJson(response, error instanceof HttpError ? error.status : 500, {
      error: error instanceof Error ? error.message : String(error),
    });
  }
});

server.on("error", (error: NodeJS.ErrnoException) => {
  if (error.code === "EADDRINUSE") {
    console.error(
      `Ori API port ${config.port} is already in use. Stop the existing server or set ORI_API_PORT to another port.`
    );
    process.exit(1);
  }

  console.error(error);
  process.exit(1);
});

server.listen(config.port, () => {
  console.log(`Ori API listening on http://127.0.0.1:${config.port}`);
});

async function route(request: IncomingMessage, response: ServerResponse) {
  const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "127.0.0.1"}`);

  if (request.method === "GET" && url.pathname === "/health") {
    writeJson(response, 200, { ok: true, cluster: config.cluster, rpc_url: config.rpcUrl });
    return;
  }

  if (request.method === "GET" && url.pathname === "/v1/score") {
    await handleScore(url, response);
    return;
  }

  const credentialMatch = /^\/v1\/credential\/([^/]+)$/.exec(url.pathname);
  const credentialAuthorityMatch = /^\/v1\/credential\/([^/]+)\/authority$/.exec(url.pathname);
  if (request.method === "GET" && credentialAuthorityMatch) {
    await handleCredentialAuthority(credentialAuthorityMatch[1], response);
    return;
  }

  if (request.method === "GET" && credentialMatch) {
    await handleCredential(credentialMatch[1], response);
    return;
  }

  const authorityMatch = /^\/v1\/authority\/([^/]+)$/.exec(url.pathname);
  if (request.method === "GET" && authorityMatch) {
    await handleAuthority(authorityMatch[1], response);
    return;
  }

  if (request.method === "POST" && url.pathname === "/v1/verify") {
    await handleVerify(await readJsonBody(request), response);
    return;
  }

  if (request.method === "POST" && url.pathname === "/v1/presentation/verify") {
    await handlePresentationVerify(await readJsonBody(request), response);
    return;
  }

  if (request.method === "POST" && url.pathname === "/v1/compliance") {
    await handleCompliance(await readJsonBody(request), response);
    return;
  }

  if (request.method === "POST" && url.pathname === "/v1/webhooks/register") {
    await handleWebhookRegister(await readJsonBody(request), response);
    return;
  }

  writeJson(response, 404, { error: "not_found" });
}

async function handleScore(url: URL, response: ServerResponse) {
  try {
    const parent = requiredParam(url, "parent");
    const agent = requiredParam(url, "agent");
    const args = [
      ".tmp/demo-build/scripts/score-wallet.js",
      "--cluster",
      config.cluster,
      "--rpc-url",
      config.rpcUrl,
      "--parent",
      parent,
      "--agent",
      agent,
    ];

    appendOptional(url, args, "context");
    appendOptional(url, args, "mandate");
    appendOptional(url, args, "mandate-mode");
    appendOptional(url, args, "dune-sim-transaction-limit");
    appendOptional(url, args, "dune-sim-transaction-pages");
    appendOptional(url, args, "helius-transaction-limit");
    appendOptional(url, args, "helius-transaction-pages");

    const output = await runNodeJson(args);
    writeJson(response, 200, output);
  } catch (error) {
    if (error instanceof HttpError) {
      throw error;
    }
    writeJson(response, 502, { error: error instanceof Error ? error.message : String(error) });
  }
}

async function handleCredential(rawCredentialId: string, response: ServerResponse) {
  if (!isHex32(rawCredentialId)) {
    writeJson(response, 400, { error: "credential id must be hex32" });
    return;
  }

  const client = clientForReadonlyConnection();
  const credentialPda = deriveCredentialPda(rawCredentialId)[0];
  const credential = await client.fetchCredential(rawCredentialId) as any;
  const authorityHash = Uint8Array.from(credential.authorityHash);
  const authorityRep = await client.fetchAuthorityReputationNullable(authorityHash) as any;
  const authorityStatus = authorityRep?.authorityStatus ?? "missing";
  writeJson(response, 200, {
    credential_id: rawCredentialId,
    credential_pda: credentialPda.toBase58(),
    status: credential.status,
    is_active: credential.status === STATUS_ACTIVE,
    agent_wallet: credential.agentWallet?.toBase58?.() ?? String(credential.agentWallet),
    score_tier: credential.scoreTier,
    risk_band: credential.riskBand,
    mandate_hash: bytesToHex(Uint8Array.from(credential.mandateHash)),
    scope_hash: bytesToHex(Uint8Array.from(credential.scopeHash)),
    expires_at: numberLike(credential.expiresAt),
    permitted_action_classes: typeof authorityStatus === "number"
      ? derivePermittedActionClasses(credential.scoreTier, credential.riskBand, authorityStatus)
      : [],
    authority_reputation: authorityReputationResponse(client, authorityHash, authorityRep),
  });
}

async function handleAuthority(rawAuthorityHash: string, response: ServerResponse) {
  if (!isHex32(rawAuthorityHash)) {
    writeJson(response, 400, { error: "authority hash must be hex32" });
    return;
  }

  const client = clientForReadonlyConnection();
  const authorityHash = hexToBytes(rawAuthorityHash);
  const authorityRep = await client.fetchAuthorityReputationNullable(authorityHash) as any;
  if (!authorityRep) {
    writeJson(response, 404, {
      error: "authority_reputation_not_found",
      authority_hash: rawAuthorityHash,
      authority_rep: client.authorityReputationPda(authorityHash).toBase58(),
    });
    return;
  }

  writeJson(response, 200, authorityReputationResponse(client, authorityHash, authorityRep));
}

async function handleCredentialAuthority(rawCredentialId: string, response: ServerResponse) {
  if (!isHex32(rawCredentialId)) {
    writeJson(response, 400, { error: "credential id must be hex32" });
    return;
  }

  const client = clientForReadonlyConnection();
  const credential = await client.fetchCredential(rawCredentialId) as any;
  const authorityHash = Uint8Array.from(credential.authorityHash);
  const authorityRep = await client.fetchAuthorityReputationNullable(authorityHash) as any;
  if (!authorityRep) {
    writeJson(response, 404, {
      error: "authority_reputation_not_found",
      credential_id: rawCredentialId,
      authority_hash: bytesToHex(authorityHash),
      authority_rep: client.authorityReputationPda(authorityHash).toBase58(),
    });
    return;
  }

  writeJson(response, 200, {
    credential_id: rawCredentialId,
    ...authorityReputationResponse(client, authorityHash, authorityRep),
  });
}

async function handleVerify(body: JsonRecord, response: ServerResponse) {
  const credentialId = stringField(body, "credentialId");
  const agentWallet = stringField(body, "agentWallet");

  if (!isHex32(credentialId)) {
    writeJson(response, 400, { error: "credentialId must be hex32" });
    return;
  }

  const client = clientForReadonlyConnection();
  const credentialPda = deriveCredentialPda(credentialId)[0];
  const credential = await client.fetchCredential(credentialId) as any;
  const authorityHash = Uint8Array.from(credential.authorityHash);
  const authorityRep = await client.fetchAuthorityReputationNullable(authorityHash) as any;
  const agentMatches = (credential.agentWallet?.toBase58?.() ?? String(credential.agentWallet)) === agentWallet;
  const expiresAt = numberLike(credential.expiresAt);
  const expiresAtNumber = Number(expiresAt);
  const notExpired = expiresAtNumber === 0 || expiresAtNumber > Math.floor(Date.now() / 1000);
  const notFrozen = credential.status !== 2;
  const notRevoked = credential.status !== 1;
  const notSlashed = Number(numberLike(credential.slashCount)) === 0;
  const protocolValid = credential.status === STATUS_ACTIVE && agentMatches && notExpired;
  const authorityStatus = authorityRep?.authorityStatus ?? "missing";
  const authorityAcceptable = authorityStatus === 0;
  const permittedActionClasses = typeof authorityStatus === "number"
    ? derivePermittedActionClasses(credential.scoreTier, credential.riskBand, authorityStatus)
    : [];
  let simulation: unknown = "not_requested";
  if (body.simulate === true) {
    try {
      simulation = (await client.verifyCredential({
        credentialId: hexToBytes(credentialId),
        agentWallet,
        authorityHash,
        credential: credentialPda,
      }).simulate({ commitment: "confirmed" })).raw;
    } catch (error) {
      simulation = {
        ok: false,
        error: detailedErrorMessage(error),
      };
    }
  }

  writeJson(response, 200, {
    is_valid: protocolValid,
    authority_acceptable: authorityAcceptable,
    policy_valid: protocolValid && authorityAcceptable,
    agent_match: agentMatches,
    not_expired: notExpired,
    not_frozen: notFrozen,
    not_revoked: notRevoked,
    not_slashed: notSlashed,
    credential_id: credentialId,
    credential_pda: credentialPda.toBase58(),
    score_tier: credential.scoreTier,
    risk_band: credential.riskBand,
    permitted_action_classes: permittedActionClasses,
    status: credential.status,
    expires_at: expiresAt,
    authority_reputation: authorityReputationResponse(client, authorityHash, authorityRep),
    simulation,
  });
}

async function handlePresentationVerify(body: JsonRecord, response: ServerResponse) {
  const presentation = isRecord(body.presentation) ? body.presentation : body;
  const errors = validateCredentialPresentation(presentation);

  writeJson(response, errors.length === 0 ? 200 : 400, {
    is_valid: errors.length === 0,
    errors,
    credential_id: isRecord(presentation) ? presentation.credential_id : undefined,
    agent_wallet: isRecord(presentation) ? presentation.agent_wallet : undefined,
    verify_at: isRecord(presentation) ? presentation.verify_at : undefined,
  });
}

async function handleCompliance(body: JsonRecord, response: ServerResponse) {
  const agentWallet = stringField(body, "agentWallet");
  const credentialId = stringField(body, "credentialId");
  if (!isHex32(credentialId)) {
    writeJson(response, 400, { error: "credentialId must be hex32" });
    return;
  }

  const mandate = mandateField(body, "mandate");
  if (mandate.agent_wallet !== agentWallet) {
    writeJson(response, 400, { error: "mandate.agent_wallet must match agentWallet" });
    return;
  }

  const observations = [];
  const sourceErrors: string[] = [];

  const duneSimApiKey = process.env.DUNE_SIM_API_KEY ?? process.env.SIM_API_KEY;
  if (duneSimApiKey) {
    try {
      const snapshot = await DuneSimAdapter.fetchWalletSnapshot(agentWallet, {
        apiKey: duneSimApiKey,
        transactionLimit: numberField(body, "duneSimTransactionLimit", 1000),
        transactionPages: numberField(body, "duneSimTransactionPages", 3),
        includeBalances: false,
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
        cluster: config.cluster === "devnet" ? "devnet" : "mainnet-beta",
        limit: numberField(body, "heliusTransactionLimit", 100),
        pages: numberField(body, "heliusTransactionPages", 2),
      });
      observations.push(observationFromHeliusSnapshot(snapshot));
    } catch (error) {
      sourceErrors.push(`helius:${error instanceof Error ? error.message : String(error)}`);
    }
  } else {
    sourceErrors.push("helius:missing_api_key");
  }

  if (observations.length === 0) {
    writeJson(response, 502, {
      error: "no compliance observations available",
      source_errors: sourceErrors,
    });
    return;
  }

  const report = evaluateAgentCompliance({
    agentWallet,
    credentialId,
    mandate,
    observations,
  });

  writeJson(response, 200, {
    report,
    agent_reputation_identity: deriveAgentReputationIdentity({
      mandate,
      complianceReport: report,
    }),
    observations,
    source_errors: sourceErrors,
    mandate_hash: bytesToHex(deriveAgentMandateHash(mandate)),
  });
}

async function handleWebhookRegister(body: JsonRecord, response: ServerResponse) {
  const protocolId = stringField(body, "protocolId");
  const webhookUrl = stringField(body, "webhookUrl");
  const secret = stringField(body, "secret");

  if (!isHex32(protocolId)) {
    writeJson(response, 400, { error: "protocolId must be hex32" });
    return;
  }

  try {
    const parsed = new URL(webhookUrl);
    if (parsed.protocol !== "https:" && parsed.hostname !== "127.0.0.1" && parsed.hostname !== "localhost") {
      writeJson(response, 400, { error: "webhookUrl must be https, localhost, or 127.0.0.1" });
      return;
    }
  } catch {
    writeJson(response, 400, { error: "webhookUrl must be a valid URL" });
    return;
  }

  const registry = readWebhookRegistry(config.webhookRegistryPath);
  const existing = registry.find((entry) => entry.protocolId === protocolId && entry.webhookUrl === webhookUrl);
  if (existing) {
    existing.secret = secret;
  } else {
    registry.push({ protocolId, webhookUrl, secret });
  }
  writeWebhookRegistry(config.webhookRegistryPath, registry);

  writeJson(response, 200, {
    registered: true,
    protocol_id: protocolId,
    webhook_url: webhookUrl,
    registry_path: config.webhookRegistryPath,
  });
}

function clientForReadonlyConnection(): OriClient {
  const connection = new web3.Connection(config.rpcUrl, "confirmed");
  const keypair = web3.Keypair.generate();
  const wallet = {
    publicKey: keypair.publicKey,
    signTransaction: async <T>(transaction: T) => transaction,
    signAllTransactions: async <T>(transactions: T[]) => transactions,
  };
  const provider = new AnchorProvider(connection, wallet as any, { commitment: "confirmed" });
  return OriClient.fromProvider(provider, ORI_PROGRAM_ID);
}

function requiredParam(url: URL, name: string): string {
  const value = url.searchParams.get(name);
  if (!value) {
    throw new HttpError(400, `${name} is required`);
  }
  return value;
}

function appendOptional(url: URL, args: string[], name: string) {
  const value = url.searchParams.get(name);
  if (value !== null && value.length > 0) {
    args.push(`--${name}`, value);
  }
}

function runNodeJson(args: string[]): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, {
      cwd: process.cwd(),
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("close", (code) => {
      if (code !== 0) {
        reject(new Error(stderr.trim() || `score process exited with ${code}`));
        return;
      }
      try {
        resolve(JSON.parse(stdout));
      } catch {
        reject(new Error("score process did not return JSON"));
      }
    });
  });
}

function readJsonBody(request: IncomingMessage): Promise<JsonRecord> {
  return new Promise((resolve, reject) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk.toString();
      if (body.length > 1_000_000) {
        reject(new Error("request body too large"));
      }
    });
    request.on("end", () => {
      try {
        const parsed = body.length === 0 ? {} : JSON.parse(body);
        if (!isRecord(parsed)) {
          reject(new Error("request body must be a JSON object"));
          return;
        }
        resolve(parsed);
      } catch (error) {
        reject(error);
      }
    });
  });
}

function writeJson(response: ServerResponse, status: number, body: unknown) {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(body, null, 2));
}

interface WebhookRegistryEntry {
  protocolId: string;
  webhookUrl: string;
  secret: string;
}

function readWebhookRegistry(path: string): WebhookRegistryEntry[] {
  if (!existsSync(path)) {
    return [];
  }

  const parsed = JSON.parse(readFileSync(path, "utf8"));
  if (!Array.isArray(parsed)) {
    throw new HttpError(500, "webhook registry must be a JSON array");
  }
  return parsed as WebhookRegistryEntry[];
}

function writeWebhookRegistry(path: string, registry: WebhookRegistryEntry[]) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(registry, null, 2)}\n`);
}

function loadConfig(): ApiConfig {
  const cluster = process.env.ORI_API_CLUSTER ?? "devnet";
  if (cluster !== "localnet" && cluster !== "devnet" && cluster !== "mainnet-beta") {
    throw new Error("ORI_API_CLUSTER must be localnet, devnet, or mainnet-beta");
  }

  return {
    cluster,
    rpcUrl: process.env.ORI_API_RPC_URL ?? defaultRpcUrl(cluster),
    port: Number(process.env.ORI_API_PORT ?? 8787),
    webhookRegistryPath: process.env.ORI_WEBHOOK_REGISTRY ?? join(process.cwd(), ".tmp", "ori-webhooks.json"),
  };
}

function defaultRpcUrl(cluster: ApiConfig["cluster"]): string {
  switch (cluster) {
    case "localnet":
      return "http://127.0.0.1:8899";
    case "devnet":
      return "https://api.devnet.solana.com";
    case "mainnet-beta":
      return "https://api.mainnet-beta.solana.com";
  }
}

function stringField(body: JsonRecord, name: string): string {
  const value = body[name];
  if (typeof value !== "string" || value.length === 0) {
    throw new HttpError(400, `${name} is required`);
  }
  return value;
}

function numberField(body: JsonRecord, name: string, fallback: number): number {
  const value = body[name];
  if (value === undefined) {
    return fallback;
  }

  if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0) {
    throw new HttpError(400, `${name} must be a positive integer`);
  }

  return value;
}

function mandateField(body: JsonRecord, name: string): AgentMandate {
  const value = body[name];
  if (!isRecord(value)) {
    throw new HttpError(400, `${name} is required`);
  }

  const mandate = value as unknown as AgentMandate;
  try {
    deriveAgentMandateHash(mandate);
  } catch (error) {
    throw new HttpError(400, `${name} is invalid: ${error instanceof Error ? error.message : String(error)}`);
  }
  return mandate;
}

function numberLike(value: unknown): number | string {
  if (typeof value === "number" || typeof value === "string") {
    return value;
  }
  if (isRecord(value) && typeof value.toString === "function") {
    return value.toString();
  }
  return String(value);
}

function detailedErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }

  const details = error as Record<string, unknown>;
  if (details?.simulationResponse !== undefined) {
    return JSON.stringify(details.simulationResponse);
  }

  return String(error);
}

function authorityReputationResponse(
  client: OriClient,
  authorityHash: Uint8Array,
  authorityRep: any | null
) {
  const authorityStatus = authorityRep?.authorityStatus ?? "missing";
  return {
    authority_hash: bytesToHex(authorityHash),
    authority_rep: client.authorityReputationPda(authorityHash).toBase58(),
    authority_status: authorityStatus,
    authority_status_name: typeof authorityStatus === "number" ? authorityStatusName(authorityStatus) : "missing",
    total_credentials_issued: authorityRep ? numberLike(authorityRep.totalCredentialsIssued) : "missing",
    active_credentials: authorityRep ? numberLike(authorityRep.activeCredentials) : "missing",
    total_slashes: authorityRep ? numberLike(authorityRep.totalSlashes) : "missing",
    severe_slashes: authorityRep ? numberLike(authorityRep.severeSlashes) : "missing",
    warning_slashes: authorityRep ? numberLike(authorityRep.warningSlashes) : "missing",
    risk_slashes: authorityRep ? numberLike(authorityRep.riskSlashes) : "missing",
    positive_outcomes: authorityRep ? numberLike(authorityRep.positiveOutcomes) : "missing",
    negative_outcomes: authorityRep ? numberLike(authorityRep.negativeOutcomes) : "missing",
    first_credential_at: authorityRep ? numberLike(authorityRep.firstCredentialAt) : "missing",
    last_updated: authorityRep ? numberLike(authorityRep.lastUpdated) : "missing",
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

class HttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
