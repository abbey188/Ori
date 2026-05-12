import { Suspense } from "react";

async function fetchStats() {
  try {
    const base = process.env.NEXT_PUBLIC_BASE_URL ?? "http://localhost:3000";
    const res = await fetch(`${base}/api/stats`, { next: { revalidate: 30 } });
    if (!res.ok) throw new Error();
    return res.json() as Promise<{
      credentials: number;
      active: number;
      protocols: number;
      scoringEngines: number;
      fallback?: boolean;
    }>;
  } catch {
    return { credentials: 4, active: 3, protocols: 1, scoringEngines: 1, fallback: true };
  }
}

async function StatsContent() {
  const stats = await fetchStats();
  return (
    <div className="flex flex-wrap items-center justify-center gap-8 md:gap-12">
      <Stat label="Credentials Issued" value={stats.credentials} />
      <Divider />
      <Stat label="Active" value={stats.active} />
      <Divider />
      <Stat label="Protocols" value={stats.protocols} />
      <Divider />
      <Stat label="Scoring Engines" value={stats.scoringEngines} />
      <Divider />
      <div className="flex items-center gap-1.5">
        <span className="w-1.5 h-1.5 rounded-full bg-[#22c55e] animate-pulse-dot" />
        <span
          className="text-[#6B90C8] text-[10px] tracking-widest"
          style={{ fontFamily: "var(--font-mono)" }}
        >
          SOLANA DEVNET{stats.fallback ? " · CACHED" : ""}
        </span>
      </div>
    </div>
  );
}

function StatsFallback() {
  return (
    <div className="flex items-center justify-center gap-2">
      <span className="w-1.5 h-1.5 rounded-full bg-[#22c55e] animate-pulse-dot" />
      <span className="text-[#6B90C8] text-[10px] tracking-widest" style={{ fontFamily: "var(--font-mono)" }}>
        LOADING DEVNET STATS...
      </span>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center gap-2.5">
      <span
        className="text-[#F2F7FF] text-sm font-semibold tabular-nums"
        style={{ fontFamily: "var(--font-mono)" }}
      >
        {value}
      </span>
      <span
        className="text-[#6B90C8] text-[10px] tracking-widest uppercase"
        style={{ fontFamily: "var(--font-body)" }}
      >
        {label}
      </span>
    </div>
  );
}

function Divider() {
  return <span className="hidden sm:block w-px h-3 bg-[#032D7A]" aria-hidden="true" />;
}

export default function StatsBar() {
  return (
    <div className="border-y border-[#032D7A] bg-[#010E32]/60 py-3 px-6">
      <div className="max-w-7xl mx-auto">
        <Suspense fallback={<StatsFallback />}>
          <StatsContent />
        </Suspense>
      </div>
    </div>
  );
}
