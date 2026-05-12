import { cache } from "react";

const RPC_URL = process.env.SOLANA_RPC_URL ?? "https://api.devnet.solana.com";

export const PROGRAM_ID = process.env.ORI_PROGRAM_ID ?? "BEP9KGF6vYMB1LwGymsPZSYtkEXDU15NHUjAb9HMvPF3";

// Anchor 8-byte discriminators for each account type
export const DISCRIMINATORS = {
  CredentialAccount:  [163, 33, 82, 244, 191, 35, 220, 78],
  ProtocolAccount:    [237, 127, 199, 197, 65, 180, 155, 189],
  ScoringEngineAccount: [179, 45, 253, 170, 220, 234, 170, 163],
  ConfigAccount:      [189, 255, 97, 70, 186, 189, 24, 102],
  AuthorityRepAccount:[157, 34, 80, 61, 32, 160, 208, 100],
} as const;

type RpcResponse<T> = { result: T; error?: undefined } | { result?: undefined; error: unknown };

async function rpcCall<T>(method: string, params: unknown[]): Promise<T> {
  const res = await fetch(RPC_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    next: { revalidate: 30 },
  });
  const json = (await res.json()) as RpcResponse<T>;
  if (json.error) throw new Error(JSON.stringify(json.error));
  return json.result as T;
}

export type ProgramAccount = {
  pubkey: string;
  account: { data: [string, "base64"]; lamports: number; owner: string };
};

// Returns all program accounts with the given 8-byte discriminator
export const getProgramAccountsByType = cache(
  async (discriminator: readonly number[]): Promise<ProgramAccount[]> => {
    const discBase64 = Buffer.from(discriminator).toString("base64");
    return rpcCall<ProgramAccount[]>("getProgramAccounts", [
      PROGRAM_ID,
      {
        encoding: "base64",
        filters: [
          { memcmp: { offset: 0, bytes: discBase64, encoding: "base64" } },
        ],
      },
    ]);
  }
);

// Fetch a single account's data
export const getAccountInfo = cache(async (pubkey: string) => {
  const result = await rpcCall<{
    value: { data: [string, "base64"]; lamports: number } | null;
  }>("getAccountInfo", [pubkey, { encoding: "base64" }]);
  return result.value;
});
