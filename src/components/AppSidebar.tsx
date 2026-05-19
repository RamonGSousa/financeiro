import { Link, useRouterState } from "@tanstack/react-router";
import {
  LayoutDashboard,
  Wallet,
  Briefcase,
  CreditCard,
  TrendingUp,
  Target,
  FileBarChart,
  Settings,
  Sparkles,
  Upload,
  FileText,
  Layers,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useFinance } from "@/lib/store";

const navBase = [
  { to: "/", label: "Visão Geral", icon: LayoutDashboard, key: "home" },
  { to: "/personal", label: "Pessoal", icon: Wallet, key: "personal" },
  { to: "/business", label: "", icon: Briefcase, key: "business" },
  { to: "/contratos", label: "Contratos", icon: FileText, key: "contratos" },
  { to: "/parcelamentos", label: "Parcelamentos", icon: Layers, key: "parcelamentos" },
  { to: "/extratos", label: "Extratos", icon: Upload, key: "extratos" },
  { to: "/cards", label: "Cartões", icon: CreditCard, key: "cards" },
  { to: "/investments", label: "Investimentos", icon: TrendingUp, key: "investments" },
  { to: "/goals", label: "Metas", icon: Target, key: "goals" },
  { to: "/reports", label: "Relatórios", icon: FileBarChart, key: "reports" },
  { to: "/settings", label: "Configurações", icon: Settings, key: "settings" },
];

export function AppSidebar() {
  const path = useRouterState({ select: (r) => r.location.pathname });
  const companyTabName = useFinance((s) => s.appSettings?.companyTabName || "Empresa");
  const appShortTitle = useFinance((s) => s.appSettings?.appShortTitle || "Finance Hub");

  const items = navBase.map((it) =>
    it.key === "business" ? { ...it, label: companyTabName } : it,
  );

  return (
    <aside className="hidden md:flex w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar/80 backdrop-blur-xl">
      <div className="flex items-center gap-2.5 px-5 h-16 border-b border-sidebar-border">
        <div
          className="size-9 rounded-xl grid place-items-center"
          style={{ background: "var(--gradient-primary)", boxShadow: "var(--shadow-glow)" }}
        >
          <Sparkles className="size-4 text-primary-foreground" />
        </div>
        <div>
          <div className="text-sm font-semibold tracking-tight text-sidebar-foreground">
            {appShortTitle}
          </div>
          <div className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
            Organização financeira
          </div>
        </div>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 scrollbar-thin overflow-y-auto">
        <div className="px-2 pb-2 text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
          Área de trabalho
        </div>
        {items.map((it) => {
          const active = it.to === "/" ? path === "/" : path.startsWith(it.to);
          return (
            <Link
              key={it.to}
              to={it.to}
              className={cn(
                "group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-all",
                active
                  ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_0_0_0_1px_var(--color-sidebar-border)]"
                  : "text-sidebar-foreground/75 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
              )}
            >
              <span
                className={cn(
                  "grid place-items-center size-7 rounded-md transition-colors",
                  active
                    ? "bg-primary/15 text-primary"
                    : "bg-white/[0.03] text-sidebar-foreground/60 group-hover:text-sidebar-foreground",
                )}
              >
                <it.icon className="size-4" />
              </span>
              <span className="font-medium">{it.label}</span>
              {active && (
                <span className="ml-auto size-1.5 rounded-full bg-primary shadow-[0_0_8px_var(--color-primary)]" />
              )}
            </Link>
          );
        })}
      </nav>

      <div className="m-3 p-4 rounded-xl glass">
        <div className="text-xs text-muted-foreground">Status</div>
        <div className="mt-1 flex items-center gap-2 text-sm">
          <span className="size-2 rounded-full bg-success animate-pulse" />
          <span className="font-medium">Dados só neste dispositivo</span>
        </div>
      </div>
    </aside>
  );
}
