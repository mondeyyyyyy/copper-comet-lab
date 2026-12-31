export function TrailMark({ size = 24, className }: { size?: number; className?: string }) {
  const w = size;
  const h = Math.round(size * 0.3);
  return (
    <svg
      width={w}
      height={h}
      viewBox="0 0 50 10"
      className={className}
      aria-hidden="true"
    >
      <rect x="0" y="3" width="3" height="4" fill="currentColor" opacity="0.15" />
      <rect x="7" y="3" width="6" height="4" fill="currentColor" opacity="0.3" />
      <rect x="17" y="3" width="10" height="4" fill="currentColor" opacity="0.5" />
      <rect x="31" y="3" width="19" height="4" fill="currentColor" opacity="0.85" />
    </svg>
  );
}

export function TrailIcon({ size = 32, variant = "dark" }: { size?: number; variant?: "dark" | "light" }) {
  const bg = variant === "dark" ? "#1a1a1a" : "#f0ede6";
  const fg = variant === "dark" ? "#f0ede6" : "#1a1a1a";
  const r = Math.round(size * 0.08);
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx={r} fill={bg} />
      <rect x="4" y="14" width="2" height="4" rx="0.5" fill={fg} opacity="0.2" />
      <rect x="8" y="14" width="4" height="4" rx="0.5" fill={fg} opacity="0.4" />
      <rect x="14" y="14" width="6" height="4" rx="0.5" fill={fg} opacity="0.6" />
      <rect x="22" y="14" width="7" height="4" rx="0.5" fill={fg} opacity="0.9" />
    </svg>
  );
}

export function TrailIconCircle({ size = 32, variant = "dark" }: { size?: number; variant?: "dark" | "light" }) {
  const bg = variant === "dark" ? "#1a1a1a" : "#f0ede6";
  const fg = variant === "dark" ? "#f0ede6" : "#1a1a1a";
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="16" fill={bg} />
      <rect x="5" y="14" width="2" height="4" rx="0.5" fill={fg} opacity="0.2" />
      <rect x="9" y="14" width="4" height="4" rx="0.5" fill={fg} opacity="0.4" />
      <rect x="15" y="14" width="5" height="4" rx="0.5" fill={fg} opacity="0.6" />
      <rect x="22" y="14" width="6" height="4" rx="0.5" fill={fg} opacity="0.9" />
    </svg>
  );
}

export function ContrailLogo({
  size = "default",
  className,
}: {
  size?: "sm" | "default" | "lg";
  className?: string;
}) {
  const sizes = {
    sm: { trail: 20, text: "text-sm" },
    default: { trail: 28, text: "text-[15px]" },
    lg: { trail: 48, text: "text-2xl" },
  };
  const s = sizes[size];

  return (
    <span className={`inline-flex items-center gap-2 ${className ?? ""}`}>
      <TrailMark size={s.trail} />
      <span className={`${s.text} font-bold uppercase tracking-[0.04em]`}>
        Contrail
      </span>
    </span>
  );
}

// Keep old exports as aliases for anything that still imports them
export const DeltaMark = TrailMark;
export const DeltaLogo = ContrailLogo;
export function DeltaWordmark({ className }: { className?: string }) {
  return (
    <span className={`font-bold uppercase tracking-[0.04em] ${className ?? ""}`}>
      Contrail
    </span>
  );
}
