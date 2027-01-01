import Link from "next/link";

interface EmptyStateProps {
  title: string;
  description: string;
  action?: {
    label: string;
    href: string;
  };
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="border-2 border-dashed border-foreground/30 p-8 text-center">
      <h3 className="font-mono text-sm font-bold uppercase tracking-wide">
        {title}
      </h3>
      <p className="mt-2 font-mono text-xs text-muted-foreground">
        {description}
      </p>
      {action && (
        <Link
          href={action.href}
          className="mt-4 inline-block border-2 border-foreground bg-foreground px-4 py-2 font-mono text-xs font-bold uppercase text-background transition-colors hover:bg-transparent hover:text-foreground"
        >
          {action.label}
        </Link>
      )}
    </div>
  );
}
