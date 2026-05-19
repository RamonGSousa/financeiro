import { useEffect } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppSidebar } from "@/components/AppSidebar";
import { MobileNav } from "@/components/MobileNav";
import { FirstRunWizard } from "@/components/FirstRunWizard";
import { ContaFilterSelect } from "@/components/ContaFilterSelect";
import { Search, Bell, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useFinance } from "@/lib/store";
import { loadAppData } from "@/lib/persistence/desktopAppDataStorage";

import appCss from "../styles.css?url";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-gradient">404</h1>
        <h2 className="mt-4 text-xl font-semibold">Página não encontrada</h2>
        <p className="mt-2 text-sm text-muted-foreground">Esta página não existe ou foi movida.</p>
        <Link
          to="/"
          className="mt-6 inline-flex items-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          Voltar ao início
        </Link>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold">Algo deu errado</h1>
        <p className="mt-2 text-sm text-muted-foreground">{error.message}</p>
        <button
          onClick={() => {
            router.invalidate();
            reset();
          }}
          className="mt-6 inline-flex items-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          Tentar novamente
        </button>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Finance Hub — gestão financeira pessoal e empresarial" },
      {
        name: "description",
        content:
          "Organize finanças pessoais e do seu negócio com dados locais no navegador ou no app.",
      },
      { property: "og:title", content: "Finance Hub — gestão financeira pessoal e empresarial" },
      { name: "twitter:title", content: "Finance Hub — gestão financeira pessoal e empresarial" },
      {
        property: "og:description",
        content:
          "Organize finanças pessoais e do seu negócio com dados locais no navegador ou no app.",
      },
      {
        name: "twitter:description",
        content:
          "Organize finanças pessoais e do seu negócio com dados locais no navegador ou no app.",
      },
      { name: "twitter:card", content: "summary" },
      { property: "og:type", content: "website" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className="dark">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function Topbar() {
  const short = useFinance((s) => s.appSettings?.appShortTitle || "FH");
  const reopenSetupWizard = useFinance((s) => s.reopenSetupWizard);
  const initials =
    short
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? "")
      .join("") || "FH";

  return (
    <header className="h-16 px-5 md:px-8 flex items-center justify-between border-b border-border bg-background/60 backdrop-blur-xl sticky top-0 z-30">
      <div className="flex items-center gap-3 flex-1 max-w-md">
        <div className="hidden md:flex items-center gap-2 px-3 py-2 rounded-lg bg-white/[0.03] border border-border w-full">
          <Search className="size-4 text-muted-foreground" />
          <input
            placeholder="Buscar transações, clientes, metas…"
            className="bg-transparent outline-none text-sm flex-1 placeholder:text-muted-foreground/70"
          />
          <kbd className="text-[10px] text-muted-foreground px-1.5 py-0.5 rounded bg-white/[0.05] border border-border">
            ⌘K
          </kbd>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <ContaFilterSelect className="hidden md:block" />
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label="Abrir cadastro de dados"
          className="gap-1.5 text-xs font-medium px-2 sm:px-3"
          onClick={() => {
            reopenSetupWizard();
            toast.message("Inserir dados", {
              description:
                "Preencha apenas o que deseja adicionar. Seus registros atuais permanecem na tela.",
            });
          }}
          title="Abrir assistente de cadastro (movimentações, cartões, metas…)"
        >
          <Sparkles className="size-3.5 shrink-0" />
          <span className="hidden sm:inline">Inserir dados</span>
        </Button>
        <button className="size-9 grid place-items-center rounded-lg bg-white/[0.03] border border-border hover:bg-white/[0.06] transition">
          <Bell className="size-4" />
        </button>
        <div
          className="size-9 rounded-lg grid place-items-center text-xs font-semibold min-w-9"
          style={{ background: "var(--gradient-primary)" }}
          title={short}
        >
          {initials}
        </div>
      </div>
    </header>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const persistHydrated = useFinance((s) => s.persistHydrated);
  const setupWizardOpen = useFinance((s) => s.setupWizardOpen);
  const initialSetupDone = useFinance((s) => s.appSettings.initialSetupDone === true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await loadAppData();
        if (cancelled) return;
        useFinance.getState().hydrateFromStorage(data);
      } catch (e) {
        // fix: async loadAppData sem try/catch deixava hidratação pendurada se IPC/rede falhar
        console.error("[hydrate] loadAppData:", e);
        if (!cancelled) useFinance.getState().hydrateFromStorage(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const isFirstRun = !initialSetupDone;
  const isInsertDataOverlay = initialSetupDone && setupWizardOpen;

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={250}>
        {!persistHydrated ? (
          <div className="min-h-screen bg-background" aria-busy="true" />
        ) : isFirstRun ? (
          <FirstRunWizard />
        ) : (
          <>
            <div className="min-h-screen flex w-full">
              <AppSidebar />
              <div className="flex-1 flex flex-col min-w-0">
                <Topbar />
                <main className="flex-1 px-5 md:px-8 py-6 md:py-8 pb-24 md:pb-8 max-w-[1600px] w-full mx-auto">
                  <Outlet />
                </main>
              </div>
              <MobileNav />
            </div>
            {isInsertDataOverlay && <FirstRunWizard insertMode />}
          </>
        )}
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}
