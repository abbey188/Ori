import { SectionLabel } from "./ui/SectionLabel";

export default function Market() {
  return (
    <section className="py-24 px-6">
      <div className="max-w-7xl mx-auto flex flex-col gap-14">
        <div className="flex flex-col gap-6 max-w-2xl">
          <SectionLabel>MARKET</SectionLabel>
          <h2
            className="text-[clamp(2.2rem,5vw,4rem)] leading-[1.05] font-light"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Sizing the{" "}
            <span className="text-[#014CDC] italic">agent trust market.</span>
          </h2>
        </div>

        {/* Nested rectangle TAM/SAM/SOM */}
        <div className="relative max-w-2xl">
          {/* TAM — outermost */}
          <div
            className="p-10 rounded-2xl"
            style={{ border: "1px solid #032D7A" }}
          >
            <div className="flex items-start justify-between mb-8">
              <div>
                <p
                  className="text-[#6B90C8] text-[9px] tracking-widest"
                  style={{ fontFamily: "var(--font-mono)" }}
                >
                  TAM
                </p>
                <p
                  className="text-[#F2F7FF] text-2xl font-light mt-1"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  $100B
                </p>
                <p
                  className="text-[#6B90C8] text-xs mt-1"
                  style={{ fontFamily: "var(--font-body)" }}
                >
                  AI Agent Economy
                </p>
              </div>
            </div>

            {/* SAM */}
            <div
              className="p-8 rounded-xl"
              style={{ border: "1px solid #032D7A" }}
            >
              <div className="flex items-start justify-between mb-8">
                <div>
                  <p
                    className="text-[#6B90C8] text-[9px] tracking-widest"
                    style={{ fontFamily: "var(--font-mono)" }}
                  >
                    SAM
                  </p>
                  <p
                    className="text-[#F2F7FF] text-2xl font-light mt-1"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    $10B
                  </p>
                  <p
                    className="text-[#6B90C8] text-xs mt-1"
                    style={{ fontFamily: "var(--font-body)" }}
                  >
                    On-chain Agent Infrastructure
                  </p>
                </div>
              </div>

              {/* SOM — filled */}
              <div
                className="p-6 rounded-lg"
                style={{ background: "#014CDC" }}
              >
                <p
                  className="text-[#F2F7FF] text-[9px] tracking-widest"
                  style={{ fontFamily: "var(--font-mono)" }}
                >
                  SOM
                </p>
                <p
                  className="text-[#F2F7FF] text-2xl font-light mt-1"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  $1B+
                </p>
                <p
                  className="text-[#F2F7FF]/70 text-xs mt-1"
                  style={{ fontFamily: "var(--font-body)" }}
                >
                  Agent Credential Layer — Ori
                </p>
              </div>
            </div>
          </div>
        </div>

        <p
          className="text-[#6B90C8] text-xs leading-relaxed max-w-lg"
          style={{ fontFamily: "var(--font-body)" }}
        >
          Every protocol that deploys AI agents needs a trust layer. Ori is the
          credential primitive — protocol-agnostic, on-chain, and composable.
        </p>
      </div>
    </section>
  );
}
