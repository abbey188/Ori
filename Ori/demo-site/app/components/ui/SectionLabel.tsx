export function SectionLabel({ children }: { children: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="w-0.5 h-4 bg-[#014CDC]" aria-hidden="true" />
      <span
        className="text-[#014CDC] text-[10px] font-semibold tracking-[0.25em] uppercase"
        style={{ fontFamily: "var(--font-body)" }}
      >
        {children}
      </span>
    </div>
  );
}
