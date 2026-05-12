import { TierBadge } from "./TierBadge";
import { CopyButton } from "./CopyButton";

export interface CredentialData {
  pubkey: string;
  credentialId: string;
  agentWallet: string;
  statusLabel: string;
  tierLabel: string;
  riskLabel: string;
  oarsScore: number;
  slashCount: number;
  issuedAt: number;
  scope: string;
}

const RISK_COLOR: Record<string, string> = {
  LOW:      "text-[#22c55e] border-[#22c55e]/30 bg-[#22c55e]/10",
  MEDIUM:   "text-[#f59e0b] border-[#f59e0b]/30 bg-[#f59e0b]/10",
  HIGH:     "text-[#ef4444] border-[#ef4444]/30 bg-[#ef4444]/10",
  CRITICAL: "text-[#ef4444] border-[#ef4444]/50 bg-[#ef4444]/20",
};

export function CredentialCard({ c }: { c: CredentialData }) {
  const riskCls = RISK_COLOR[c.riskLabel] ?? RISK_COLOR.MEDIUM;
  const isActive = c.statusLabel === "ACTIVE";

  return (
    <div
      className="rounded-xl overflow-hidden"
      style={{
        background: "rgba(1,14,50,0.7)",
        backdropFilter: "blur(16px)",
        border: "1px solid #032D7A",
        boxShadow: "0 0 32px rgba(1,76,220,0.12)",
      }}
    >
      {/* Header */}
      <div className="px-5 py-3 border-b border-[#032D7A] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span
            className={`w-1.5 h-1.5 rounded-full ${isActive ? "bg-[#22c55e] animate-pulse-dot" : "bg-[#ef4444]"}`}
          />
          <span
            className={`text-[10px] font-semibold tracking-widest ${isActive ? "text-[#22c55e]" : "text-[#ef4444]"}`}
            style={{ fontFamily: "var(--font-mono)" }}
          >
            {c.statusLabel}
          </span>
        </div>
        <span className="text-[10px] text-[#6B90C8] tracking-widest" style={{ fontFamily: "var(--font-mono)" }}>
          ORI CREDENTIAL
        </span>
      </div>

      {/* Body */}
      <div className="px-5 py-4 flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <TierBadge tier={c.tierLabel} />
          <span
            className={`px-2.5 py-0.5 text-[10px] font-semibold tracking-widest border rounded-sm ${riskCls}`}
            style={{ fontFamily: "var(--font-mono)" }}
          >
            RISK {c.riskLabel}
          </span>
        </div>

        <Row label="Agent Wallet">
          <span className="text-[#F2F7FF] text-xs" style={{ fontFamily: "var(--font-mono)" }}>
            {c.agentWallet.slice(0, 8)}...{c.agentWallet.slice(-4)}
          </span>
          <CopyButton text={c.agentWallet} />
        </Row>

        <Row label="Credential ID">
          <span className="text-[#6B90C8] text-[10px] truncate max-w-[160px]" style={{ fontFamily: "var(--font-mono)" }}>
            {c.credentialId.slice(0, 16)}...
          </span>
          <CopyButton text={c.credentialId} />
        </Row>

        <Row label="OARS Score">
          <div className="flex items-center gap-2 flex-1">
            <div className="flex-1 h-1 bg-[#032D7A] rounded-full">
              <div className="h-full bg-[#014CDC] rounded-full" style={{ width: `${c.oarsScore}%` }} />
            </div>
            <span className="text-[#F2F7FF] text-[10px]" style={{ fontFamily: "var(--font-mono)" }}>
              {c.oarsScore}
            </span>
          </div>
        </Row>

        <Row label="Slash Count">
          <span className={`text-[10px] ${c.slashCount > 0 ? "text-[#ef4444]" : "text-[#22c55e]"}`} style={{ fontFamily: "var(--font-mono)" }}>
            {c.slashCount}
          </span>
        </Row>

        <Row label="Scope">
          <span className="text-[#6B90C8] text-[10px]" style={{ fontFamily: "var(--font-mono)" }}>
            {c.scope || "—"}
          </span>
        </Row>

        <Row label="Issued">
          <span className="text-[#6B90C8] text-[10px]" style={{ fontFamily: "var(--font-mono)" }}>
            {new Date(c.issuedAt * 1000).toLocaleDateString()}
          </span>
        </Row>
      </div>

      {/* Footer */}
      <div className="px-5 py-2.5 border-t border-[#032D7A] flex items-center justify-between">
        <span className="text-[9px] text-[#032D7A] tracking-widest truncate" style={{ fontFamily: "var(--font-mono)" }}>
          {c.pubkey.slice(0, 20)}...
        </span>
        <CopyButton text={c.pubkey} />
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-24 text-[9px] text-[#6B90C8] tracking-widest uppercase shrink-0" style={{ fontFamily: "var(--font-mono)" }}>
        {label}
      </span>
      <div className="flex items-center gap-1 flex-1">{children}</div>
    </div>
  );
}
