import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

interface Props {
  label: string;
  value: string;
  delta?: number;
  icon?: LucideIcon;
  hint?: string;
  accent?: "primary" | "success" | "warning" | "destructive";
  className?: string;
  /** Conteúdo ao passar o mouse (tooltip) */
  tooltipContent?: ReactNode;
}

const accentBg: Record<NonNullable<Props["accent"]>, string> = {
  primary: "bg-primary/15 text-primary",
  success: "bg-success/15 text-success",
  warning: "bg-warning/15 text-warning",
  destructive: "bg-destructive/15 text-destructive",
};

export function KpiCard({
  label,
  value,
  delta,
  icon: Icon,
  hint,
  accent = "primary",
  className,
  tooltipContent,
}: Props) {
  const positive = (delta ?? 0) >= 0;
  const inner = (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: "easeOut" }}
      className={cn(
        "glass rounded-xl p-5 relative overflow-hidden",
        tooltipContent && "cursor-help",
        className,
      )}
      style={{ boxShadow: "var(--shadow-elevated)" }}
    >
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent" />
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1.5">
          <div className="text-xs uppercase tracking-[0.14em] text-muted-foreground">{label}</div>
          <div className="text-2xl font-semibold tabular-nums tracking-tight">{value}</div>
          {hint && <div className="text-xs text-muted-foreground">{hint}</div>}
        </div>
        {Icon && (
          <div className={cn("size-10 grid place-items-center rounded-lg", accentBg[accent])}>
            <Icon className="size-5" />
          </div>
        )}
      </div>
      {typeof delta === "number" && (
        <div
          className={cn(
            "mt-3 inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-md",
            positive ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive",
          )}
        >
          {positive ? <ArrowUpRight className="size-3" /> : <ArrowDownRight className="size-3" />}
          {positive ? "+" : ""}
          {delta.toFixed(1)}%
          <span className="text-muted-foreground font-normal ml-1">vs período anterior</span>
        </div>
      )}
    </motion.div>
  );

  if (!tooltipContent) return inner;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className="w-full outline-none rounded-xl">{inner}</div>
      </TooltipTrigger>
      <TooltipContent
        side="top"
        className="max-w-xs bg-popover text-popover-foreground border border-border shadow-lg px-3 py-2 text-xs leading-relaxed"
      >
        {tooltipContent}
      </TooltipContent>
    </Tooltip>
  );
}
