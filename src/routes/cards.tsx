import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  CreditCard as CardIcon,
  TrendingUp,
  Calendar,
  Layers,
  Plus,
  Pencil,
  Trash2,
} from "lucide-react";
import { KpiCard } from "@/components/KpiCard";
import { Panel, PageHeader } from "@/components/Panel";
import { BarSeriesChart, DonutChart, LineSeriesChart } from "@/components/Charts";
import { CHART_COLORS } from "@/lib/chartTheme";
import { TransactionList } from "@/components/TransactionList";
import { ContaFilterSelect } from "@/components/ContaFilterSelect";
import { useFinance } from "@/lib/store";
import type { CreditCard } from "@/lib/types";
import { EMPTY_TRANSACTIONS, groupByCategory } from "@/lib/selectors";
import type { Transaction } from "@/lib/types";
import { fmtCurrency } from "@/lib/format";
import { excludeInternalTransfers } from "@/lib/accounting";
import { filterTransactionsByConta, useSessionContaFilter } from "@/lib/sessionContaFilter";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

export const Route = createFileRoute("/cards")({
  head: () => ({ meta: [{ title: "Cartões — Finance Hub" }] }),
  component: Cards,
});

const PRESET_GRADIENTS = [
  "linear-gradient(135deg, oklch(0.55 0.18 256), oklch(0.38 0.14 258))",
  "linear-gradient(135deg, oklch(0.42 0.12 200), oklch(0.28 0.08 220))",
  "linear-gradient(135deg, oklch(0.50 0.14 150), oklch(0.32 0.10 160))",
  "linear-gradient(135deg, oklch(0.48 0.10 280), oklch(0.30 0.08 285))",
];

