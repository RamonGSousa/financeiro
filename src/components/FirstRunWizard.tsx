import { useEffect, useMemo, useState } from "react";
import {
  Building2,
  CreditCard,
  FileSpreadsheet,
  Landmark,
  LineChart,
  Plus,
  Sparkles,
  Target,
  Trash2,
  Users,
  Wallet,
  X,
} from "lucide-react";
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
import type { Area, ContractKind, TxStatus, TxType } from "@/lib/types";
import { GOAL_CATEGORY_OPTIONS } from "@/lib/types";
import { accountsAcceptingExtrato } from "@/lib/bankAccounts";
import { fmtCurrency } from "@/lib/format";
import { toast } from "sonner";
import { useNavigate } from "@tanstack/react-router";

const CARD_COLORS = [
  "linear-gradient(135deg, oklch(0.55 0.18 256), oklch(0.38 0.14 258))",
  "linear-gradient(135deg, oklch(0.42 0.12 200), oklch(0.28 0.08 220))",
  "linear-gradient(135deg, oklch(0.50 0.14 150), oklch(0.32 0.10 160))",
];

type WCard = { name: string; lastFour: string; limit: string; brand: string; dueDay: string };
type WClient = {
  name: string;
  monthlyValue: string;
  contractKind: ContractKind;
  contractMonths: string;
  totalContractValue: string;
};
type WTx = {
  title: string;
  amount: string;
  type: TxType;
  area: Area;
  category: string;
  status: TxStatus;
  cardIndex: string;
};
type WInv = {
  assetName: string;
  category: string;
  invested: string;
  profitability: string;
  quantity: string;
  dividendPerCota: string;
  date: string;
};
type WGoal = { title: string; target: string; current: string; deadline: string; category: string };

const emptyCard = (): WCard => ({ name: "", lastFour: "", limit: "", brand: "Visa", dueDay: "10" });
const emptyClient = (): WClient => ({
  name: "",
  monthlyValue: "",
  contractKind: "recurring",
  contractMonths: "12",
  totalContractValue: "",
});
const emptyTx = (): WTx => ({
  title: "",
  amount: "",
  type: "expense",
  area: "personal",
  category: "",
  status: "paid",
  cardIndex: "",
});
const emptyInv = (): WInv => ({
  assetName: "",
  category: "Renda fixa",
  invested: "",
  profitability: "",
  quantity: "",
  dividendPerCota: "",
  date: new Date().toISOString().slice(0, 10),
});
const emptyGoal = (): WGoal => ({
  title: "",
  target: "",
  current: "0",
  deadline: new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10),
  category: GOAL_CATEGORY_OPTIONS[0].value,
});

function wizardTxContaId(t: WTx, cardIds: string[]): string {
  const ci = t.cardIndex === "" ? -1 : parseInt(t.cardIndex, 10);
  const usesPersonalCard = t.area === "personal" && ci >= 0 && ci < cardIds.length;
  if (usesPersonalCard) return "pf-cartao";
  if (t.area === "personal") return "pf-corrente";
  return "pj-corrente";
}

