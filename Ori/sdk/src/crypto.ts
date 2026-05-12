import { createHash } from "crypto";
import { web3 } from "@coral-xyz/anchor";

import { AgentMandate, Bytes32Input, PublicKeyInput } from "./types";

export type CommitmentInput = string | Uint8Array | Buffer | number[] | Record<string, unknown> | unknown[];

export function sha256Bytes(...chunks: Uint8Array[]): Uint8Array {
  const hash = createHash("sha256");
  for (const chunk of chunks) {
    hash.update(chunk);
  }
  return new Uint8Array(hash.digest());
}

export function bytesToHex(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("hex");
}

export function hexToBytes(hex: string): Uint8Array {
  const normalized = normalizeHex(hex);
  if (normalized.length % 2 !== 0) {
    throw new Error("hex string must have an even number of characters");
  }
  return new Uint8Array(Buffer.from(normalized, "hex"));
}

export function bytes32(input: Bytes32Input, fieldName = "bytes32"): Uint8Array {
  let output: Uint8Array;

  if (typeof input === "string") {
    output = hexToBytes(input);
  } else {
    output = new Uint8Array(input);
  }

  if (output.length !== 32) {
    throw new Error(`${fieldName} must be exactly 32 bytes`);
  }

  return output;
}

export function publicKeyBytes(input: PublicKeyInput): Uint8Array {
  if (typeof input === "string") {
    return new Uint8Array(new web3.PublicKey(input).toBytes());
  }

  if (input instanceof web3.PublicKey) {
    return new Uint8Array(input.toBytes());
  }

  return new Uint8Array(input.toBytes());
}

export function deriveAuthorityHash(parentWallet: PublicKeyInput): Uint8Array {
  return sha256Bytes(publicKeyBytes(parentWallet));
}

export function deriveScopeNullifier(
  parentWallet: PublicKeyInput,
  scopeHash: Bytes32Input,
  secret: Bytes32Input
): Uint8Array {
  return sha256Bytes(publicKeyBytes(parentWallet), bytes32(scopeHash, "scopeHash"), bytes32(secret, "secret"));
}

export function deriveContextNullifier(
  parentWallet: PublicKeyInput,
  contextHash: Bytes32Input,
  secret: Bytes32Input
): Uint8Array {
  return deriveScopeNullifier(parentWallet, contextHash, secret);
}

export function deriveCredentialId(
  agentWallet: PublicKeyInput,
  nonce: Bytes32Input,
  issuedAtUnixSeconds: number
): Uint8Array {
  if (!Number.isSafeInteger(issuedAtUnixSeconds) || issuedAtUnixSeconds < 0) {
    throw new Error("issuedAtUnixSeconds must be a non-negative safe integer");
  }

  const timestamp = Buffer.from(issuedAtUnixSeconds.toString(), "utf8");
  return sha256Bytes(publicKeyBytes(agentWallet), bytes32(nonce, "nonce"), timestamp);
}

export function deriveScopeHash(scope: CommitmentInput): Uint8Array {
  return sha256Bytes(Buffer.from("ori.scope.v1", "utf8"), commitmentInputBytes(scope));
}

export function deriveContextHash(context: CommitmentInput): Uint8Array {
  return deriveScopeHash(context);
}

export function deriveMandateHash(mandate: CommitmentInput): Uint8Array {
  return sha256Bytes(Buffer.from("ori.mandate.v1", "utf8"), commitmentInputBytes(mandate));
}

export function deriveAgentMandateHash(mandate: AgentMandate): Uint8Array {
  validateAgentMandate(mandate);
  return deriveMandateHash(mandate as unknown as Record<string, unknown>);
}

export function canonicalJson(value: unknown): string {
  return canonicalizeJson(value);
}

export function normalizeHex(hex: string): string {
  const normalized = hex.startsWith("0x") ? hex.slice(2) : hex;
  if (!/^[0-9a-fA-F]*$/.test(normalized)) {
    throw new Error("invalid hex string");
  }
  return normalized.toLowerCase();
}

export function isHex32(value: unknown): value is string {
  if (typeof value !== "string") {
    return false;
  }

  try {
    return normalizeHex(value).length === 64;
  } catch {
    return false;
  }
}

function commitmentInputBytes(input: CommitmentInput): Uint8Array {
  if (typeof input === "string") {
    return Buffer.from(input, "utf8");
  }

  if (input instanceof Uint8Array || Buffer.isBuffer(input) || Array.isArray(input)) {
    return new Uint8Array(input as Uint8Array | number[]);
  }

  return Buffer.from(canonicalizeJson(input), "utf8");
}

function canonicalizeJson(value: unknown): string {
  if (value === null) {
    return "null";
  }

  if (typeof value === "string") {
    return JSON.stringify(value);
  }

  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new Error("cannot canonicalize non-finite number");
    }
    return JSON.stringify(value);
  }

  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }

  if (Array.isArray(value)) {
    return `[${value.map((entry) => canonicalizeJson(entry)).join(",")}]`;
  }

  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    const entries = keys.map((key) => {
      const child = record[key];
      if (child === undefined) {
        throw new Error(`cannot canonicalize undefined field ${key}`);
      }
      return `${JSON.stringify(key)}:${canonicalizeJson(child)}`;
    });
    return `{${entries.join(",")}}`;
  }

  throw new Error(`cannot canonicalize ${typeof value}`);
}

function validateAgentMandate(mandate: AgentMandate) {
  if (mandate.version !== "v1") {
    throw new Error("mandate.version must be v1");
  }

  new web3.PublicKey(mandate.agent_wallet);

  if (typeof mandate.purpose !== "string" || mandate.purpose.length === 0) {
    throw new Error("mandate.purpose must be a non-empty string");
  }

  if (!Array.isArray(mandate.authorized_domains) || mandate.authorized_domains.length === 0) {
    throw new Error("mandate.authorized_domains must be a non-empty array");
  }

  if (!Array.isArray(mandate.authorized_action_classes) || mandate.authorized_action_classes.length === 0) {
    throw new Error("mandate.authorized_action_classes must be a non-empty array");
  }

  if (
    !Number.isSafeInteger(mandate.valid_from) ||
    !Number.isSafeInteger(mandate.valid_until) ||
    mandate.valid_from < 0 ||
    mandate.valid_until <= mandate.valid_from
  ) {
    throw new Error("mandate validity window is invalid");
  }
}
