import { NextRequest, NextResponse } from "next/server";
import { hasKeypairs, DEMO_ADDRESSES, type DemoStepResult } from "@/app/lib/demo";

const STEP_NAMES = ["ISSUE", "VERIFY", "OUTCOME", "SLASH", "REVOKE"];

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ step: string }> }
) {
  const { step: stepStr } = await params;
  const step = parseInt(stepStr, 10);

  if (isNaN(step) || step < 0 || step > 4) {
    return NextResponse.json({ error: "Step must be 0-4" }, { status: 400 });
  }

  if (!hasKeypairs()) {
    return NextResponse.json(
      {
        step,
        name: STEP_NAMES[step],
        status: "skipped",
        error: "Demo keypairs not configured. Add DEMO_*_KEYPAIR env vars to .env.local.",
      } satisfies DemoStepResult,
      { status: 503 }
    );
  }

  // Placeholder — wired when keypairs are added
  const result: DemoStepResult = {
    step,
    name: STEP_NAMES[step],
    status: "skipped",
    error: "Transaction execution not yet wired (add keypair loading + @coral-xyz/anchor here)",
    data: { addresses: DEMO_ADDRESSES },
  };

  return NextResponse.json(result);
}
