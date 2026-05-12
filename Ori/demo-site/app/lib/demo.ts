import "server-only";

export const DEMO_ADDRESSES = {
  programId:      process.env.ORI_PROGRAM_ID       ?? "BEP9KGF6vYMB1LwGymsPZSYtkEXDU15NHUjAb9HMvPF3",
  configPda:      process.env.CONFIG_PDA            ?? "HD2YTj1j6MKszPyMopwaetiCUzfoMfzLVfq1EH9SHRK1",
  scoringEngine:  process.env.SCORING_ENGINE_PDA    ?? "xUBLkNB4brXD985FnofwXUmZ58s7dBKk4wp91jiBTmT",
  protocol:       process.env.PROTOCOL_PDA          ?? "GQmkZ2ktNRxM5gYaUkkka9cpnaTciJVtsKyx8chQHMuT",
  rpcUrl:         process.env.SOLANA_RPC_URL        ?? "https://api.devnet.solana.com",
};

// Returns true if all keypairs are configured (required for demo transactions)
export function hasKeypairs(): boolean {
  return !!(
    process.env.DEMO_SCORING_ENGINE_KEYPAIR &&
    process.env.DEMO_PROTOCOL_KEYPAIR &&
    process.env.DEMO_PARENT_KEYPAIR
  );
}

export type DemoStepResult = {
  step: number;
  name: string;
  status: "done" | "error" | "skipped";
  txSig?: string;
  error?: string;
  data?: Record<string, unknown>;
};
