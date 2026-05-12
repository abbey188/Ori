import { SectionLabel } from "./ui/SectionLabel";

export default function Problem() {
  return (
    <section id="problem" className="py-24 px-6">
      <div className="max-w-7xl mx-auto flex flex-col gap-14">
        <div className="flex flex-col gap-6 max-w-2xl">
          <SectionLabel>PROBLEM</SectionLabel>

          <h2
            className="text-[clamp(2.2rem,5vw,4rem)] leading-[1.05] font-light"
            style={{ fontFamily: "var(--font-display)" }}
          >
            AI agents act autonomously.{" "}
            <span className="text-[#014CDC] italic">No one knows if they can be trusted.</span>
          </h2>

          <p
            className="text-[#6B90C8] text-base leading-relaxed"
            style={{ fontFamily: "var(--font-body)" }}
          >
            The emerging AI agent economy lacks any shared infrastructure for verifying
            agent provenance, track record, or accountability. Every protocol reinvents
            trust from scratch — or skips it entirely.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          <ProblemCard
            number="01"
            title="No Reputation Layer"
            description="There is no on-chain record of what an AI agent has done, how it performed, or whether it was held accountable. Agents have no verifiable history — every interaction starts cold."
          />
          <ProblemCard
            number="02"
            title="No Accountability Trail"
            description="When an agent causes damage — bad trades, governance attacks, protocol exploits — there is no mechanism to slash, constrain, or revoke its credentials. Bad actors reset by generating a new wallet."
          />
        </div>
      </div>
    </section>
  );
}

function ProblemCard({
  number,
  title,
  description,
}: {
  number: string;
  title: string;
  description: string;
}) {
  return (
    <div
      className="flex flex-col gap-4 p-8 rounded-xl"
      style={{
        background: "#010E32",
        border: "1px solid #032D7A",
      }}
    >
      <span
        className="text-[#032D7A] text-xs font-semibold tracking-widest"
        style={{ fontFamily: "var(--font-mono)" }}
      >
        {number}
      </span>
      <h3
        className="text-[#F2F7FF] text-xl font-medium"
        style={{ fontFamily: "var(--font-display)" }}
      >
        {title}
      </h3>
      <p
        className="text-[#6B90C8] text-sm leading-relaxed"
        style={{ fontFamily: "var(--font-body)" }}
      >
        {description}
      </p>
    </div>
  );
}
