import { NextResponse } from "next/server";
import { getProgramAccountsByType, DISCRIMINATORS } from "@/app/lib/rpc";

export const revalidate = 30;

export async function GET() {
  try {
    const [credentials, protocols, scoringEngines] = await Promise.all([
      getProgramAccountsByType(DISCRIMINATORS.CredentialAccount),
      getProgramAccountsByType(DISCRIMINATORS.ProtocolAccount),
      getProgramAccountsByType(DISCRIMINATORS.ScoringEngineAccount),
    ]);

    // Count active credentials: status byte at offset 8+32+32 = 72, value 0 = active
    const active = credentials.filter((acc) => {
      const buf = Buffer.from(acc.account.data[0], "base64");
      return buf.length > 72 && buf[72] === 0;
    }).length;

    return NextResponse.json({
      credentials: credentials.length,
      active,
      protocols: protocols.length,
      scoringEngines: scoringEngines.length,
    });
  } catch (err) {
    // Fallback to devnet seed numbers if RPC fails
    return NextResponse.json({
      credentials: 4,
      active: 3,
      protocols: 1,
      scoringEngines: 1,
      fallback: true,
    });
  }
}
