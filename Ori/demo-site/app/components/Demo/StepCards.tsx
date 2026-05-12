"use client";

import { useTransition } from "react";
import type { StepResult } from "./ResultPanel";

const STEPS = [
  { id: 0, name: "ISSUE",   desc: "Issue credential on-chain" },
  { id: 1, name: "VERIFY",  desc: "Verify credential status" },
  { id: 2, name: "OUTCOME", desc: "Record agent outcome" },
  { id: 3, name: "SLASH",   desc: "Slash for misbehaviour" },
  { id: 4, name: "REVOKE",  desc: "Revoke credential" },
];

type CardStatus = "idle" | "active" | "done" | "error";

function statusFor(id: number, results: StepResult[], activeStep: number | null): CardStatus {
  const res = results.find((r) => r.step === id);
  if (res) return res.status === "done" ? "done" : "error";
  if (activeStep === id) return "active";
  return "idle";
}

const CARD_STYLES: Record<CardStatus, string> = {
  idle:   "border-[#032D7A] bg-[#010E32]",
  active: "border-[#014CDC] bg-[#011A4A]",
  done:   "border-[#22c55e]/50 bg-[#010E32]",
  error:  "border-[#ef4444]/50 bg-[#010E32]",
};

const STATUS_DOT: Record<CardStatus, string> = {
  idle:   "#032D7A",
  active: "#014CDC",
  done:   "#22c55e",
  error:  "#ef4444",
};

const STATUS_LABEL: Record<CardStatus, string> = {
  idle:   "IDLE",
  active: "ACTIVE",
  done:   "DONE",
  error:  "ERROR",
};

export function StepCards({
  results,
  activeStep,
  walkMode,
  onStep,
}: {
  results: StepResult[];
  activeStep: number | null;
  walkMode: boolean;
  onStep: (step: number) => void;
}) {
  const [isPending, startTransition] = useTransition();
  const nextWalkStep = STEPS.findIndex(
    (s) => !results.find((r) => r.step === s.id)
  );

  return (
    <div className="grid grid-cols-5 gap-3">
      {STEPS.map((step) => {
        const status = statusFor(step.id, results, activeStep);
        const isNext = walkMode && step.id === nextWalkStep && !isPending;

        return (
          <button
            key={step.id}
            type="button"
            disabled={!walkMode || !isNext || isPending}
            onClick={() => walkMode && isNext && startTransition(() => onStep(step.id))}
            className={[
              "flex flex-col gap-3 p-4 rounded-lg border transition-all duration-300 text-left",
              CARD_STYLES[status],
              isNext ? "cursor-pointer hover:border-[#0257f5]" : "cursor-default",
              status === "active" ? "shadow-[0_0_24px_rgba(1,76,220,0.4)]" : "",
            ].join(" ")}
          >
            <div className="flex items-center justify-between">
              <span
                className="text-[9px] text-[#6B90C8] tracking-widest"
                style={{ fontFamily: "var(--font-mono)" }}
              >
                0{step.id + 1}
              </span>
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{ background: STATUS_DOT[status] }}
              />
            </div>
            <span
              className="text-[#F2F7FF] text-xs font-semibold tracking-widest"
              style={{ fontFamily: "var(--font-body)" }}
            >
              {step.name}
            </span>
            <span
              className="text-[9px] text-[#6B90C8] leading-relaxed"
              style={{ fontFamily: "var(--font-body)" }}
            >
              {STATUS_LABEL[status]}
            </span>
          </button>
        );
      })}
    </div>
  );
}
