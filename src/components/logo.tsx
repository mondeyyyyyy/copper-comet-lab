export function DeltaMark({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 52 52"
      className={className}
      aria-hidden="true"
    >
      <polygon points="26,6 26,42 6,42" fill="#6366f1" />
      <polygon points="26,6 46,42 26,42" fill="#4f46e5" />
    </svg>
  );
}

export function DeltaLogo({
  size = "default",
  className,
}: {
  size?: "sm" | "default" | "lg";
  className?: string;
}) {
  const sizes = {
    sm: { mark: 18, text: "text-sm font-semibold" },
    default: { mark: 24, text: "text-base font-semibold" },
    lg: { mark: 44, text: "text-3xl font-semibold" },
  };
  const s = sizes[size];

  return (
    <div className={`flex items-center gap-2 ${className ?? ""}`}>
      <DeltaMark size={s.mark} />
      <span
        className={`${s.text} tracking-tight text-foreground`}
      >
        Contrail
      </span>
    </div>
  );
}

export function DeltaWordmark({ className }: { className?: string }) {
  return (
    <span className={`font-semibold tracking-tight ${className ?? ""}`}>
      Contrail
    </span>
  );
}
