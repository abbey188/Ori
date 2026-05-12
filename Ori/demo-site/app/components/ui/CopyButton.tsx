"use client";

import { useState } from "react";
import { Copy, Check } from "lucide-react";

export function CopyButton({ text, className = "" }: { text: string; className?: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <button
      onClick={copy}
      className={`p-1 rounded text-[#6B90C8] hover:text-[#F2F7FF] transition-colors ${className}`}
      title="Copy to clipboard"
      type="button"
    >
      {copied ? (
        <Check size={12} className="text-[#22c55e]" />
      ) : (
        <Copy size={12} />
      )}
    </button>
  );
}
