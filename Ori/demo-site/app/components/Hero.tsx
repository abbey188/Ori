"use client";

const TRUNCATED_WALLET = "7rBm...xK4p";

export default function Hero() {
  return (
    <section className="relative min-h-screen flex flex-col justify-center overflow-hidden">
      {/* --- Background layers --- */}

      {/* 1. Radial gradient: brand blue centre → deep navy edges */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 70% 60% at 50% 40%, #014CDC22 0%, #00091E 70%)",
        }}
        aria-hidden="true"
      />

      {/* 2. Wave texture overlay */}
      <div
        className="absolute inset-0 bg-repeat"
        style={{
          backgroundImage: "url(/wave-texture.svg)",
          backgroundSize: "600px 600px",
          opacity: 0.13,
        }}
        aria-hidden="true"
      />

      {/* 3. Decorative logo mark glow — very low opacity */}
      <div className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
        <LargeLogoMark />
      </div>

      {/* --- Content --- */}
      <div className="relative z-10 max-w-7xl mx-auto px-6 pt-24 pb-16 w-full">
        <div className="grid lg:grid-cols-2 gap-12 items-center">
          {/* Left — headline + CTAs */}
          <div className="flex flex-col gap-8">
            {/* Eyebrow */}
            <div className="flex items-center gap-2">
              <span
                className="w-5 h-px bg-[#014CDC]"
                aria-hidden="true"
              />
              <span
                className="text-[#014CDC] text-[10px] font-semibold tracking-[0.25em]"
                style={{ fontFamily: "var(--font-body)" }}
              >
                CREDENTIAL PROTOCOL · SOLANA DEVNET
              </span>
            </div>

            {/* Display headline */}
            <h1
              className="text-[clamp(3rem,7vw,6rem)] leading-[0.95] font-light"
              style={{ fontFamily: "var(--font-display)" }}
            >
              <span className="block text-[#F2F7FF]">Agents act.</span>
              <span className="block text-[#014CDC] italic">
                Trust is on-chain.
              </span>
            </h1>

            {/* Subheadline */}
            <p
              className="text-[#6B90C8] text-base md:text-lg leading-relaxed max-w-md"
              style={{ fontFamily: "var(--font-body)" }}
            >
              Ori is the credential protocol for AI agents.{" "}
              <span className="text-[#F2F7FF]">Score. Bind. Slash. Verify.</span>
            </p>

            {/* CTAs */}
            <div className="flex flex-wrap gap-4">
              <a
                href="#demo"
                className="inline-flex items-center gap-2 px-6 py-3 bg-[#014CDC] text-[#F2F7FF] text-sm font-semibold tracking-widest rounded-sm hover:bg-[#0257f5] transition-colors duration-200"
                style={{ fontFamily: "var(--font-body)" }}
              >
                ▶ RUN LIVE DEMO
              </a>
              <a
                href="#solution"
                className="inline-flex items-center gap-2 px-6 py-3 border border-[#032D7A] text-[#F2F7FF] text-sm font-semibold tracking-widest rounded-sm hover:border-[#014CDC] hover:text-[#4C9FFF] transition-colors duration-200"
                style={{ fontFamily: "var(--font-body)" }}
              >
                READ SPEC →
              </a>
            </div>

            {/* Devnet status */}
            <p
              className="flex items-center gap-2 text-[#6B90C8] text-[11px] tracking-widest"
              style={{ fontFamily: "var(--font-mono)" }}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#22c55e] animate-pulse-dot inline-block" />
              LIVE ON SOLANA DEVNET · NO WALLET REQUIRED
            </p>
          </div>

          {/* Right — floating credential card */}
          <div className="flex justify-center lg:justify-end">
            <div className="animate-float">
              <CredentialCard />
            </div>
          </div>
        </div>
      </div>

      {/* Bottom fade */}
      <div
        className="absolute bottom-0 left-0 right-0 h-32 pointer-events-none"
        style={{
          background: "linear-gradient(to bottom, transparent, #00091E)",
        }}
        aria-hidden="true"
      />
    </section>
  );
}

