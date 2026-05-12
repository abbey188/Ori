const NAV_LINKS = [
  { label: "DEMO",       href: "#demo" },
  { label: "PROBLEM",    href: "#problem" },
  { label: "SOLUTION",   href: "#solution" },
  { label: "OARS",       href: "#oars" },
  { label: "DEVELOPERS", href: "#developers" },
];

const SOCIAL_LINKS = [
  { label: "X (TWITTER)", href: "#" },
  { label: "GITHUB",      href: "#" },
  { label: "SPEC",        href: "#" },
];

function FooterLogoMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <circle cx="9" cy="12" r="7" stroke="#4C9FFF" strokeWidth="1.2" fill="none" fillOpacity="0.08" />
      <circle cx="15" cy="12" r="7" stroke="#014CDC" strokeWidth="1.2" fill="none" fillOpacity="0.08" />
      <path d="M12 7.5 L12.6 11.4 L16.5 12 L12.6 12.6 L12 16.5 L11.4 12.6 L7.5 12 L11.4 11.4 Z" fill="#F2F7FF" fillOpacity="0.9" />
    </svg>
  );
}

export default function Footer() {
  return (
    <footer
      className="px-6 pt-16 pb-8"
      style={{ background: "#00091E", borderTop: "1px solid #032D7A" }}
    >
      <div className="max-w-7xl mx-auto">
        {/* Main footer grid */}
        <div className="grid md:grid-cols-3 gap-12 pb-12 border-b border-[#032D7A]">
          {/* Left: logo + tagline */}
          <div className="flex flex-col gap-4" style={{ opacity: 0.85 }}>
            <div className="flex items-center gap-2">
              <FooterLogoMark />
              <span
                className="text-[#F2F7FF] font-display text-lg font-light tracking-[0.15em] uppercase"
                style={{ fontFamily: "var(--font-display)" }}
              >
                ori
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#22c55e] animate-pulse-dot" />
              <span
                className="text-[#6B90C8] text-[9px] tracking-widest"
                style={{ fontFamily: "var(--font-mono)" }}
              >
                LIVE · DEVNET
              </span>
            </div>
            <p
              className="text-[#6B90C8] text-xs leading-relaxed max-w-[200px]"
              style={{ fontFamily: "var(--font-body)" }}
            >
              The credential protocol for AI agents. Score. Bind. Slash. Verify.
            </p>
          </div>

          {/* Center: navigation */}
          <div className="flex flex-col gap-4">
            <p
              className="text-[#6B90C8] text-[9px] tracking-[0.25em] uppercase font-semibold"
              style={{ fontFamily: "var(--font-body)" }}
            >
              NAVIGATE
            </p>
            <ul className="flex flex-col gap-3">
              {NAV_LINKS.map((link) => (
                <li key={link.label}>
                  <a
                    href={link.href}
                    className="text-[#6B90C8] hover:text-[#F2F7FF] text-xs tracking-widest transition-colors"
                    style={{ fontFamily: "var(--font-body)" }}
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Right: social */}
          <div className="flex flex-col gap-4">
            <p
              className="text-[#6B90C8] text-[9px] tracking-[0.25em] uppercase font-semibold"
              style={{ fontFamily: "var(--font-body)" }}
            >
              ELSEWHERE
            </p>
            <ul className="flex flex-col gap-3">
              {SOCIAL_LINKS.map((link) => (
                <li key={link.label}>
                  <a
                    href={link.href}
                    className="text-[#6B90C8] hover:text-[#F2F7FF] text-xs tracking-widest transition-colors"
                    style={{ fontFamily: "var(--font-body)" }}
                  >
                    ↗ {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p
            className="text-[#032D7A] text-[9px] tracking-widest"
            style={{ fontFamily: "var(--font-mono)" }}
          >
            © 2026 ORI PROTOCOL · ALL RIGHTS RESERVED
          </p>
          <p
            className="text-[#032D7A] text-[9px] tracking-widest"
            style={{ fontFamily: "var(--font-mono)" }}
          >
            BEP9KGF6vYMB1LwGymsPZSYtkEXDU15NHUjAb9HMvPF3
          </p>
        </div>
      </div>
    </footer>
  );
}
