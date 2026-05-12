"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { CredentialCard, type CredentialData } from "./ui/CredentialCard";
import { SectionLabel } from "./ui/SectionLabel";

type ApiResult = {
  credentials: CredentialData[];
  wallet: string;
  error?: string;
};

export default function CredentialExplorer() {
  const [wallet, setWallet] = useState("");
  const [result, setResult] = useState<ApiResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wallet.trim()) return;
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const res = await fetch(`/api/credential/${encodeURIComponent(wallet.trim())}`);
      const data: ApiResult = await res.json();
      if (data.error) setError(data.error);
      else setResult(data);
    } catch {
      setError("Network error — please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="py-24 px-6 bg-[#010E32]/40">
      <div className="max-w-7xl mx-auto flex flex-col gap-12">
        <div className="flex flex-col gap-6 max-w-2xl">
          <SectionLabel>EXPLORER</SectionLabel>
          <h2
            className="text-[clamp(2rem,5vw,4rem)] leading-[1.05] font-light text-[#F2F7FF]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Search any agent.{" "}
            <span className="text-[#014CDC] italic">Verify any credential.</span>
          </h2>
          <p
            className="text-[#6B90C8] text-sm leading-relaxed"
            style={{ fontFamily: "var(--font-body)" }}
          >
            Paste a Solana wallet address to fetch all Ori credentials issued to that agent on devnet.
          </p>
        </div>

        {/* Input */}
        <form onSubmit={search} className="flex gap-3 max-w-2xl">
          <div className="relative flex-1">
            <Search
              size={14}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6B90C8]"
            />
            <input
              type="text"
              value={wallet}
              onChange={(e) => setWallet(e.target.value)}
              placeholder="Solana wallet address..."
              className="w-full pl-9 pr-4 py-3 bg-[#010E32] border border-[#032D7A] text-[#F2F7FF] text-sm rounded-sm focus:outline-none focus:border-[#014CDC] placeholder:text-[#6B90C8]/50 transition-colors"
              style={{ fontFamily: "var(--font-mono)" }}
            />
          </div>
          <button
            type="submit"
            disabled={loading || !wallet.trim()}
            className="px-5 py-3 bg-[#014CDC] text-[#F2F7FF] text-xs font-semibold tracking-widest rounded-sm hover:bg-[#0257f5] disabled:opacity-50 disabled:cursor-not-allowed transition-colors shrink-0"
            style={{ fontFamily: "var(--font-body)" }}
          >
            {loading ? "SEARCHING..." : "SEARCH →"}
          </button>
        </form>

        {/* Results */}
        {error && (
          <p className="text-[#ef4444] text-sm" style={{ fontFamily: "var(--font-mono)" }}>
            {error}
          </p>
        )}

        {result && result.credentials.length === 0 && (
          <p className="text-[#6B90C8] text-sm" style={{ fontFamily: "var(--font-mono)" }}>
            No credentials found on devnet for this wallet.
          </p>
        )}

        {result && result.credentials.length > 0 && (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {result.credentials.map((c) => (
              <CredentialCard key={c.pubkey} c={c} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