function Cards() {
  const contaFilter = useSessionContaFilter();
  const creditCards = useFinance((s) => s.creditCards);
  const addCreditCard = useFinance((s) => s.addCreditCard);
  const updateCreditCard = useFinance((s) => s.updateCreditCard);
  const deleteCreditCard = useFinance((s) => s.deleteCreditCard);
  const allTx = useFinance((s) =>
    Array.isArray(s.transactions) ? s.transactions : EMPTY_TRANSACTIONS,
  );
  const txs = useMemo(() => {
    const cardExpenses = allTx.filter((t) => t.cardType !== "none" && t.type === "expense");
    const filtered = filterTransactionsByConta(cardExpenses, contaFilter);
    return excludeInternalTransfers(filtered);
  }, [allTx, contaFilter]);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<CreditCard | null>(null);
  const [form, setForm] = useState({
    name: "",
    lastFour: "",
    limit: "",
    brand: "Visa",
    dueDay: "10",
  });

  const openNew = () => {
    setEditing(null);
    setForm({ name: "", lastFour: "", limit: "", brand: "Visa", dueDay: "10" });
    setEditorOpen(true);
  };

  const openEdit = (c: CreditCard) => {
    setEditing(c);
    setForm({
      name: c.name,
      lastFour: c.lastFour,
      limit: String(c.limit),
      brand: c.brand,
      dueDay: String(c.dueDay),
    });
    setEditorOpen(true);
  };

  const saveCard = () => {
    if (!form.name.trim() || !form.lastFour.trim() || !form.limit.trim()) {
      toast.error("Nome, últimos 4 dígitos e limite são obrigatórios");
      return;
    }
    const lastFour = form.lastFour.replace(/\D/g, "").slice(-4).padStart(4, "0");
    const limit = parseFloat(form.limit.replace(",", "."));
    const dueDay = Math.min(28, Math.max(1, parseInt(form.dueDay, 10) || 10));
    if (editing) {
      updateCreditCard(editing.id, {
        name: form.name.trim(),
        lastFour,
        limit,
        brand: form.brand.trim(),
        dueDay,
      });
      toast.success("Cartão atualizado");
    } else {
      addCreditCard({
        name: form.name.trim(),
        lastFour,
        limit,
        brand: form.brand.trim(),
        dueDay,
        color: PRESET_GRADIENTS[creditCards.length % PRESET_GRADIENTS.length],
      });
      toast.success("Cartão cadastrado");
    }
    setEditorOpen(false);
  };

  const chartKeys = creditCards.slice(0, 6).map((c, i) => ({
    key: c.id,
    label: c.name,
    color: CHART_COLORS[i % CHART_COLORS.length],
  }));

  const lineData = monthlyByCards(txs, creditCards, 8);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cartões de crédito"
        description="Gerencie limites, apelidos e vencimentos. Os cartões aparecem ao lançar transações."
        action={
          <div className="flex flex-wrap items-center gap-2 justify-end">
            <ContaFilterSelect />
            <Button size="sm" className="gap-2" onClick={openNew}>
              <Plus className="size-4" />
              Novo cartão
            </Button>
          </div>
        }
      />

      <Dialog open={editorOpen} onOpenChange={setEditorOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar cartão" : "Novo cartão"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 py-2">
            <div>
              <Label>Nome do cartão</Label>
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Ex.: Nubank Roxinho"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Últimos 4 dígitos</Label>
                <Input
                  maxLength={4}
                  value={form.lastFour}
                  onChange={(e) =>
                    setForm({ ...form, lastFour: e.target.value.replace(/\D/g, "").slice(0, 4) })
                  }
                />
              </div>
              <div>
                <Label>Limite (R$)</Label>
                <Input
                  value={form.limit}
                  onChange={(e) => setForm({ ...form, limit: e.target.value })}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Bandeira</Label>
                <Input
                  value={form.brand}
                  onChange={(e) => setForm({ ...form, brand: e.target.value })}
                />
              </div>
              <div>
                <Label>Dia de vencimento</Label>
                <Input
                  value={form.dueDay}
                  onChange={(e) => setForm({ ...form, dueDay: e.target.value })}
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditorOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={saveCard}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {creditCards.length === 0 ? (
        <Panel
          title="Nenhum cartão"
          description="Cadastre um cartão para acompanhar faturas e lançamentos no crédito."
        >
          <p className="text-sm text-muted-foreground py-4">
            Use o botão &quot;Novo cartão&quot; acima.
          </p>
        </Panel>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {creditCards.map((card) => {
            const cardTxs = txs.filter((t) => t.cardType === card.id);
            const thisMonth = cardTxs.filter((t) => isThisMonth(t.date));
            const invoice = thisMonth.reduce((s, t) => s + t.amount, 0);
            const used = cardTxs.reduce((s, t) => s + t.amount, 0);
            const usagePct = card.limit > 0 ? Math.min(100, (used / card.limit) * 100) : 0;
            return (
              <div key={card.id} className="space-y-4">
                <div
                  className="rounded-2xl p-6 text-white relative overflow-hidden h-52"
                  style={{ background: card.color, boxShadow: "var(--shadow-elevated)" }}
                >
                  <div className="absolute top-3 right-3 flex gap-1 z-10">
                    <button
                      type="button"
                      className="size-9 rounded-lg bg-black/25 hover:bg-black/40 grid place-items-center transition"
                      onClick={() => openEdit(card)}
                      aria-label="Editar cartão"
                    >
                      <Pencil className="size-4" />
                    </button>
                    <button
                      type="button"
                      className="size-9 rounded-lg bg-black/25 hover:bg-black/40 grid place-items-center transition text-white"
                      onClick={() => {
                        if (
                          confirm(`Excluir o cartão "${card.name}"? Lançamentos ficam sem cartão.`)
                        ) {
                          deleteCreditCard(card.id);
                          toast.success("Cartão removido");
                        }
                      }}
                      aria-label="Excluir cartão"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                  <div className="absolute -right-10 -top-10 size-44 rounded-full bg-white/10 blur-2xl" />
                  <div className="flex justify-between pr-20">
                    <div>
                      <div className="text-xs opacity-70 uppercase tracking-widest">
                        {card.brand}
                      </div>
                      <div className="text-lg font-semibold mt-1">{card.name}</div>
                    </div>
                    <CardIcon className="size-7 opacity-80" />
                  </div>
                  <div className="mt-10 font-mono tracking-[0.25em] text-lg">
                    •••• •••• •••• {card.lastFour}
                  </div>
                  <div className="mt-4 flex justify-between text-xs">
                    <div>
                      <div className="opacity-60">Fatura do mês</div>
                      <div className="font-semibold text-base mt-0.5">{fmtCurrency(invoice)}</div>
                    </div>
                    <div>
                      <div className="opacity-60">Limite</div>
                      <div className="font-semibold text-base mt-0.5">
                        {fmtCurrency(card.limit)}
                      </div>
                    </div>
                  </div>
                </div>

                <Panel title="Uso do limite" description={`${usagePct.toFixed(0)}% do limite`}>
                  <div className="h-2 rounded-full bg-white/5 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${usagePct}%`,
                        background:
                          usagePct > 80 ? "var(--color-destructive)" : "var(--gradient-primary)",
                      }}
                    />
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <div className="text-muted-foreground">Próximo vencimento</div>
                      <div className="font-semibold mt-0.5">{nextDue(card.dueDay)}</div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">Média mensal</div>
                      <div className="font-semibold mt-0.5">{fmtCurrency(monthlyAvg(cardTxs))}</div>
                    </div>
                  </div>
                </Panel>
              </div>
            );
          })}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Fatura total (mês)"
          value={fmtCurrency(
            txs.filter((t) => isThisMonth(t.date)).reduce((s, t) => s + t.amount, 0),
          )}
          icon={CardIcon}
          accent="primary"
        />
        <KpiCard
          label="Limite usado (acumulado)"
          value={fmtCurrency(txs.reduce((s, t) => s + t.amount, 0))}
          icon={Layers}
        />
        <KpiCard label="Média mensal" value={fmtCurrency(monthlyAvg(txs))} icon={TrendingUp} />
        <KpiCard
          label="Maior categoria"
          value={
            groupByCategory(txs, "expense", { excludeInternalTransfers: true })[0]?.name ?? "—"
          }
          icon={Calendar}
          accent="primary"
        />
      </div>

      {chartKeys.length > 0 && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          <Panel
            title="Evolução por cartão"
            description="Despesas no crédito por mês"
            className="xl:col-span-2"
          >
            <LineSeriesChart data={lineData} keys={chartKeys} height={280} />
          </Panel>
          <Panel title="Despesas por categoria" description="Todos os cartões">
            <DonutChart
              data={groupByCategory(txs, "expense", { excludeInternalTransfers: true }).slice(0, 7)}
              height={280}
            />
          </Panel>
        </div>
      )}

      {chartKeys.length > 1 && (
        <Panel title="Comparativo mensal" description="Por cartão">
          <BarSeriesChart data={lineData} keys={chartKeys} height={260} />
        </Panel>
      )}

      <Panel title="Lançamentos recentes no cartão">
        <TransactionList items={txs.slice(0, 20)} dense />
      </Panel>
    </div>
  );
}

