import { createHmac } from "crypto";
import { existsSync, readFileSync } from "fs";
import { join } from "path";
import { BorshCoder, EventParser, Idl, web3 } from "@coral-xyz/anchor";

import { ORI_PROGRAM_ID } from "../sdk/src/constants";
import { loadLocalEnv } from "../scripts/local-env";

loadLocalEnv();

interface WebhookRegistryEntry {
  protocolId: string;
  webhookUrl: string;
  secret: string;
}

interface OriWebhookPayload {
  id: string;
  source: "ori";
  cluster: string;
  program_id: string;
  signature: string;
  slot: number;
  event_name: string;
  event: unknown;
  observed_at: string;
}

type RuntimeFetch = (
  url: string,
  init: {
    method: string;
    headers: Record<string, string>;
    body: string;
  }
) => Promise<{ ok: boolean; status: number }>;

const NOTIFY_EVENTS = new Set([
  "CredentialSlashed",
  "AuthorityStatusChanged",
  "CredentialRevoked",
]);

const rpcUrl = process.env.ORI_INDEXER_RPC_URL ?? process.env.ORI_API_RPC_URL ?? "https://api.devnet.solana.com";
const cluster = process.env.ORI_INDEXER_CLUSTER ?? process.env.ORI_API_CLUSTER ?? "devnet";
const registryPath = process.env.ORI_WEBHOOK_REGISTRY ?? join(process.cwd(), ".tmp", "ori-webhooks.json");
const idl = readOriIdl();
const parser = new EventParser(ORI_PROGRAM_ID, new BorshCoder(idl));
const connection = new web3.Connection(rpcUrl, "confirmed");

console.log(JSON.stringify({
  service: "ori-event-indexer",
  cluster,
  rpc_url: rpcUrl,
  program_id: ORI_PROGRAM_ID.toBase58(),
  webhook_registry: registryPath,
  events: Array.from(NOTIFY_EVENTS),
}, null, 2));

connection.onLogs(ORI_PROGRAM_ID, async (logInfo, context) => {
  if (logInfo.err) {
    return;
  }

  const events = parseOriEvents(logInfo.logs);
  for (const event of events) {
    if (!NOTIFY_EVENTS.has(event.name)) {
      continue;
    }

    const payload: OriWebhookPayload = {
      id: `${logInfo.signature}:${event.name}:${context.slot}`,
      source: "ori",
      cluster,
      program_id: ORI_PROGRAM_ID.toBase58(),
      signature: logInfo.signature,
      slot: context.slot,
      event_name: event.name,
      event: event.data,
      observed_at: new Date().toISOString(),
    };

    await notifyWebhooks(payload);
  }
}, "confirmed");

function parseOriEvents(logs: string[]) {
  return Array.from(parser.parseLogs(logs));
}

async function notifyWebhooks(payload: OriWebhookPayload) {
  const registry = readWebhookRegistry();
  const matching = registry.filter((entry) => shouldNotify(entry, payload));

  await Promise.all(matching.map((entry) => dispatchWebhook(entry, payload)));
}

function shouldNotify(entry: WebhookRegistryEntry, payload: OriWebhookPayload): boolean {
  const event = payload.event as Record<string, unknown>;
  const protocolId = event?.protocolId ?? event?.protocol_id;
  if (typeof protocolId !== "string") {
    return true;
  }

  return protocolId === entry.protocolId;
}

async function dispatchWebhook(entry: WebhookRegistryEntry, payload: OriWebhookPayload) {
  const body = JSON.stringify(payload);
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const signature = createHmac("sha256", entry.secret)
    .update(`${timestamp}.${body}`)
    .digest("hex");

  try {
    const runtimeFetch = (globalThis as unknown as { fetch?: RuntimeFetch }).fetch;
    if (!runtimeFetch) {
      throw new Error("global fetch is not available; run with Node.js 18+");
    }

    const response = await runtimeFetch(entry.webhookUrl, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-ori-timestamp": timestamp,
        "x-ori-signature": `sha256=${signature}`,
      },
      body,
    });

    if (!response.ok) {
      console.error(JSON.stringify({
        webhook_error: "non_2xx_response",
        webhook_url: entry.webhookUrl,
        status: response.status,
        event_name: payload.event_name,
        signature: payload.signature,
      }));
    }
  } catch (error) {
    console.error(JSON.stringify({
      webhook_error: error instanceof Error ? error.message : String(error),
      webhook_url: entry.webhookUrl,
      event_name: payload.event_name,
      signature: payload.signature,
    }));
  }
}

function readWebhookRegistry(): WebhookRegistryEntry[] {
  if (!existsSync(registryPath)) {
    return [];
  }

  const parsed = JSON.parse(readFileSync(registryPath, "utf8"));
  if (!Array.isArray(parsed)) {
    throw new Error("webhook registry must be a JSON array");
  }

  return parsed as WebhookRegistryEntry[];
}

function readOriIdl(): Idl {
  return JSON.parse(readFileSync(join(process.cwd(), "target", "idl", "ori.json"), "utf8")) as Idl;
}
