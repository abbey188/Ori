import { NextRequest, NextResponse } from "next/server";
import { getProgramAccountsByType, DISCRIMINATORS } from "@/app/lib/rpc";
import { decodeCredentialAccount, statusLabel, tierLabel, riskLabel } from "@/app/lib/accounts";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const accounts = await getProgramAccountsByType(DISCRIMINATORS.CredentialAccount);

    const match = accounts
      .map((acc) => decodeCredentialAccount(acc.pubkey, acc.account.data[0]))
      .filter(Boolean)
      .find((c) => c!.credentialId === id || c!.pubkey === id);

    if (!match) {
      return NextResponse.json({ valid: false, error: "Credential not found on devnet" });
    }

    return NextResponse.json({
      valid: match.status === 0,
      credential: {
        ...match,
        statusLabel: statusLabel(match.status),
        tierLabel:   tierLabel(match.tier),
        riskLabel:   riskLabel(match.riskBand),
      },
    });
  } catch {
    return NextResponse.json({ error: "RPC error", valid: false }, { status: 502 });
  }
}
