"use client";

import { useState } from "react";

export default function Waitlist() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [msg, setMsg] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setState("loading");
    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (data.success) {
        setState("success");
        setMsg("You're on the list. We'll be in touch.");
        setEmail("");
      } else {
        setState("error");
        setMsg(data.error ?? "Something went wrong.");
      }
    } catch {
      setState("error");
      setMsg("Network error — please try again.");
    }
  };

  return (
    <section
      className="py-32 px-6 relative overflow-hidden"
      style={{
        background: "linear-gradient(to bottom, #00091E, #010E32 50%, #00091E)",
      }}
    >
      {/* Top border accent */}
      <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-[#014CDC] to-transparent" />

      <div className="max-w-2xl mx-auto flex flex-col items-center gap-10 text-center">
        <div className="flex flex-col gap-4">
          <h2
            className="text-[clamp(2.5rem,6vw,5rem)] leading-[1.0] font-light"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Build with Ori.{" "}
            <span className="text-[#014CDC] italic block">Request early access.</span>
          </h2>
          <p
            className="text-[#6B90C8] text-base leading-relaxed"
            style={{ fontFamily: "var(--font-body)" }}
          >
            Join protocols and developers building on the agent credential layer.
          </p>
        </div>

        {state === "success" ? (
          <div className="flex items-center gap-2 px-6 py-3 rounded-lg" style={{ background: "#010E32", border: "1px solid #22c55e33" }}>
            <span className="w-1.5 h-1.5 rounded-full bg-[#22c55e]" />
            <p className="text-[#22c55e] text-sm" style={{ fontFamily: "var(--font-mono)" }}>
              {msg}
            </p>
          </div>
        ) : (
          <form onSubmit={submit} className="flex gap-3 w-full max-w-md">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@protocol.xyz"
              required
              className="flex-1 px-4 py-3 bg-[#010E32] border border-[#032D7A] text-[#F2F7FF] text-sm rounded-sm focus:outline-none focus:border-[#014CDC] placeholder:text-[#6B90C8]/50 transition-colors"
              style={{ fontFamily: "var(--font-mono)" }}
            />
            <button
              type="submit"
              disabled={state === "loading"}
              className="px-5 py-3 bg-[#014CDC] text-[#F2F7FF] text-xs font-semibold tracking-widest rounded-sm hover:bg-[#0257f5] disabled:opacity-50 disabled:cursor-not-allowed transition-colors shrink-0"
              style={{ fontFamily: "var(--font-body)" }}
            >
              {state === "loading" ? "..." : "JOIN WAITLIST"}
            </button>
          </form>
        )}

        {state === "error" && (
          <p className="text-[#ef4444] text-xs" style={{ fontFamily: "var(--font-mono)" }}>
            {msg}
          </p>
        )}
      </div>
    </section>
  );
}