function isThisMonth(iso: string) {
  const d = new Date(iso);
  const n = new Date();
  return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth();
}

function monthlyAvg(txList: { date: string; amount: number }[]) {
  const months = new Set(
    txList.map((t) => `${new Date(t.date).getFullYear()}-${new Date(t.date).getMonth()}`),
  );
  if (!months.size) return 0;
  return txList.reduce((s, t) => s + t.amount, 0) / months.size;
}

function nextDue(day: number) {
  const d = new Date();
  d.setDate(day);
  if (d < new Date()) d.setMonth(d.getMonth() + 1);
  return d.toLocaleDateString("pt-BR", { month: "short", day: "numeric" });
}

function monthlyByCards(txs: Transaction[], cards: CreditCard[], months: number) {
  const now = new Date();
  const rows: Record<string, string | number>[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const label = d.toLocaleDateString("pt-BR", { month: "short" });
    const row: Record<string, string | number> = { label };
    cards.forEach((c) => {
      row[c.id] = 0;
    });
    txs.forEach((t) => {
      const td = new Date(t.date);
      if (td.getFullYear() === d.getFullYear() && td.getMonth() === d.getMonth()) {
        if (typeof row[t.cardType] === "number") (row[t.cardType] as number) += t.amount;
      }
    });
    rows.push(row);
  }
  return rows;
}
