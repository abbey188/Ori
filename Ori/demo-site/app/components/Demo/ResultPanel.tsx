"use client";

import { TierBadge } from "../ui/TierBadge";
import { CopyButton } from "../ui/CopyButton";

export type StepResult = {
  step: number;
  name: string;
  status: "done" | "error" | "skipped";
  txSig?: string;
  error?: string;
  data?: Record<string, unknown>;
};

const EXPLORER = "https://explorer.solana.com/tx/";

export function ResultPanel({ results }: { results: StepResult[] }) {
  const latest = results[results.length - 1];

  if (!latest) {
    return (
      <div
        className="rounded-xl p-6 flex items-center justify-center min-h-[160px]"
        style={{ background: "#010E32", border: "1px solid #032D7A" }}
      >
        <p
          className="text-[#6B90C8] text-[10px] tracking-widest"
          style={{ fontFamily: "var(--font-mono)" }}
        >
          RESULT PANEL · AWAITING DEMO
        </p>
      </div>
    );
  }

  return (
    <div
      className="rounded-xl p-5 flex flex-col gap-4"
      style={{
        background: "#010E32",
        border: `1px solid ${latest.status === "error" ? "#ef4444" : latest.status === "done" ? "#014CDC" : "#032D7A"}`,
        boxShadow: latest.status === "done" ? "0 0 24px rgba(1,76,220,0.2)" : undefined,
      }}
    >
      <div className="flex items-center justify-between">
        <span
          className="text-[10px] font-semibold tracking-widest"
          style={{
            fontFamily: "var(--font-mono)",
            color: latest.status === "error" ? "#ef4444" : latest.status === "done" ? "#22c55e" : "#f59e0b",
          }}
        >
          {latest.name} · {latest.status.toUpperCase()}
        </span>
        <StepProgress results={results} />
      </div>

      {latest.txSig && (
        <div className="flex items-center gap-2">
          <span className="text-[9px] text-[#6B90C8] tracking-widest w-16" style={{ fontFamily: "var(--font-mono)" }}>
            TX SIG
          </span>
          <a
            href={`${EXPLORER}${latest.txSig}?cluster=devnet`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#4C9FFF] text-[10px] hover:underline truncate flex-1"
            style={{ fontFamily: "var(--font-mono)" }}
          >
            {latest.txSig.slice(0, 24)}...
          </a>
          <CopyButton text={latest.txSig} />
        </div>
      )}

      {latest.error && (
        <p
          className="text-[#ef4444] text-[10px] leading-relaxed"
          style={{ fontFamily: "var(--font-mono)" }}
        >
          {latest.error}
        </p>
      )}

      {latest.data && Object.keys(latest.data).length > 0 && (
        <pre
          className="text-[9px] text-[#6B90C8] overflow-auto max-h-40 rounded p-2"
          style={{ fontFamily: "var(--font-mono)", background: "#00091E" }}
        >
          {JSON.stringify(latest.data, null, 2)}
        </pre>
      )}
    </div>
  );
}

function StepProgress({ results }: { results: StepResult[] }) {
  const steps = ["ISSUE", "VERIFY", "OUTCOME", "SLASH", "REVOKE"];
  const doneNames = new Set(results.filter((r) => r.status === "done").map((r) => r.name));

  return (
    <div className="flex items-center gap-1">
      {steps.map((s) => (
        <span
          key={s}
          className="w-1.5 h-1.5 rounded-full"
          style={{ background: doneNames.has(s) ? "#22c55e" : "#032D7A" }}
          title={s}
        />
      ))}
    </div>
  );
}
