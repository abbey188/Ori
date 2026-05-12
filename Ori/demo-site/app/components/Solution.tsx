import { SectionLabel } from "./ui/SectionLabel";

export default function Solution() {
  return (
    <section id="solution" className="py-24 px-6 bg-[#010E32]/40">
      <div className="max-w-7xl mx-auto flex flex-col gap-14">
        <div className="flex flex-col gap-6 max-w-2xl">
          <SectionLabel>SOLUTION</SectionLabel>

          <h2
            className="text-[clamp(2.2rem,5vw,4rem)] leading-[1.05] font-light"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Issue once.{" "}
            <span className="text-[#014CDC] italic">Earn trust on-chain.</span>
          </h2>

          <p
            className="text-[#6B90C8] text-base leading-relaxed"
            style={{ fontFamily: "var(--font-body)" }}
          >
            Ori issues OARS-scored credentials that are permanently recorded on Solana.
            Any protocol can verify, slash, or build on them — with no wallet required for verification.
          </p>
        </div>

        {/* Three metric columns */}
        <div className="grid md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#032D7A]">
          <MetricCol
            number="01"
            label="CREDENTIAL"
            headline="1× issuance"
            description="A single credential per agent-scope pair is issued and stored permanently on-chain. Protocols across Solana can read and verify it instantly."
          />
          <MetricCol
            number="02"
            label="SCOPE"
            headline="Context-bound"
            description="Each credential is scoped to a specific mandate — DeFi execution, governance, cross-chain bridging. Scope limits what actions the credential authorises."
          />
          <MetricCol
            number="03"
            label="REPUTATION"
            headline="Slashable · Cumulative"
            description="Outcomes are recorded on-chain. Protocols can slash misbehaving agents. Authority reputation accumulates across all issued credentials, protocol-portable."
          />
        </div>
      </div>
    </section>
  );
}

function MetricCol({
  number,
  label,
  headline,
  description,
}: {
  number: string;
  label: string;
  headline: string;
  description: string;
}) {
  return (
    <div className="flex flex-col gap-5 px-8 py-8 first:pl-0 last:pr-0">
      <div className="flex items-center gap-3">
        <span
          className="text-[#014CDC] text-[10px] tracking-widest"
          style={{ fontFamily: "var(--font-mono)" }}
        >
          {number} ·
        </span>
        <span
          className="text-[#6B90C8] text-[10px] font-semibold tracking-widest"
          style={{ fontFamily: "var(--font-body)" }}
        >
          {label}
        </span>
      </div>
      <p
        className="text-[#F2F7FF] text-2xl font-light"
        style={{ fontFamily: "var(--font-display)" }}
      >
        {headline}
      </p>
      <p
        className="text-[#6B90C8] text-sm leading-relaxed"
        style={{ fontFamily: "var(--font-body)" }}
      >
        {description}
      </p>
    </div>
  );
}
