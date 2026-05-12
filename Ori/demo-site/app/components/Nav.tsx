"use client";

import { useEffect, useState } from "react";
import Image from "next/image";

const NAV_LINKS = [
  { label: "DEMO", href: "#demo" },
  { label: "PROBLEM", href: "#problem" },
  { label: "SOLUTION", href: "#solution" },
  { label: "DEVELOPERS", href: "#developers" },
];

export default function Nav() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 60);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <nav
      className={[
        "fixed top-0 left-0 right-0 z-50 transition-all duration-300",
        scrolled
          ? "backdrop-blur-md bg-[#00091E]/80 border-b border-[#032D7A]"
          : "bg-transparent",
      ].join(" ")}
    >
      <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
        {/* Logo */}
        <a href="#" className="flex items-center gap-2.5 group">
          <LogoMark />
          <span
            className="text-[#F2F7FF] font-display text-xl font-light tracking-[0.15em] uppercase"
            style={{ fontFamily: "var(--font-display)" }}
          >
            ori
          </span>
        </a>

        {/* Center links */}
        <ul className="hidden md:flex items-center gap-8">
          {NAV_LINKS.map((link) => (
            <li key={link.label}>
              <a
                href={link.href}
                className="text-[#6B90C8] hover:text-[#F2F7FF] text-xs font-body font-semibold tracking-widest transition-colors duration-200"
                style={{ fontFamily: "var(--font-body)" }}
              >
                {link.label}
              </a>
            </li>
          ))}
        </ul>

        {/* Right: devnet pill + CTA */}
        <div className="flex items-center gap-4">
          <span
            className="hidden sm:flex items-center gap-1.5 text-[#6B90C8] text-[10px] tracking-widest"
            style={{ fontFamily: "var(--font-mono)" }}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#22c55e] animate-pulse-dot inline-block" />
            LIVE · DEVNET
          </span>
          <a
            href="#demo"
            className="px-4 py-1.5 bg-[#014CDC] text-[#F2F7FF] text-xs font-semibold tracking-widest rounded-sm hover:bg-[#0257f5] transition-colors duration-200"
            style={{ fontFamily: "var(--font-body)" }}
          >
            TRY DEMO →
          </a>
        </div>
      </div>
    </nav>
  );
}

function LogoMark() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Two interlocking circles */}
      <circle
        cx="9"
        cy="12"
        r="7"
        stroke="#4C9FFF"
        strokeWidth="1.2"
        fill="none"
        fillOpacity="0.08"
      />
      <circle
        cx="15"
        cy="12"
        r="7"
        stroke="#014CDC"
        strokeWidth="1.2"
        fill="none"
        fillOpacity="0.08"
      />
      {/* 4-pointed star / compass in centre */}
      <path
        d="M12 7.5 L12.6 11.4 L16.5 12 L12.6 12.6 L12 16.5 L11.4 12.6 L7.5 12 L11.4 11.4 Z"
        fill="#F2F7FF"
        fillOpacity="0.9"
      />
    </svg>
  );
}
