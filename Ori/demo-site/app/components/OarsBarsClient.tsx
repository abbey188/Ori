"use client";

import { useEffect, useRef, useState } from "react";

type Feature = { key: string; label: string; value: number; desc: string };

export function OarsBarsClient({ features }: { features: Feature[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setVisible(true); obs.disconnect(); } },
      { threshold: 0.2 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return (
    <div ref={ref} className="flex flex-col gap-4 max-w-2xl">
      {features.map((f, i) => (
        <div key={f.key} className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <div className="flex flex-col gap-0.5">
              <span
                className="text-[#F2F7FF] text-xs font-semibold tracking-wide"
                style={{ fontFamily: "var(--font-body)" }}
              >
                {f.label}
              </span>
              <span className="text-[#6B90C8] text-[9px]" style={{ fontFamily: "var(--font-body)" }}>
                {f.desc}
              </span>
            </div>
            <span
              className="text-[#4C9FFF] text-sm font-semibold tabular-nums"
              style={{ fontFamily: "var(--font-mono)" }}
            >
              {f.value}
            </span>
          </div>
          <div className="h-1.5 bg-[#032D7A] rounded-full overflow-hidden">
            <div
              className="h-full rounded-full bg-[#014CDC] transition-all duration-[1200ms] ease-out"
              style={{
                width: visible ? `${f.value}%` : "0%",
                transitionDelay: `${i * 80}ms`,
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
