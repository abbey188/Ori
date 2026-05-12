import { SectionLabel } from "./ui/SectionLabel";
import { CopyButton } from "./ui/CopyButton";

const TABS = [
  {
    id: "verify",
    label: "VERIFY",
    code: `import { OriClient } from "@ori-protocol/sdk";

const client = new OriClient({ rpcUrl: process.env.SOLANA_RPC });

// Verify an agent's credential
const result = await client.verifyCredential({
  agentWallet: "7rBmXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX",
  scope:       "defi-execution",
});

console.log(result.tier);   // "T2"
console.log(result.valid);  // true`,
  },
  {
    id: "issue",
    label: "ISSUE",
    code: `import { OriClient } from "@ori-protocol/sdk";

const client = new OriClient({
  rpcUrl:    process.env.SOLANA_RPC,
  authority: loadKeypair(process.env.AUTHORITY_KEYPAIR),
});

// Issue a credential to an AI agent
const tx = await client.issueCredential({
  agentWallet:  "7rBmXXXX...",
  scope:        "defi-execution",
  oarsFeatures: {
    capital_depth:        72,
    wallet_maturity:      88,
    activity_consistency: 65,
    protocol_quality:     83,
    mandate_context:      71,
    ori_accountability:   91,
  },
});

console.log(tx.credentialId);  // on-chain PDA`,
  },
  {
    id: "outcome",
    label: "RECORD OUTCOME",
    code: `import { OriClient } from "@ori-protocol/sdk";

const client = new OriClient({
  rpcUrl:   process.env.SOLANA_RPC,
  protocol: loadKeypair(process.env.PROTOCOL_KEYPAIR),
});

// Record a positive outcome after agent execution
const tx = await client.recordOutcome({
  credentialId: "abc123...",
  positive:     true,
  metadata:     "Rebalance executed within 0.1% slippage",
});

console.log(tx.signature);`,
  },
];

export default function Developers() {
  return (
    <section id="developers" className="py-24 px-6 bg-[#010E32]/40">
      <div className="max-w-7xl mx-auto flex flex-col gap-14">
        <div className="flex flex-col gap-6 max-w-2xl">
          <SectionLabel>DEVELOPERS</SectionLabel>
          <h2
            className="text-[clamp(2.2rem,5vw,4rem)] leading-[1.05] font-light"
            style={{ fontFamily: "var(--font-display)" }}
          >
            One SDK.{" "}
            <span className="text-[#014CDC] italic">Full protocol access.</span>
          </h2>
        </div>

        {/* Terminal install block */}
        <div
          className="flex items-center gap-4 px-5 py-4 rounded-lg max-w-lg"
          style={{ background: "#010E32", border: "1px solid #032D7A" }}
        >
          {/* macOS dots */}
          <div className="flex gap-1.5 shrink-0">
            <span className="w-2.5 h-2.5 rounded-full bg-[#ef4444]/60" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#f59e0b]/60" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#22c55e]/60" />
          </div>
          <code
            className="text-[#4C9FFF] text-sm flex-1"
            style={{ fontFamily: "var(--font-mono)" }}
          >
            npm install @ori-protocol/sdk
          </code>
          <CopyButton text="npm install @ori-protocol/sdk" />
        </div>

        {/* Tabbed code panel — client-side tabs via details/summary for SSR */}
        <DevTabs tabs={TABS} />

        {/* Links */}
        <div className="flex gap-6">
          <a
            href="#"
            className="text-[#6B90C8] hover:text-[#F2F7FF] text-xs tracking-widest flex items-center gap-1.5 transition-colors"
            style={{ fontFamily: "var(--font-body)" }}
          >
            ↗ FULL SPEC
          </a>
          <a
            href="#"
            className="text-[#6B90C8] hover:text-[#F2F7FF] text-xs tracking-widest flex items-center gap-1.5 transition-colors"
            style={{ fontFamily: "var(--font-body)" }}
          >
            ↗ GITHUB
          </a>
        </div>
      </div>
    </section>
  );
}

function DevTabs({ tabs }: { tabs: typeof TABS }) {
  return <DevTabsClient tabs={tabs} />;
}

// Inline client island to avoid extra file
import DevTabsClient from "./DevTabsClient";