function parseMoney(v: string) {
  const n = parseFloat(String(v).replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

export function FirstRunWizard({ insertMode = false }: { insertMode?: boolean }) {
  const updateAppSettings = useFinance((s) => s.updateAppSettings);
  const completeSetupWizard = useFinance((s) => s.completeSetupWizard);
  const closeSetupWizard = useFinance((s) => s.closeSetupWizard);
  const setupWizardOpen = useFinance((s) => s.setupWizardOpen);
  const appSettings = useFinance((s) => s.appSettings);
  const addCreditCard = useFinance((s) => s.addCreditCard);
  const addClient = useFinance((s) => s.addClient);
  const addTransaction = useFinance((s) => s.addTransaction);
  const addInvestment = useFinance((s) => s.addInvestment);
  const addGoal = useFinance((s) => s.addGoal);

  const navigate = useNavigate();
  const bankAccounts = useFinance((s) => s.bankAccounts);
  const extratoAccounts = useMemo(() => accountsAcceptingExtrato(bankAccounts), [bankAccounts]);

  const [step, setStep] = useState(0);
  const [appShortTitle, setAppShortTitle] = useState("Finance Hub");
  const [companyTabName, setCompanyTabName] = useState("Empresa");
  const [cards, setCards] = useState<WCard[]>([]);
  const [clients, setClients] = useState<WClient[]>([]);
  const [txs, setTxs] = useState<WTx[]>([]);
  const [invs, setInvs] = useState<WInv[]>([]);
  const [goals, setGoals] = useState<WGoal[]>([]);

  useEffect(() => {
    if (!insertMode || !setupWizardOpen) return;
    setStep(1);
    setCards([]);
    setClients([]);
    setTxs([]);
    setInvs([]);
    setGoals([]);
    setAppShortTitle(appSettings.appShortTitle);
    setCompanyTabName(appSettings.companyTabName);
  }, [insertMode, setupWizardOpen, appSettings.appShortTitle, appSettings.companyTabName]);

  const persistWizardData = (): boolean => {
    if (!insertMode) {
      if (!appShortTitle.trim() || !companyTabName.trim()) {
        toast.error("Informe o nome do app e o nome da aba da empresa.");
        return false;
      }
      updateAppSettings({
        appShortTitle: appShortTitle.trim(),
        companyTabName: companyTabName.trim(),
      });
    }

    const cardIds: string[] = [];
    cards.forEach((c, i) => {
      if (!c.name.trim() || !c.lastFour.trim() || !c.limit.trim()) return;
      const id = addCreditCard({
        name: c.name.trim(),
        lastFour: c.lastFour.replace(/\D/g, "").slice(-4).padStart(4, "0"),
        limit: parseMoney(c.limit),
        brand: c.brand.trim() || "Cartão",
        dueDay: Math.min(28, Math.max(1, parseInt(c.dueDay, 10) || 10)),
        color: CARD_COLORS[i % CARD_COLORS.length],
      });
      cardIds.push(id);
    });

    clients.forEach((cl) => {
      if (!cl.name.trim() || !cl.monthlyValue.trim()) return;
      const monthly = parseMoney(cl.monthlyValue);
      const months =
        cl.contractKind === "freelance" ? null : parseInt(cl.contractMonths, 10) || null;
      const total = cl.totalContractValue.trim()
        ? parseMoney(cl.totalContractValue)
        : months
          ? monthly * months
          : null;
      addClient({
        name: cl.name.trim(),
        monthlyValue: monthly,
        active: true,
        contractKind: cl.contractKind,
        contractMonths: months,
        totalContractValue: total,
      });
      addTransaction({
        title: `Contrato: ${cl.name.trim()}`,
        amount: monthly,
        type: "income",
        category: "Contratos",
        area: "business",
        paymentMethod: "Contrato",
        cardType: "none",
        status: "paid",
        recurring: cl.contractKind === "recurring",
        client: cl.name.trim(),
        date: new Date().toISOString(),
        contaId: "pj-corrente",
      });
    });

    txs.forEach((t) => {
      if (!t.title.trim() || !t.amount.trim()) return;
      const ci = t.cardIndex === "" ? -1 : parseInt(t.cardIndex, 10);
      const cardType =
        t.area === "personal" && ci >= 0 && ci < cardIds.length ? cardIds[ci]! : ("none" as const);
      addTransaction({
        title: t.title.trim(),
        amount: parseMoney(t.amount),
        type: t.type,
        category: t.category.trim() || (t.type === "income" ? "Receitas" : "Outros"),
        area: t.area,
        paymentMethod: cardType !== "none" ? "Cartão de Crédito" : "Outros",
        cardType,
        status: t.status,
        recurring: false,
        date: new Date().toISOString(),
        contaId: wizardTxContaId(t, cardIds),
      });
    });

    invs.forEach((inv) => {
      if (!inv.assetName.trim() || !inv.invested.trim()) return;
      const invested = parseMoney(inv.invested);
      const qty = parseMoney(inv.quantity) || 0;
      const div = parseMoney(inv.dividendPerCota) || 0;
      let profitability = parseMoney(inv.profitability) || 0;
      const isFii =
        inv.category === "Fundos imobiliários (FII)" && qty > 0 && div > 0 && invested > 0;
      if (isFii) profitability = ((div * qty * 12) / invested) * 100;
      addInvestment({
        assetName: inv.assetName.trim(),
        category: inv.category,
        investedAmount: invested,
        profitability,
        quantity: qty || undefined,
        dividendPerCota: div || undefined,
        date: new Date(inv.date).toISOString(),
      });
    });

    goals.forEach((g) => {
      if (!g.title.trim() || !g.target.trim()) return;
      addGoal({
        title: g.title.trim(),
        targetAmount: parseMoney(g.target),
        currentAmount: parseMoney(g.current),
        deadline: new Date(g.deadline).toISOString(),
        category: g.category,
      });
    });

    return true;
  };

  const finish = (opts?: { openExtratoContaId?: string }) => {
    if (!persistWizardData()) return;
    if (opts?.openExtratoContaId) {
      sessionStorage.setItem("financeHub.preselectExtratoConta", opts.openExtratoContaId);
    }
    if (insertMode) {
      closeSetupWizard();
      if (opts?.openExtratoContaId) {
        toast.success("Dados salvos. Escolha o arquivo na tela de extratos.");
        navigate({ to: "/extratos" });
      } else {
        toast.success("Novos registros adicionados aos seus dados existentes.");
      }
      return;
    }
    completeSetupWizard();
    if (opts?.openExtratoContaId) {
      toast.success("Cadastro concluído. Escolha o arquivo na tela de extratos.");
      navigate({ to: "/extratos" });
    } else {
      toast.success("Cadastro concluído. Bem-vindo ao seu painel financeiro.");
    }
  };

  const cancelInsert = () => {
    closeSetupWizard();
    toast.message("Inserção cancelada", {
      description: "Nenhum dado novo foi gravado.",
    });
  };

  const steps = [
    { title: "Identidade", icon: Sparkles },
    { title: "Cartões", icon: CreditCard },
    { title: "Clientes", icon: Users },
    { title: "Movimentações", icon: Wallet },
    { title: "Investimentos", icon: LineChart },
    { title: "Metas", icon: Target },
    { title: "Extrato", icon: FileSpreadsheet },
    { title: "Revisão", icon: Landmark },
  ];

  const visibleSteps = insertMode ? steps.slice(1) : steps;

  return (
    <div
      className={
        insertMode
          ? "fixed inset-0 z-50 bg-background/98 backdrop-blur-sm flex flex-col border-l border-border shadow-2xl"
          : "min-h-screen bg-background flex flex-col"
      }
      role={insertMode ? "dialog" : undefined}
      aria-modal={insertMode ? true : undefined}
      aria-label={insertMode ? "Inserir dados" : "Cadastro inicial"}
    >
      <header className="border-b border-border px-6 py-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div
            className="size-10 rounded-xl grid place-items-center"
            style={{ background: "var(--gradient-primary)" }}
          >
            <Sparkles className="size-5 text-primary-foreground" />
          </div>
          <div>
            <h1 className="font-semibold text-lg">
              {insertMode ? "Inserir dados" : "Cadastro inicial"}
            </h1>
            <p className="text-xs text-muted-foreground">
              {insertMode
                ? "Formulário vazio para novos registros. O que já existe no app permanece salvo e visível atrás."
                : "Dados começam zerados — preencha o que quiser agora ou depois nas abas."}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden sm:flex gap-1">
            {visibleSteps.map((s, i) => {
              const stepIndex = insertMode ? i + 1 : i;
              return (
                <button
                  key={s.title}
                  type="button"
                  onClick={() => setStep(stepIndex)}
                  className={`text-[10px] uppercase tracking-wider px-2 py-1 rounded-md border ${
                    stepIndex === step
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-transparent text-muted-foreground"
                  }`}
                >
                  {i + 1}. {s.title}
                </button>
              );
            })}
          </div>
          {insertMode && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-9"
              aria-label="Fechar sem salvar"
              onClick={cancelInsert}
            >
              <X className="size-5" />
            </Button>
          )}
        </div>
      </header>

      <main className="flex-1 overflow-y-auto px-6 py-8 max-w-3xl mx-auto w-full space-y-6">
        {step === 0 && !insertMode && (
          <section className="space-y-4">
            <h2 className="text-xl font-semibold flex items-center gap-2">
              <Building2 className="size-5" /> Nome do aplicativo e da empresa
            </h2>
            <p className="text-sm text-muted-foreground">
              O nome curto aparece no topo; o outro nome substitui a aba da empresa na barra lateral
              (ex.: nome da sua empresa, não precisa ser &quot;EVOZZN&quot;).
            </p>
            <div className="space-y-2">
              <Label>Nome do app (cabeçalho)</Label>
              <Input
                value={appShortTitle}
                onChange={(e) => setAppShortTitle(e.target.value)}
                placeholder="Ex.: Minhas Finanças"
              />
            </div>
            <div className="space-y-2">
              <Label>Nome da aba &quot;empresa / negócio&quot;</Label>
              <Input
                value={companyTabName}
                onChange={(e) => setCompanyTabName(e.target.value)}
                placeholder="Ex.: Meu CNPJ, Studio X…"
              />
            </div>
            <div className="flex flex-wrap gap-2 pt-4">
              <Button type="button" variant="outline" onClick={finish}>
                Finalizar só com isso (dados vazios)
              </Button>
              <Button type="button" onClick={() => setStep(1)}>
                Continuar para cartões
              </Button>
            </div>
          </section>
        )}

        {step === 1 && (
          <section className="space-y-4">
            <h2 className="text-xl font-semibold flex items-center gap-2">
              <CreditCard className="size-5" /> Cartões de crédito
            </h2>
            <p className="text-sm text-muted-foreground">
              Cadastre cartões reais (últimos 4 dígitos, limite). Você poderá editar ou excluir
              depois na aba Cartões.
            </p>
            {cards.map((c, i) => (
              <div
                key={i}
                className="grid sm:grid-cols-2 gap-3 p-4 rounded-xl border border-border bg-card/40"
              >
                <div className="sm:col-span-2 flex justify-between items-center">
                  <span className="text-xs font-medium text-muted-foreground">Cartão {i + 1}</span>
                  <button
                    type="button"
                    className="text-destructive opacity-70 hover:opacity-100"
                    onClick={() => setCards(cards.filter((_, j) => j !== i))}
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
                <div>
                  <Label className="text-xs">Nome no cartão</Label>
                  <Input
                    value={c.name}
                    onChange={(e) => {
                      const n = [...cards];
                      n[i] = { ...n[i]!, name: e.target.value };
                      setCards(n);
                    }}
                  />
                </div>
                <div>
                  <Label className="text-xs">Últimos 4 números</Label>
                  <Input
                    maxLength={4}
                    value={c.lastFour}
                    onChange={(e) => {
                      const n = [...cards];
                      n[i] = { ...n[i]!, lastFour: e.target.value.replace(/\D/g, "").slice(0, 4) };
                      setCards(n);
                    }}
                  />
                </div>
                <div>
                  <Label className="text-xs">Limite (R$)</Label>
                  <Input
                    value={c.limit}
                    onChange={(e) => {
                      const n = [...cards];
                      n[i] = { ...n[i]!, limit: e.target.value };
                      setCards(n);
                    }}
                  />
                </div>
                <div>
                  <Label className="text-xs">Bandeira</Label>
                  <Input
                    value={c.brand}
                    onChange={(e) => {
                      const n = [...cards];
                      n[i] = { ...n[i]!, brand: e.target.value };
                      setCards(n);
                    }}
                  />
                </div>
                <div>
                  <Label className="text-xs">Dia de vencimento (1–28)</Label>
                  <Input
                    value={c.dueDay}
                    onChange={(e) => {
                      const n = [...cards];
                      n[i] = { ...n[i]!, dueDay: e.target.value };
                      setCards(n);
                    }}
                  />
                </div>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-2"
              onClick={() => setCards([...cards, emptyCard()])}
            >
              <Plus className="size-4" /> Adicionar cartão
            </Button>
            <div className="flex gap-2 pt-4">
              <Button type="button" variant="ghost" onClick={() => setStep(0)}>
                Voltar
              </Button>
              <Button type="button" onClick={() => setStep(2)}>
                Próximo
              </Button>
            </div>
          </section>
        )}

        {step === 2 && (
          <section className="space-y-4">
            <h2 className="text-xl font-semibold flex items-center gap-2">
              <Users className="size-5" /> Clientes e contratos ({companyTabName})
            </h2>
            <p className="text-sm text-muted-foreground">
              Para cada cliente será criado um lançamento de receita e ele aparecerá em operações
              recentes. Freelance = valor pontual; recorrente = valor mensal, duração e total
              opcional.
            </p>
            {clients.map((cl, i) => (
              <div key={i} className="p-4 rounded-xl border border-border space-y-3 bg-card/40">
                <div className="flex justify-between">
                  <span className="text-xs text-muted-foreground">Cliente {i + 1}</span>
                  <button
                    type="button"
                    className="text-destructive"
                    onClick={() => setClients(clients.filter((_, j) => j !== i))}
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
                <Input
                  placeholder="Nome"
                  value={cl.name}
                  onChange={(e) => {
                    const n = [...clients];
                    n[i] = { ...n[i]!, name: e.target.value };
                    setClients(n);
                  }}
                />
                <div className="grid sm:grid-cols-2 gap-2">
                  <Input
                    placeholder="Valor mensal ou do projeto (R$)"
                    value={cl.monthlyValue}
                    onChange={(e) => {
                      const n = [...clients];
                      n[i] = { ...n[i]!, monthlyValue: e.target.value };
                      setClients(n);
                    }}
                  />
                  <Select
                    value={cl.contractKind}
                    onValueChange={(v: ContractKind) => {
                      const n = [...clients];
                      n[i] = { ...n[i]!, contractKind: v };
                      setClients(n);
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="recurring">Contrato recorrente</SelectItem>
                      <SelectItem value="freelance">Freelance / pontual</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {cl.contractKind === "recurring" && (
                  <div className="grid sm:grid-cols-2 gap-2">
                    <Input
                      placeholder="Duração (meses)"
                      value={cl.contractMonths}
                      onChange={(e) => {
                        const n = [...clients];
                        n[i] = { ...n[i]!, contractMonths: e.target.value };
                        setClients(n);
                      }}
                    />
                    <Input
                      placeholder="Valor total fechado (opcional)"
                      value={cl.totalContractValue}
                      onChange={(e) => {
                        const n = [...clients];
                        n[i] = { ...n[i]!, totalContractValue: e.target.value };
                        setClients(n);
                      }}
                    />
                  </div>
                )}
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-2"
              onClick={() => setClients([...clients, emptyClient()])}
            >
              <Plus className="size-4" /> Adicionar cliente
            </Button>
            <div className="flex gap-2 pt-4">
              <Button type="button" variant="ghost" onClick={() => setStep(1)}>
                Voltar
              </Button>
              <Button type="button" onClick={() => setStep(3)}>
                Próximo
              </Button>
            </div>
          </section>
        )}

        {step === 3 && (
          <section className="space-y-4">
            <h2 className="text-xl font-semibold flex items-center gap-2">
              <Wallet className="size-5" /> Movimentações iniciais
            </h2>
            <p className="text-sm text-muted-foreground">
              Lançamentos manuais (salários, contas fixas, dívidas). Cartão só para lançamentos
              pessoais e se você cadastrou cartões no passo anterior.
            </p>
            {txs.map((t, i) => (
              <div
                key={i}
                className="p-4 rounded-xl border border-border grid sm:grid-cols-2 gap-2 bg-card/40"
              >
                <div className="sm:col-span-2 flex justify-between">
                  <span className="text-xs text-muted-foreground">Lançamento {i + 1}</span>
                  <button
                    type="button"
                    className="text-destructive"
                    onClick={() => setTxs(txs.filter((_, j) => j !== i))}
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
                <Input
                  placeholder="Descrição"
                  className="sm:col-span-2"
                  value={t.title}
                  onChange={(e) => {
                    const n = [...txs];
                    n[i] = { ...n[i]!, title: e.target.value };
                    setTxs(n);
                  }}
                />
                <Input
                  placeholder="Valor (R$)"
                  value={t.amount}
                  onChange={(e) => {
                    const n = [...txs];
                    n[i] = { ...n[i]!, amount: e.target.value };
                    setTxs(n);
                  }}
                />
                <Select
                  value={t.type}
                  onValueChange={(v: TxType) => {
                    const n = [...txs];
                    n[i] = { ...n[i]!, type: v };
                    setTxs(n);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="income">Receita</SelectItem>
                    <SelectItem value="expense">Despesa</SelectItem>
                  </SelectContent>
                </Select>
                <Select
                  value={t.area}
                  onValueChange={(v: Area) => {
                    const n = [...txs];
                    n[i] = {
                      ...n[i]!,
                      area: v,
                      cardIndex: v === "business" ? "" : n[i]!.cardIndex,
                    };
                    setTxs(n);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="personal">Pessoal</SelectItem>
                    <SelectItem value="business">{companyTabName}</SelectItem>
                  </SelectContent>
                </Select>
                <Input
                  placeholder="Categoria"
                  value={t.category}
                  onChange={(e) => {
                    const n = [...txs];
                    n[i] = { ...n[i]!, category: e.target.value };
                    setTxs(n);
                  }}
                />
                <Select
                  value={t.status}
                  onValueChange={(v: TxStatus) => {
                    const n = [...txs];
                    n[i] = { ...n[i]!, status: v };
                    setTxs(n);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="paid">Pago</SelectItem>
                    <SelectItem value="pending">Pendente</SelectItem>
                  </SelectContent>
                </Select>
                {t.area === "personal" && cards.length > 0 && (
                  <div className="sm:col-span-2">
                    <Label className="text-xs">Cartão (opcional)</Label>
                    <Select
                      value={t.cardIndex || "none"}
                      onValueChange={(v) => {
                        const n = [...txs];
                        n[i] = { ...n[i]!, cardIndex: v === "none" ? "" : v };
                        setTxs(n);
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Nenhum" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Nenhum</SelectItem>
                        {cards.map((c, idx) => (
                          <SelectItem key={idx} value={String(idx)}>
                            {c.name || `Cartão ${idx + 1}`}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-2"
              onClick={() => setTxs([...txs, emptyTx()])}
            >
              <Plus className="size-4" /> Adicionar lançamento
            </Button>
            <div className="flex gap-2 pt-4">
              <Button type="button" variant="ghost" onClick={() => setStep(2)}>
                Voltar
              </Button>
              <Button type="button" onClick={() => setStep(4)}>
                Próximo
              </Button>
            </div>
          </section>
        )}

        {step === 4 && (
          <section className="space-y-4">
            <h2 className="text-xl font-semibold flex items-center gap-2">
              <LineChart className="size-5" /> Investimentos (ativos financeiros)
            </h2>
            <p className="text-sm text-muted-foreground">
              Apenas investimentos de mercado (ações, FIIs, renda fixa…). Reinvestimento na empresa
              cadastre como despesa em {companyTabName}.
            </p>
            {invs.map((inv, i) => (
              <div key={i} className="p-4 rounded-xl border border-border space-y-2 bg-card/40">
                <div className="flex justify-between">
                  <span className="text-xs text-muted-foreground">Ativo {i + 1}</span>
                  <button
                    type="button"
                    className="text-destructive"
                    onClick={() => setInvs(invs.filter((_, j) => j !== i))}
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
                <Input
                  placeholder="Nome (ex.: ticker do FII)"
                  value={inv.assetName}
                  onChange={(e) => {
                    const n = [...invs];
                    n[i] = { ...n[i]!, assetName: e.target.value };
                    setInvs(n);
                  }}
                />
                <Select
                  value={inv.category}
                  onValueChange={(v) => {
                    const n = [...invs];
                    n[i] = { ...n[i]!, category: v };
                    setInvs(n);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Renda fixa">Renda fixa</SelectItem>
                    <SelectItem value="Fundos imobiliários (FII)">
                      Fundos imobiliários (FII)
                    </SelectItem>
                    <SelectItem value="Ações">Ações</SelectItem>
                    <SelectItem value="Tesouro Direto">Tesouro Direto</SelectItem>
                    <SelectItem value="Fundos de investimento">Fundos de investimento</SelectItem>
                    <SelectItem value="Criptoativos">Criptoativos</SelectItem>
                    <SelectItem value="Exterior / dólar">Exterior / dólar</SelectItem>
                    <SelectItem value="Outros">Outros</SelectItem>
                  </SelectContent>
                </Select>
                <div className="grid sm:grid-cols-2 gap-2">
                  <Input
                    placeholder="Valor investido (R$)"
                    value={inv.invested}
                    onChange={(e) => {
                      const n = [...invs];
                      n[i] = { ...n[i]!, invested: e.target.value };
                      setInvs(n);
                    }}
                  />
                  <Input
                    type="date"
                    value={inv.date}
                    onChange={(e) => {
                      const n = [...invs];
                      n[i] = { ...n[i]!, date: e.target.value };
                      setInvs(n);
                    }}
                  />
                </div>
                {inv.category === "Fundos imobiliários (FII)" && (
                  <div className="grid sm:grid-cols-2 gap-2">
                    <Input
                      placeholder="Quantidade de cotas"
                      value={inv.quantity}
                      onChange={(e) => {
                        const n = [...invs];
                        n[i] = { ...n[i]!, quantity: e.target.value };
                        setInvs(n);
                      }}
                    />
                    <Input
                      placeholder="Dividendo por cota (R$/mês)"
                      value={inv.dividendPerCota}
                      onChange={(e) => {
                        const n = [...invs];
                        n[i] = { ...n[i]!, dividendPerCota: e.target.value };
                        setInvs(n);
                      }}
                    />
                  </div>
                )}
                <Input
                  placeholder="Rentabilidade % a.a. (opcional se FII preenchido)"
                  value={inv.profitability}
                  onChange={(e) => {
                    const n = [...invs];
                    n[i] = { ...n[i]!, profitability: e.target.value };
                    setInvs(n);
                  }}
                />
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-2"
              onClick={() => setInvs([...invs, emptyInv()])}
            >
              <Plus className="size-4" /> Adicionar investimento
            </Button>
            <div className="flex gap-2 pt-4">
              <Button type="button" variant="ghost" onClick={() => setStep(3)}>
                Voltar
              </Button>
              <Button type="button" onClick={() => setStep(5)}>
                Próximo
              </Button>
            </div>
          </section>
        )}

        {step === 5 && (
          <section className="space-y-4">
            <h2 className="text-xl font-semibold flex items-center gap-2">
              <Target className="size-5" /> Metas
            </h2>
            <p className="text-sm text-muted-foreground">
              A categoria da meta só organiza o tipo de objetivo (reserva, viagem, empresa…).
            </p>
            {goals.map((g, i) => (
              <div key={i} className="p-4 rounded-xl border border-border space-y-2 bg-card/40">
                <div className="flex justify-between">
                  <span className="text-xs text-muted-foreground">Meta {i + 1}</span>
                  <button
                    type="button"
                    className="text-destructive"
                    onClick={() => setGoals(goals.filter((_, j) => j !== i))}
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
                <Input
                  placeholder="Título"
                  value={g.title}
                  onChange={(e) => {
                    const n = [...goals];
                    n[i] = { ...n[i]!, title: e.target.value };
                    setGoals(n);
                  }}
                />
                <div className="grid sm:grid-cols-2 gap-2">
                  <Input
                    placeholder="Valor alvo"
                    value={g.target}
                    onChange={(e) => {
                      const n = [...goals];
                      n[i] = { ...n[i]!, target: e.target.value };
                      setGoals(n);
                    }}
                  />
                  <Input
                    placeholder="Já guardado"
                    value={g.current}
                    onChange={(e) => {
                      const n = [...goals];
                      n[i] = { ...n[i]!, current: e.target.value };
                      setGoals(n);
                    }}
                  />
                </div>
                <div className="grid sm:grid-cols-2 gap-2">
                  <Input
                    type="date"
                    value={g.deadline}
                    onChange={(e) => {
                      const n = [...goals];
                      n[i] = { ...n[i]!, deadline: e.target.value };
                      setGoals(n);
                    }}
                  />
                  <Select
                    value={g.category}
                    onValueChange={(v) => {
                      const n = [...goals];
                      n[i] = { ...n[i]!, category: v };
                      setGoals(n);
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {GOAL_CATEGORY_OPTIONS.map((o) => (
                        <SelectItem key={o.value} value={o.value}>
                          {o.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  {GOAL_CATEGORY_OPTIONS.find((x) => x.value === g.category)?.hint}
                </p>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-2"
              onClick={() => setGoals([...goals, emptyGoal()])}
            >
              <Plus className="size-4" /> Adicionar meta
            </Button>
            <div className="flex gap-2 pt-4">
              <Button type="button" variant="ghost" onClick={() => setStep(4)}>
                Voltar
              </Button>
              <Button type="button" onClick={() => setStep(6)}>
                Próximo
              </Button>
            </div>
          </section>
        )}

        {step === 6 && (
          <section className="space-y-4">
            <h2 className="text-xl font-semibold flex items-center gap-2">
              <FileSpreadsheet className="size-5" /> Importe seu primeiro extrato
            </h2>
            <p className="text-sm text-muted-foreground">
              Opcional: você pode importar agora ou depois em{" "}
              <strong className="text-foreground">Extratos</strong>. Só contas correntes aceitam
              arquivo de extrato; escolha a conta antes do upload.
            </p>
            <div className="space-y-3">
              {extratoAccounts.map((acc) => (
                <div
                  key={acc.id}
                  className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 rounded-xl border border-border bg-card/40"
                >
                  <div>
                    <div className="text-sm font-medium">{acc.nome}</div>
                    <div className="text-xs text-muted-foreground">
                      {acc.perfil === "pj" ? "Pessoa jurídica" : "Pessoa física"}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        toast.message("Sem problema — importe quando quiser em Extratos.")
                      }
                    >
                      Pular por enquanto
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => finish({ openExtratoContaId: acc.id })}
                    >
                      Importar extrato agora
                    </Button>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex gap-2 pt-4">
              <Button type="button" variant="ghost" onClick={() => setStep(5)}>
                Voltar
              </Button>
              <Button type="button" onClick={() => setStep(7)}>
                Continuar para revisão
              </Button>
            </div>
          </section>
        )}

        {step === 7 && (
          <section className="space-y-4">
            <h2 className="text-xl font-semibold">Revisão</h2>
            <ul className="text-sm space-y-2 text-muted-foreground">
              <li>
                App: <span className="text-foreground font-medium">{appShortTitle}</span> · Aba
                empresa: <span className="text-foreground font-medium">{companyTabName}</span>
              </li>
              <li>Cartões: {cards.filter((c) => c.name.trim()).length}</li>
              <li>Clientes: {clients.filter((c) => c.name.trim()).length}</li>
              <li>Lançamentos: {txs.filter((t) => t.title.trim()).length}</li>
              <li>Investimentos: {invs.filter((i) => i.assetName.trim()).length}</li>
              <li>Metas: {goals.filter((g) => g.title.trim()).length}</li>
            </ul>
            <div className="flex gap-2 pt-4">
              <Button type="button" variant="ghost" onClick={() => setStep(6)}>
                Voltar
              </Button>
              <Button type="button" onClick={() => finish()}>
                {insertMode ? "Adicionar registros" : "Concluir cadastro"}
              </Button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
