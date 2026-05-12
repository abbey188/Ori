const STEPS = [
  {
    num: "01",
    title: "ISSUE",
    desc: "Authority issues a credential to an agent wallet with OARS score, tier, risk band, and scope.",
  },
  {
    num: "02",
    title: "VERIFY",
    desc: "Any protocol reads the on-chain credential PDA to confirm tier, scope, and status in real time.",
  },
  {
    num: "03",
    title: "SLASH",
    desc: "A credentialled protocol can slash an agent for misbehaviour, updating status and authority reputation.",
  },
  {
    num: "04",
    title: "REPUTATION",
    desc: "Outcomes accumulate on-chain. Authority reputation rises or falls based on the quality of issued credentials.",
  },
];

export default function HowItWorks() {
  return (
    <section className="py-24 px-6">
      <div className="max-w-7xl mx-auto flex flex-col gap-16">
        <h2
          className="text-[clamp(2.5rem,6vw,5rem)] font-light text-[#F2F7FF]"
          style={{ fontFamily: "var(--font-display)" }}
        >
          How it works.
        </h2>

        {/* Flow */}
        <div className="relative">
          {/* Connector line */}
          <div
            className="absolute top-5 left-0 right-0 hidden md:block"
            style={{ borderTop: "1px solid #032D7A" }}
            aria-hidden="true"
          />

          <div className="grid md:grid-cols-4 gap-10 relative">
            {STEPS.map((step, i) => (
              <div key={step.num} className="flex flex-col gap-4">
                {/* Node circle */}
                <div className="flex items-center gap-4 md:block">
                  <div
                    className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 relative z-10"
                    style={{
                      background: "#010E32",
                      border: "1px solid #014CDC",
                      boxShadow: "0 0 16px rgba(1,76,220,0.3)",
                    }}
                  >
                    <span
                      className="text-[#014CDC] text-[10px] font-semibold"
                      style={{ fontFamily: "var(--font-mono)" }}
                    >
                      {step.num}
                    </span>
                  </div>
                  {/* Mobile connector */}
                  {i < STEPS.length - 1 && (
                    <div className="flex-1 h-px bg-[#032D7A] md:hidden" aria-hidden="true" />
                  )}
                </div>

                <h3
                  className="text-[#F2F7FF] text-base font-semibold tracking-widest mt-2"
                  style={{ fontFamily: "var(--font-body)" }}
                >
                  {step.title}
                </h3>
                <p
                  className="text-[#6B90C8] text-sm leading-relaxed"
                  style={{ fontFamily: "var(--font-body)" }}
                >
                  {step.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
