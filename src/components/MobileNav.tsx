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
  Upload,
  FileText,
  Layers,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useFinance } from "@/lib/store";

const navBase = [
  { to: "/", label: "Visão", icon: LayoutDashboard, key: "home" },
  { to: "/personal", label: "Pessoal", icon: Wallet, key: "personal" },
  { to: "/business", label: "", icon: Briefcase, key: "business" },
  { to: "/contratos", label: "Contratos", icon: FileText, key: "contratos" },
  { to: "/parcelamentos", label: "Parcelas", icon: Layers, key: "parcelamentos" },
  { to: "/extratos", label: "Extrato", icon: Upload, key: "extratos" },
  { to: "/cards", label: "Cartões", icon: CreditCard, key: "cards" },
  { to: "/investments", label: "Invest.", icon: TrendingUp, key: "investments" },
  { to: "/goals", label: "Metas", icon: Target, key: "goals" },
  { to: "/reports", label: "Relat.", icon: FileBarChart, key: "reports" },
  { to: "/settings", label: "Config", icon: Settings, key: "settings" },
];

export function MobileNav() {
  const path = useRouterState({ select: (r) => r.location.pathname });
  const companyTabName = useFinance((s) => s.appSettings?.companyTabName || "Empresa");
  const items = navBase.map((it) =>
    it.key === "business"
      ? {
          ...it,
          label: companyTabName.length > 10 ? `${companyTabName.slice(0, 9)}…` : companyTabName,
        }
      : it,
  );

  return (
    <nav className="md:hidden fixed bottom-3 inset-x-3 z-40 glass rounded-2xl px-2 py-2 flex justify-between overflow-x-auto scrollbar-thin">
      {items.map((it) => {
        const active = it.to === "/" ? path === "/" : path.startsWith(it.to);
        return (
          <Link
            key={it.to}
            to={it.to}
            className={cn(
              "flex flex-col items-center gap-0.5 px-2.5 py-1.5 rounded-lg text-[10px] font-medium shrink-0 max-w-[64px]",
              active ? "text-primary bg-primary/10" : "text-muted-foreground",
            )}
          >
            <it.icon className="size-4 shrink-0" />
            <span className="truncate w-full text-center leading-tight">{it.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
