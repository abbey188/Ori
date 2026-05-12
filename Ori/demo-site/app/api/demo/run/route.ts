import { NextResponse } from "next/server";
import { hasKeypairs, DEMO_ADDRESSES, type DemoStepResult } from "@/app/lib/demo";

const STEP_NAMES = ["ISSUE", "VERIFY", "OUTCOME", "SLASH", "REVOKE"];

export async function POST() {
  if (!hasKeypairs()) {
    return NextResponse.json(
      {
        error: "Demo keypairs not configured. Add DEMO_*_KEYPAIR env vars to .env.local.",
        steps: STEP_NAMES.map((name, i) => ({
          step: i,
          name,
          status: "skipped",
          error: "Keypairs not configured",
        } satisfies DemoStepResult)),
      },
      { status: 503 }
    );
  }

  // Keypairs are present — placeholder for actual transaction execution
  // When wired up, this fires all 5 steps sequentially
  const results: DemoStepResult[] = STEP_NAMES.map((name, i) => ({
    step: i,
    name,
    status: "skipped",
    error: "Full demo execution not yet wired (add transaction logic here)",
  }));

  return NextResponse.json({ steps: results, addresses: DEMO_ADDRESSES });
}
