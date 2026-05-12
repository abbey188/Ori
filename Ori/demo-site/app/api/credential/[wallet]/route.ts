import { NextRequest, NextResponse } from "next/server";
import { getProgramAccountsByType, DISCRIMINATORS } from "@/app/lib/rpc";
import { decodeCredentialAccount, statusLabel, tierLabel, riskLabel } from "@/app/lib/accounts";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ wallet: string }> }
) {
  const { wallet } = await params;

  try {
    const accounts = await getProgramAccountsByType(DISCRIMINATORS.CredentialAccount);

    const credentials = accounts
      .map((acc) => decodeCredentialAccount(acc.pubkey, acc.account.data[0]))
      .filter(Boolean)
      .filter((c) => c!.agentWallet === wallet);

    if (credentials.length === 0) {
      return NextResponse.json({ credentials: [], wallet });
    }

    const enriched = credentials.map((c) => ({
      ...c,
      statusLabel: statusLabel(c!.status),
      tierLabel:   tierLabel(c!.tier),
      riskLabel:   riskLabel(c!.riskBand),
    }));

    return NextResponse.json({ credentials: enriched, wallet });
  } catch (err) {
    return NextResponse.json(
      { error: "Failed to fetch credentials from devnet", wallet },
      { status: 502 }
    );
  }
}