function CredentialCard() {
  return (
    <div
      className="relative w-80 rounded-xl overflow-hidden"
      style={{
        background: "rgba(1, 14, 50, 0.7)",
        backdropFilter: "blur(16px)",
        WebkitBackdropFilter: "blur(16px)",
        border: "1px solid #032D7A",
        boxShadow: "0 0 40px rgba(1, 76, 220, 0.15), 0 8px 32px rgba(0,0,0,0.4)",
      }}
    >
      {/* Card header */}
      <div className="px-5 py-4 border-b border-[#032D7A] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-[#22c55e] animate-pulse-dot" />
          <span
            className="text-[#22c55e] text-[10px] font-semibold tracking-widest"
            style={{ fontFamily: "var(--font-mono)" }}
          >
            ACTIVE
          </span>
        </div>
        <span
          className="text-[10px] text-[#6B90C8] tracking-widest"
          style={{ fontFamily: "var(--font-mono)" }}
        >
          ORI CREDENTIAL
        </span>
      </div>

      {/* Card body */}
      <div className="px-5 py-5 flex flex-col gap-4">
        {/* Tier + Risk row */}
        <div className="flex items-center gap-3">
          <TierBadge tier="T2" />
          <RiskBadge risk="LOW" />
        </div>

        {/* Wallet */}
        <div className="flex flex-col gap-1">
          <span
            className="text-[9px] text-[#6B90C8] tracking-widest uppercase"
            style={{ fontFamily: "var(--font-mono)" }}
          >
            Agent Wallet
          </span>
          <span
            className="text-[#F2F7FF] text-xs tracking-wider"
            style={{ fontFamily: "var(--font-mono)" }}
          >
            {TRUNCATED_WALLET}
          </span>
        </div>

        {/* OARS bars — decorative mini */}
        <div className="flex flex-col gap-2">
          <span
            className="text-[9px] text-[#6B90C8] tracking-widest uppercase"
            style={{ fontFamily: "var(--font-mono)" }}
          >
            OARS Score
          </span>
          <OarsBar label="capital_depth" pct={72} />
          <OarsBar label="wallet_maturity" pct={88} />
          <OarsBar label="protocol_quality" pct={65} />
          <OarsBar label="ori_accountability" pct={91} />
        </div>

        {/* Outcomes */}
        <div className="flex items-center justify-between text-[10px]" style={{ fontFamily: "var(--font-mono)" }}>
          <span className="text-[#6B90C8] tracking-widest">OUTCOMES</span>
          <span className="text-[#22c55e] tracking-widest">14 RECORDED</span>
        </div>

        {/* Scope */}
        <div
          className="flex flex-wrap gap-1.5"
          style={{ fontFamily: "var(--font-mono)" }}
        >
          {["DEFI", "BRIDGE", "SWAP"].map((s) => (
            <span
              key={s}
              className="px-2 py-0.5 text-[9px] tracking-widest text-[#4C9FFF] border border-[#014CDC]/40 rounded-sm bg-[#014CDC]/10"
            >
              {s}
            </span>
          ))}
        </div>
      </div>

      {/* Card footer */}
      <div className="px-5 py-3 border-t border-[#032D7A]">
        <span
          className="text-[9px] text-[#032D7A] tracking-widest"
          style={{ fontFamily: "var(--font-mono)" }}
        >
          BEP9KGF6vYMB1LwG...vPF3
        </span>
      </div>
    </div>
  );
}

function TierBadge({ tier }: { tier: string }) {
  return (
    <span
      className="px-2.5 py-1 text-[10px] font-semibold tracking-widest bg-[#014CDC]/20 text-[#4C9FFF] border border-[#014CDC]/50 rounded-sm"
      style={{ fontFamily: "var(--font-mono)" }}
    >
      TIER {tier}
    </span>
  );
}

function RiskBadge({ risk }: { risk: string }) {
  return (
    <span
      className="px-2.5 py-1 text-[10px] font-semibold tracking-widest bg-[#22c55e]/10 text-[#22c55e] border border-[#22c55e]/30 rounded-sm"
      style={{ fontFamily: "var(--font-mono)" }}
    >
      RISK {risk}
    </span>
  );
}

function OarsBar({ label, pct }: { label: string; pct: number }) {
  return (
    <div className="flex items-center gap-2">
      <span
        className="w-28 text-[8px] text-[#6B90C8] tracking-wider truncate"
        style={{ fontFamily: "var(--font-mono)" }}
      >
        {label}
      </span>
      <div className="flex-1 h-1 bg-[#032D7A] rounded-full overflow-hidden">
        <div
          className="h-full rounded-full bg-[#014CDC]"
          style={{ width: `${pct}%` }}
        />
      </div>
      <span
        className="text-[8px] text-[#6B90C8] w-6 text-right"
        style={{ fontFamily: "var(--font-mono)" }}
      >
        {pct}
      </span>
    </div>
  );
}

function LargeLogoMark() {
  return (
    <svg
      width="600"
      height="600"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{ opacity: 0.05 }}
      aria-hidden="true"
    >
      <circle cx="9" cy="12" r="7" stroke="#4C9FFF" strokeWidth="0.8" fill="#014CDC" fillOpacity="0.3" />
      <circle cx="15" cy="12" r="7" stroke="#014CDC" strokeWidth="0.8" fill="#014CDC" fillOpacity="0.3" />
      <path
        d="M12 4 L13 10.4 L19 12 L13 13.6 L12 20 L11 13.6 L5 12 L11 10.4 Z"
        fill="#F2F7FF"
        fillOpacity="0.9"
      />
    </svg>
  );
}
