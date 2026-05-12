// Minimal on-chain account decoders — raw base64 → typed objects.
// These mirror the Anchor account structs without importing @coral-xyz/anchor.

export interface CredentialOnChain {
  pubkey: string;
  credentialId: string;   // hex
  agentWallet: string;    // base58
  status: number;         // 0=active,1=parent_revoked,2=slashed,3=expired
  tier: number;           // 0-3
  riskBand: number;       // 0-3
  scope: string;          // arbitrary string
  oarsScore: number;
  slashCount: number;
  issuedAt: number;       // unix ts
}

export interface StatsOnChain {
  credentials: number;
  active: number;
  protocols: number;
  scoringEngines: number;
}

const STATUS_LABELS = ["ACTIVE", "REVOKED", "SLASHED", "EXPIRED"] as const;
const TIER_LABELS    = ["T0", "T1", "T2", "T3"] as const;
const RISK_LABELS    = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;

export function statusLabel(s: number) { return STATUS_LABELS[s] ?? "UNKNOWN"; }
export function tierLabel(t: number)   { return TIER_LABELS[t]   ?? "T?"; }
export function riskLabel(r: number)   { return RISK_LABELS[r]   ?? "?"; }

// Very lightweight parser — reads just the fields we display.
// Anchor layout for CredentialAccount (after 8-byte discriminator):
//   credential_id: [u8;32]
//   agent_wallet:  Pubkey (32 bytes)
//   status:        u8
//   tier:          u8
//   risk_band:     u8
//   oars_score:    u8
//   slash_count:   u8
//   issued_at:     i64 (8 bytes, little-endian)
//   scope:         String (4-byte len prefix + UTF-8 bytes)
export function decodeCredentialAccount(pubkey: string, data: string): CredentialOnChain | null {
  try {
    const buf = Buffer.from(data, "base64");
    let offset = 8; // skip discriminator
    const credentialIdBytes = buf.subarray(offset, offset + 32); offset += 32;
    const agentWalletBytes  = buf.subarray(offset, offset + 32); offset += 32;
    const status    = buf[offset++];
    const tier      = buf[offset++];
    const riskBand  = buf[offset++];
    const oarsScore = buf[offset++];
    const slashCount= buf[offset++];
    const issuedAt  = Number(buf.readBigInt64LE(offset)); offset += 8;
    const scopeLen  = buf.readUInt32LE(offset); offset += 4;
    const scope     = buf.subarray(offset, offset + scopeLen).toString("utf8");

    return {
      pubkey,
      credentialId: credentialIdBytes.toString("hex"),
      agentWallet: encodeBase58(agentWalletBytes),
      status, tier, riskBand, oarsScore, slashCount, issuedAt, scope,
    };
  } catch {
    return null;
  }
}

// Minimal base58 encoder for Solana public keys
const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
function encodeBase58(bytes: Uint8Array): string {
  let num = BigInt("0x" + Buffer.from(bytes).toString("hex"));
  const base = BigInt(58);
  const parts: string[] = [];
  const ZERO = BigInt(0);
  while (num > ZERO) {
    parts.unshift(BASE58_ALPHABET[Number(num % base)]);
    num /= base;
  }
  for (const b of bytes) {
    if (b !== 0) break;
    parts.unshift("1");
  }
  return parts.join("");
}
