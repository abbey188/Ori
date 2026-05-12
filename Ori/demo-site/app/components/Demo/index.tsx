"use client";

import { useState, useTransition } from "react";
import { StepCards } from "./StepCards";
import { AttestationPanel } from "./AttestationPanel";
import { ResultPanel, type StepResult } from "./ResultPanel";
import { SectionLabel } from "../ui/SectionLabel";

export default function Demo() {
  const [results, setResults] = useState<StepResult[]>([]);
  const [activeStep, setActiveStep] = useState<number | null>(null);
  const [walkMode, setWalkMode] = useState(false);
  const [isPending, startTransition] = useTransition();

  const reset = () => {
    setResults([]);
    setActiveStep(null);
    setWalkMode(false);
  };

  const runAll = () => {
    setWalkMode(false);
    reset();
    startTransition(async () => {
      const res = await fetch("/api/demo/run", { method: "POST" });
      const data = await res.json();
      if (data.steps) {
        // Animate steps appearing with 1.5s delay
        for (const step of data.steps as StepResult[]) {
          setActiveStep(step.step);
          await new Promise((r) => setTimeout(r, 1500));
          setResults((prev) => [...prev, step]);
        }
        setActiveStep(null);
      }
    });
  };

  const runStep = async (step: number) => {
    setActiveStep(step);
    const res = await fetch(`/api/demo/step/${step}`, { method: "POST" });
    const data: StepResult = await res.json();
    setResults((prev) => [...prev, data]);
    setActiveStep(null);
  };

  return (
    <section
      id="demo"
      className="relative py-24 px-6 overflow-hidden"
      style={{ background: "#00091E" }}
    >
      {/* Wave texture */}
      <div
        className="absolute inset-0 bg-repeat pointer-events-none"
        style={{
          backgroundImage: "url(/wave-texture.svg)",
          backgroundSize: "600px 600px",
          opacity: 0.07,
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 max-w-7xl mx-auto flex flex-col gap-12">
        {/* Header */}
        <div className="grid lg:grid-cols-2 gap-10 items-start">
          <div className="flex flex-col gap-6">
            <SectionLabel>DEMO</SectionLabel>
            <h2
              className="text-[clamp(2.5rem,5vw,4.5rem)] leading-[1.0] font-light"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Live Demo.
              <br />
              <span className="text-[#014CDC] italic">Agent trust, verified on-chain.</span>
            </h2>
          </div>
          <p
            className="text-[#6B90C8] text-base leading-relaxed self-end"
            style={{ fontFamily: "var(--font-body)" }}
          >
            Every step fires a real Solana transaction on devnet. The credential is issued,
            verified, an outcome is recorded, the agent is slashed, and the credential is
            revoked — all on-chain, all verifiable.
          </p>
        </div>

        {/* Step cards */}
        <StepCards
          results={results}
          activeStep={activeStep}
          walkMode={walkMode}
          onStep={runStep}
        />

        {/* CTA buttons */}
        <div className="flex flex-wrap gap-4">
          <button
            type="button"
            disabled={isPending}
            onClick={runAll}
            className="inline-flex items-center gap-2 px-6 py-3 bg-[#014CDC] text-[#F2F7FF] text-sm font-semibold tracking-widest rounded-sm hover:bg-[#0257f5] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            style={{ fontFamily: "var(--font-body)" }}
          >
            {isPending ? "● RUNNING..." : "▶ RUN LIVE DEMO"}
          </button>
          <button
            type="button"
            disabled={isPending}
            onClick={() => { reset(); setWalkMode(true); }}
            className="inline-flex items-center gap-2 px-6 py-3 border border-[#032D7A] text-[#F2F7FF] text-sm font-semibold tracking-widest rounded-sm hover:border-[#014CDC] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            style={{ fontFamily: "var(--font-body)" }}
          >
            → WALK THROUGH STEPS
          </button>
          {results.length > 0 && (
            <button
              type="button"
              onClick={reset}
              className="px-4 py-3 text-[#6B90C8] text-xs tracking-widest hover:text-[#F2F7FF] transition-colors"
              style={{ fontFamily: "var(--font-body)" }}
            >
              RESET
            </button>
          )}
        </div>

        {/* Bottom panels */}
        <div className="grid lg:grid-cols-2 gap-6">
          <AttestationPanel />
          <ResultPanel results={results} />
        </div>
      </div>
    </section>
  );
}
