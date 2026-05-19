import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface Props {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function PageHeader({ title, description, action }: Omit<Props, "children" | "className">) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-gradient">{title}</h1>
        {description != null && description !== false && (
          <div className="text-sm text-muted-foreground mt-1.5 max-w-xl">{description}</div>
        )}
      </div>
      {action}
    </div>
  );
}

export function Panel({ title, description, action, children, className }: Props) {
  return (
    <section
      className={cn("glass rounded-xl p-5", className)}
      style={{ boxShadow: "var(--shadow-elevated)" }}
    >
      <header className="flex items-start justify-between gap-3 mb-4">
        <div>
          <h3 className="text-sm font-semibold tracking-tight">{title}</h3>
          {description && <p className="text-xs text-muted-foreground mt-0.5">{description}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}
