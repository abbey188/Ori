"use client";

import { useEffect, useState } from "react";
import { CopyButton } from "../ui/CopyButton";

type Addresses = {
  programId: string;
  configPda: string;
  scoringEngine: string;
  protocol: string;
  rpcUrl: string;
};

export function AttestationPanel() {
  const [addrs, setAddrs] = useState<Addresses | null>(null);

  useEffect(() => {
    fetch("/api/attestation")
      .then((r) => r.json())
      .then(setAddrs)
      .catch(() => {});
  }, []);

  const rows: Array<{ label: string; key: keyof Addresses }> = [
    { label: "PROGRAM", key: "programId" },
    { label: "CONFIG", key: "configPda" },
    { label: "SCORING ENGINE", key: "scoringEngine" },
    { label: "PROTOCOL", key: "protocol" },
  ];

  return (
    <div
      className="rounded-xl p-5 flex flex-col gap-3"
      style={{ background: "#010E32", border: "1px solid #032D7A" }}
    >
      <p
        className="text-[#6B90C8] text-[9px] tracking-widest uppercase mb-1"
        style={{ fontFamily: "var(--font-mono)" }}
      >
        Live Attestation Infrastructure · Devnet
      </p>

      {rows.map(({ label, key }) => (
        <div key={key} className="flex items-center gap-2">
          <span
            className="w-28 text-[9px] text-[#6B90C8] tracking-widest shrink-0"
            style={{ fontFamily: "var(--font-mono)" }}
          >
            {label}
          </span>
          <span
            className="text-[#F2F7FF] text-[10px] truncate flex-1"
            style={{ fontFamily: "var(--font-mono)" }}
          >
            {addrs ? addrs[key] : "loading..."}
          </span>
          {addrs && <CopyButton text={addrs[key]} />}
        </div>
      ))}

      <div className="mt-2 pt-3 border-t border-[#032D7A]">
        <p
          className="text-[#6B90C8] text-[9px] tracking-widest"
          style={{ fontFamily: "var(--font-mono)" }}
        >
          NO WALLET REQUIRED FOR THIS DEMO.
        </p>
      </div>
    </div>
  );
}
