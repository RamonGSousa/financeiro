import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Database, RefreshCw, Trash2, Sparkles, Landmark } from "lucide-react";
import { Panel, PageHeader } from "@/components/Panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useFinance } from "@/lib/store";
import { getStorageInfo } from "@/lib/persistence/desktopAppDataStorage";
import { toast } from "sonner";
import {
  DEFAULT_APP_SETTINGS,
  type BankAccount,
  type BankAccountProfile,
  type BankAccountType,
} from "@/lib/types";

export const Route = createFileRoute("/settings")({
  head: () => ({ meta: [{ title: "Configurações — Finance Hub" }] }),
  component: Settings,
});

function Settings() {
  const reset = useFinance((s) => s.resetSeed);
  const resetAll = useFinance((s) => s.resetApplication);
  const clear = useFinance((s) => s.clearAll);
  const resetOnboarding = useFinance((s) => s.resetOnboarding);
  const reopenSetup = useFinance((s) => s.reopenSetupWizard);
  const updateAppSettings = useFinance((s) => s.updateAppSettings);
  const appShortTitleStore = useFinance(
    (s) => s.appSettings?.appShortTitle ?? DEFAULT_APP_SETTINGS.appShortTitle,
  );
  const companyTabNameStore = useFinance(
    (s) => s.appSettings?.companyTabName ?? DEFAULT_APP_SETTINGS.companyTabName,
  );
  /** Primitivos: seletor que devolve objeto novo a cada snapshot causava loop infinito (React #185). */
  const countTx = useFinance((s) => (Array.isArray(s.transactions) ? s.transactions.length : 0));
  const countInv = useFinance((s) => (Array.isArray(s.investments) ? s.investments.length : 0));
  const countGoals = useFinance((s) => (Array.isArray(s.goals) ? s.goals.length : 0));
  const countClients = useFinance((s) => (Array.isArray(s.clients) ? s.clients.length : 0));
  const countCards = useFinance((s) => (Array.isArray(s.creditCards) ? s.creditCards.length : 0));
  const bankAccounts = useFinance((s) => s.bankAccounts);
  const addBankAccount = useFinance((s) => s.addBankAccount);
  const updateBankAccount = useFinance((s) => s.updateBankAccount);

  const [newAccNome, setNewAccNome] = useState("");
  const [newAccTipo, setNewAccTipo] = useState<BankAccountType>("corrente");
  const [newAccPerfil, setNewAccPerfil] = useState<BankAccountProfile>("pf");

  const [appTitle, setAppTitle] = useState(appShortTitleStore);
  const [companyTab, setCompanyTab] = useState(companyTabNameStore);
  const [storagePaths, setStoragePaths] = useState<{
    userData: string;
    appDataFile: string;
    startedMarker: string;
  } | null>(null);

  useEffect(() => {
    setAppTitle((prev) => (prev === appShortTitleStore ? prev : appShortTitleStore));
    setCompanyTab((prev) => (prev === companyTabNameStore ? prev : companyTabNameStore));
  }, [appShortTitleStore, companyTabNameStore]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const info = await getStorageInfo();
      if (cancelled || !info) return;
      setStoragePaths({
        userData: info.userData,
        appDataFile: info.appDataFile,
        startedMarker: info.startedMarker,
      });
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const saveAppearance = () => {
    const t = appTitle.trim();
    const c = companyTab.trim();
    if (!t || !c) {
      toast.error("Preencha o nome do app e o nome da aba da empresa.");
      return;
    }
    updateAppSettings({ appShortTitle: t, companyTabName: c });
    toast.success("Aparência salva.");
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Configurações" description="Gerencie dados locais e preferências." />

      <Panel
        title="Aparência e nomes"
        description="Nome no topo e rótulo da aba de negócio na barra lateral."
      >
        <div className="grid sm:grid-cols-2 gap-4 max-w-2xl">
          <div className="space-y-2">
            <Label htmlFor="settings-app-title">Nome do app (cabeçalho)</Label>
            <Input
              id="settings-app-title"
              value={appTitle}
              onChange={(e) => setAppTitle(e.target.value)}
              placeholder="Ex.: Minhas Finanças"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="settings-company-tab">Nome da aba empresa / negócio</Label>
            <Input
              id="settings-company-tab"
              value={companyTab}
              onChange={(e) => setCompanyTab(e.target.value)}
              placeholder="Ex.: Meu negócio"
            />
          </div>
        </div>
        <Button type="button" className="mt-4" onClick={saveAppearance}>
          Salvar aparência
        </Button>
      </Panel>

      <Panel
        title="Contas (extratos e saldos)"
        description="Renomeie as contas exibidas no app ou crie contas adicionais para organizar lançamentos."
        action={<Landmark className="size-4 text-primary" />}
      >
        <div className="space-y-4 max-w-2xl">
          <div className="space-y-3">
            {bankAccounts.map((a) => (
              <AccountRowEditor key={a.id} acc={a} />
            ))}
          </div>
          <div className="border-t border-border pt-4 space-y-3">
            <p className="text-sm font-medium text-foreground">Nova conta</p>
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="new-acc-nome">Nome</Label>
                <Input
                  id="new-acc-nome"
                  value={newAccNome}
                  onChange={(e) => setNewAccNome(e.target.value)}
                  placeholder="Ex.: Conta C6 PJ"
                />
              </div>
              <div className="space-y-2">
                <Label>Tipo</Label>
                <Select
                  value={newAccTipo}
                  onValueChange={(v) => setNewAccTipo(v as BankAccountType)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="corrente">Conta corrente</SelectItem>
                    <SelectItem value="cartao">Cartão (sem extrato por enquanto)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Perfil</Label>
                <Select
                  value={newAccPerfil}
                  onValueChange={(v) => setNewAccPerfil(v as BankAccountProfile)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pj">Pessoa jurídica</SelectItem>
                    <SelectItem value="pf">Pessoa física</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                const nome = newAccNome.trim();
                if (!nome) {
                  toast.error("Informe o nome da nova conta.");
                  return;
                }
                addBankAccount({
                  nome,
                  tipo: newAccTipo,
                  perfil: newAccPerfil,
                  aceitaExtrato: newAccTipo === "corrente",
                });
                setNewAccNome("");
                toast.success("Conta adicionada.");
              }}
            >
              Adicionar conta
            </Button>
          </div>
        </div>
      </Panel>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Panel
          title="Banco Local"
          description="Todos os dados ficam persistidos no próprio computador (pasta do app)."
          action={<Database className="size-4 text-primary" />}
        >
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
            <Stat label="Transações" value={countTx} />
            <Stat label="Investimentos" value={countInv} />
            <Stat label="Metas" value={countGoals} />
            <Stat label="Clientes" value={countClients} />
            <Stat label="Cartões" value={countCards} />
          </div>
          <div className="mt-4 space-y-2 text-xs text-muted-foreground border-t border-border pt-4">
            <p className="font-medium text-foreground">Onde ficam os arquivos (app desktop)</p>
            {storagePaths ? (
              <>
                <p>
                  <span className="text-muted-foreground">Pasta userData:</span>
                  <br />
                  <code className="text-[11px] break-all text-foreground/90">
                    {storagePaths.userData}
                  </code>
                </p>
                <p>
                  <span className="text-muted-foreground">Arquivo principal (dados):</span>
                  <br />
                  <code className="text-[11px] break-all text-foreground/90">
                    {storagePaths.appDataFile}
                  </code>
                </p>
                <p>
                  <span className="text-muted-foreground">
                    Marcador de arranque (sempre criado ao abrir o app):
                  </span>
                  <br />
                  <code className="text-[11px] break-all text-foreground/90">
                    {storagePaths.startedMarker}
                  </code>
                </p>
              </>
            ) : (
              <p>
                Se estes caminhos não aparecerem, o app não está rodando com o bridge do Electron
                (preload/IPC) — os dados não serão gravados em disco.
              </p>
            )}
          </div>
        </Panel>

        <Panel title="Operações de dados" description="Cadastro, demonstração e limpeza.">
          <div className="space-y-3">
            <Button
              variant="outline"
              className="w-full justify-start gap-2"
              onClick={() => {
                reopenSetup();
                toast.success("Cadastro inicial aberto na próxima tela.");
              }}
            >
              <Sparkles className="size-4" />
              Abrir cadastro inicial novamente
            </Button>
            <Button
              variant="outline"
              className="w-full justify-start gap-2"
              onClick={() => {
                const ok = window.confirm(
                  "Zerar tudo e refazer cadastro vai apagar TODOS os dados locais. Tem certeza?",
                );
                if (!ok) return;
                resetOnboarding();
                toast.success("Dados apagados. O cadastro inicial será exibido.");
              }}
            >
              <Sparkles className="size-4" />
              Zerar tudo e refazer cadastro
            </Button>
            <Button
              variant="outline"
              className="w-full justify-start gap-2 hover:bg-destructive/10 hover:text-destructive hover:border-destructive/50"
              onClick={() => {
                const ok = window.confirm(
                  "Redefinir aplicativo vai apagar TODOS os seus dados locais (cartões, transações, metas, clientes etc.).\n\nTem certeza que deseja continuar?",
                );
                if (!ok) return;
                resetAll();
                toast.success("Aplicativo redefinido. Cadastro inicial será exibido.");
              }}
            >
              <Trash2 className="size-4" />
              Redefinir aplicativo
            </Button>
            <Button
              variant="outline"
              className="w-full justify-start gap-2"
              onClick={() => {
                reset();
                toast.success("Banco repopulado");
              }}
            >
              <RefreshCw className="size-4" />
              Carregar dados de demonstração
            </Button>
            <Button
              variant="outline"
              className="w-full justify-start gap-2 hover:bg-destructive/10 hover:text-destructive hover:border-destructive/50"
              onClick={() => {
                const ok = window.confirm(
                  "Apagar todos os dados vai remover o arquivo de persistência local. Tem certeza?",
                );
                if (!ok) return;
                clear();
                toast.success("Todos os dados foram apagados");
              }}
            >
              <Trash2 className="size-4" />
              Apagar todos os dados
            </Button>
          </div>
        </Panel>
      </div>

      <Panel title="Sobre" description={DEFAULT_APP_SETTINGS.appShortTitle}>
        <p className="text-sm text-muted-foreground leading-relaxed">
          Aplicação local para organizar finanças pessoais e do seu negócio. Os dados ficam neste
          navegador (ou no app desktop). Use Relatórios para exportar quando precisar.
        </p>
      </Panel>
    </div>
  );
}

function AccountRowEditor({ acc }: { acc: BankAccount }) {
  const updateBankAccount = useFinance((s) => s.updateBankAccount);
  const [nome, setNome] = useState(acc.nome);
  useEffect(() => {
    setNome(acc.nome);
  }, [acc.nome, acc.id]);

  return (
    <div className="flex flex-col sm:flex-row gap-2 sm:items-end">
      <div className="flex-1 space-y-1.5">
        <Label className="text-xs text-muted-foreground">
          {acc.custom ? "Conta personalizada" : "Conta padrão"} · {acc.id}
        </Label>
        <Input value={nome} onChange={(e) => setNome(e.target.value)} />
      </div>
      <Button
        type="button"
        size="sm"
        className="shrink-0"
        onClick={() => {
          const t = nome.trim();
          if (!t) {
            toast.error("Nome não pode ficar vazio.");
            return;
          }
          updateBankAccount(acc.id, { nome: t });
          toast.success("Nome da conta atualizado.");
        }}
      >
        Salvar nome
      </Button>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-border bg-white/[0.02] px-3 py-2.5">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-xl font-semibold tabular-nums">{value}</div>
    </div>
  );
}
