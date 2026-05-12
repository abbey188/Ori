import { SectionLabel } from "./ui/SectionLabel";
import { OarsBarsClient } from "./OarsBarsClient";

const FEATURES = [
  { key: "capital_depth",         label: "Capital Depth",         value: 78, desc: "On-chain capital controlled by the agent wallet" },
  { key: "wallet_maturity",       label: "Wallet Maturity",       value: 92, desc: "Account age and activity history" },
  { key: "activity_consistency",  label: "Activity Consistency",  value: 65, desc: "Regularity and predictability of protocol interactions" },
  { key: "protocol_quality",      label: "Protocol Quality",      value: 83, desc: "Quality of protocols the agent has interacted with" },
  { key: "mandate_context",       label: "Mandate Context",       value: 71, desc: "Alignment between stated scope and actual behaviour" },
  { key: "ori_accountability",    label: "Ori Accountability",    value: 88, desc: "Slash history, outcome record, revocation status" },
];

const TIERS = [
  { label: "T0", range: "0–24",  color: "#2E5099", desc: "Observer — read-only access only" },
  { label: "T1", range: "25–49", color: "#014CDC", desc: "Participant — proposal rights, quote" },
  { label: "T2", range: "50–74", color: "#4C9FFF", desc: "Executor — scoped execution, rebalance" },
  { label: "T3", range: "75–100",color: "#F2F7FF", desc: "Authority — full execution access" },
];

export default function OarsBreakdown() {
  return (
    <section id="oars" className="py-24 px-6">
      <div className="max-w-7xl mx-auto flex flex-col gap-14">
        <div className="flex flex-col gap-6 max-w-2xl">
          <SectionLabel>OARS</SectionLabel>
          <h2
            className="text-[clamp(2.2rem,5vw,4rem)] leading-[1.05] font-light"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Not just a score.{" "}
            <span className="text-[#014CDC] italic">A full risk envelope.</span>
          </h2>
          <p className="text-[#6B90C8] text-sm leading-relaxed" style={{ fontFamily: "var(--font-body)" }}>
            OARS — Ori Agent Reputation Score — evaluates six orthogonal dimensions of
            agent trustworthiness, producing a tier assignment (T0–T3) and a risk band
            that protocols use to gate access.
          </p>
        </div>

        {/* Animated bars — client island */}
        <OarsBarsClient features={FEATURES} />

        {/* Tier flow */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
          {TIERS.map((t) => (
            <div
              key={t.label}
              className="flex flex-col gap-3 p-5 rounded-lg"
              style={{ background: "#010E32", border: "1px solid #032D7A" }}
            >
              <div className="flex items-center gap-2">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ background: t.color }}
                  aria-hidden="true"
                />
                <span
                  className="text-[#F2F7FF] text-xs font-semibold tracking-widest"
                  style={{ fontFamily: "var(--font-mono)" }}
                >
                  {t.label}
                </span>
                <span className="text-[#6B90C8] text-[9px] tracking-widest" style={{ fontFamily: "var(--font-mono)" }}>
                  {t.range}
                </span>
              </div>
              <p className="text-[#6B90C8] text-xs leading-relaxed" style={{ fontFamily: "var(--font-body)" }}>
                {t.desc}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
