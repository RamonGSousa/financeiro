import type { Period } from "@/lib/selectors";
import { cn } from "@/lib/utils";

const allOpts: { v: Period; label: string }[] = [
  { v: "week", label: "1S" },
  { v: "month", label: "1M" },
  { v: "quarter", label: "3M" },
  { v: "semester", label: "6M" },
  { v: "year", label: "1A" },
];

export function PeriodTabs({
  value,
  onChange,
  allowed,
}: {
  value: Period;
  onChange: (p: Period) => void;
  allowed?: Period[];
}) {
  const opts = allowed ? allOpts.filter((o) => allowed.includes(o.v)) : allOpts;
  return (
    <div className="inline-flex p-1 rounded-lg bg-white/[0.03] border border-border">
      {opts.map((o) => (
        <button
          key={o.v}
          onClick={() => onChange(o.v)}
          className={cn(
            "px-3 py-1.5 text-xs font-medium rounded-md transition-all",
            value === o.v
              ? "bg-primary text-primary-foreground shadow-[var(--shadow-glow)]"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
