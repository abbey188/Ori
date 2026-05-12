"use client";

import { useState } from "react";
import { CopyButton } from "./ui/CopyButton";

type Tab = { id: string; label: string; code: string };

export default function DevTabsClient({ tabs }: { tabs: Tab[] }) {
  const [active, setActive] = useState(tabs[0].id);
  const tab = tabs.find((t) => t.id === active) ?? tabs[0];

  return (
    <div
      className="rounded-xl overflow-hidden max-w-3xl"
      style={{ border: "1px solid #032D7A" }}
    >
      {/* Tab bar */}
      <div className="flex items-center border-b border-[#032D7A] bg-[#010E32]">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActive(t.id)}
            className={[
              "px-5 py-3 text-[10px] font-semibold tracking-widest transition-colors border-b-2",
              active === t.id
                ? "text-[#F2F7FF] border-[#014CDC]"
                : "text-[#6B90C8] border-transparent hover:text-[#F2F7FF]",
            ].join(" ")}
            style={{ fontFamily: "var(--font-body)" }}
          >
            {t.label}
          </button>
        ))}
        <div className="ml-auto pr-3">
          <CopyButton text={tab.code} />
        </div>
      </div>

      {/* Code */}
      <pre
        className="px-6 py-5 text-[12px] leading-relaxed text-[#F2F7FF] overflow-x-auto"
        style={{ fontFamily: "var(--font-mono)", background: "#00091E" }}
      >
        <code
          dangerouslySetInnerHTML={{
            __html: highlight(tab.code),
          }}
        />
      </pre>
    </div>
  );
}

// Minimal keyword highlighter — no external dep
function highlight(code: string): string {
  return code
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(
      /\b(import|from|const|await|new|true|false|process|console)\b/g,
      '<span style="color:#4C9FFF">$1</span>'
    )
    .replace(
      /(["'`])([^"'`\n]*)\1/g,
      '<span style="color:#22c55e">$1$2$1</span>'
    )
    .replace(
      /\/\/.*/g,
      '<span style="color:#6B90C8">$&</span>'
    );
}
