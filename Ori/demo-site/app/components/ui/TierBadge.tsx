const TIER_COLORS: Record<string, string> = {
  T0: "bg-[#2E5099]/20 text-[#2E5099] border-[#2E5099]/40",
  T1: "bg-[#014CDC]/20 text-[#014CDC] border-[#014CDC]/50",
  T2: "bg-[#4C9FFF]/20 text-[#4C9FFF] border-[#4C9FFF]/50",
  T3: "bg-[#F2F7FF]/10 text-[#F2F7FF] border-[#F2F7FF]/30",
};

export function TierBadge({ tier }: { tier: string }) {
  const cls = TIER_COLORS[tier] ?? TIER_COLORS.T1;
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 text-[10px] font-semibold tracking-widest border rounded-sm ${cls}`}
      style={{ fontFamily: "var(--font-mono)" }}
    >
      TIER {tier}
    </span>
  );
}
