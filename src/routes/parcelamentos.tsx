import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { CheckCircle2, ChevronDown, ChevronUp, Plus, X } from "lucide-react";
import { PageHeader, Panel } from "@/components/Panel";
import { ContaFilterSelect } from "@/components/ContaFilterSelect";
import { useFinance } from "@/lib/store";
import type { PurchaseInstallmentRecord } from "@/lib/types";
import { fmtCurrency, fmtDate } from "@/lib/format";
import { contaLabel } from "@/lib/accounting";
import { useSessionContaFilter } from "@/lib/sessionContaFilter";
import { Badge } from "@/components/ui/badge";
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
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export const Route = createFileRoute("/parcelamentos")({
  head: () => ({ meta: [{ title: "Parcelamentos — Finance Hub" }] }),
  component: ParcelamentosPage,
});

type Filter = "em_andamento" | "quitados" | "todos";

function ParcelamentosPage() {
  const contaFilter = useSessionContaFilter();
  const bankAccounts = useFinance((s) => s.bankAccounts);
  const plans = useFinance((s) => s.purchaseInstallments);
  const transactions = useFinance((s) => s.transactions);
  const updatePurchaseInstallment = useFinance((s) => s.updatePurchaseInstallment);
  const payNext = useFinance((s) => s.payNextPurchaseInstallmentParcel);

  const [filter, setFilter] = useState<Filter>("em_andamento");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [chipDraft, setChipDraft] = useState<Record<string, string>>({});
  const [payTarget, setPayTarget] = useState<PurchaseInstallmentRecord | null>(null);

  const filtered = useMemo(() => {
    if (filter === "todos")
      return [...plans].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
    return plans
      .filter((p) =>
        filter === "em_andamento" ? p.status === "em_andamento" : p.status === "quitado",
      )
      .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  }, [plans, filter]);

  const toggleExpand = (id: string) => setExpanded((e) => ({ ...e, [id]: !e[id] }));

  const addChip = (p: PurchaseInstallmentRecord) => {
    const raw = (chipDraft[p.id] ?? "").trim();
    if (!raw) return;
    const next = [...new Set([...p.identificadores, raw])];
    updatePurchaseInstallment(p.id, { identificadores: next });
    setChipDraft((d) => ({ ...d, [p.id]: "" }));
  };

  const removeChip = (p: PurchaseInstallmentRecord, chip: string) => {
    updatePurchaseInstallment(p.id, {
      identificadores: p.identificadores.filter((x) => x !== chip),
    });
  };

  const progress = (p: PurchaseInstallmentRecord) => {
    const paid = p.parcelasPagas.length;
    return Math.min(100, Math.round((paid / p.totalParcelas) * 100));
  };

  const confirmPay = () => {
    if (!payTarget) return;
    if (payTarget.status === "quitado") {
      toast.error("Parcelamento já quitado");
      setPayTarget(null);
      return;
    }
    payNext(payTarget.id);
    toast.success("Parcela registrada como paga");
    setPayTarget(null);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Parcelamentos"
        description="Acompanhe compras parceladas reconhecidas pelo extrato ou criadas na importação."
        action={
          <div className="flex flex-wrap items-center gap-2 justify-end">
            <ContaFilterSelect />
            <Link to="/extratos" className="text-sm text-primary hover:underline">
              Ir para extratos
            </Link>
          </div>
        }
      />

      <div className="flex flex-wrap gap-2">
        {(
          [
            ["em_andamento", "Em andamento"],
            ["quitados", "Quitados"],
            ["todos", "Todos"],
          ] as const
        ).map(([k, label]) => (
          <Button
            key={k}
            type="button"
            size="sm"
            variant={filter === k ? "default" : "outline"}
            onClick={() => setFilter(k)}
          >
            {label}
          </Button>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {filtered.map((p) => {
          const exp = expanded[p.id] === true;
          const paidCount = p.parcelasPagas.length;
          return (
            <Panel
              key={p.id}
              title={p.descricao}
              description={
                <span className="tabular-nums">
                  {paidCount}/{p.totalParcelas} pagas · {fmtCurrency(p.valorParcela)}/parcela ·
                  próximo {fmtDate(p.proximoVencimento)}
                </span>
              }
              className="overflow-hidden"
            >
              <div className="flex items-start justify-between gap-2 -mt-1">
                <Badge variant={p.status === "quitado" ? "secondary" : "default"}>
                  {p.status === "quitado" ? "Quitado" : "Em andamento"}
                </Badge>
              </div>

              <div className="mt-3 h-2 rounded-full bg-muted overflow-hidden">
                <div
                  className={cn(
                    "h-full rounded-full transition-all",
                    p.status === "quitado" ? "bg-muted-foreground/40" : "bg-primary",
                  )}
                  style={{ width: `${progress(p)}%` }}
                />
              </div>

              <div className="mt-4 space-y-2">
                <Label className="text-xs">Palavras-chave identificadoras</Label>
                <div className="flex flex-wrap gap-1.5">
                  {p.identificadores.map((chip) => (
                    <span
                      key={chip}
                      className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-0.5 text-xs"
                    >
                      {chip}
                      <button
                        type="button"
                        className="text-muted-foreground hover:text-destructive"
                        aria-label={`Remover ${chip}`}
                        onClick={() => removeChip(p, chip)}
                      >
                        <X className="size-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <Input
                    placeholder="Adicionar identificador"
                    className="h-8 text-xs"
                    value={chipDraft[p.id] ?? ""}
                    onChange={(e) => setChipDraft((d) => ({ ...d, [p.id]: e.target.value }))}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addChip(p);
                      }
                    }}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="h-8 px-2"
                    onClick={() => addChip(p)}
                  >
                    <Plus className="size-4" />
                  </Button>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={p.status === "quitado" || p.parcelaAtual > p.totalParcelas}
                  onClick={() => setPayTarget(p)}
                >
                  Marcar próxima parcela como paga
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="gap-1"
                  onClick={() => toggleExpand(p.id)}
                >
                  {exp ? (
                    <>
                      <ChevronUp className="size-4" /> Ocultar detalhes
                    </>
                  ) : (
                    <>
                      <ChevronDown className="size-4" /> Detalhes
                    </>
                  )}
                </Button>
              </div>

              {exp && (
                <div className="mt-4 pt-4 border-t border-border space-y-3 text-xs">
                  <div>
                    <div className="font-medium text-foreground mb-1">Parcelas pagas (número)</div>
                    <p className="text-muted-foreground">
                      {p.parcelasPagas.length
                        ? p.parcelasPagas.sort((a, b) => a - b).join(", ")
                        : "—"}
                    </p>
                  </div>
                  <div>
                    <div className="font-medium text-foreground mb-1">Transações vinculadas</div>
                    <ul className="space-y-1 text-muted-foreground">
                      {(() => {
                        if (p.transacoesVinculadas.length === 0) return <li>—</li>;
                        const rows = p.transacoesVinculadas
                          .map((tid) => {
                            const tx = transactions.find((t) => t.id === tid);
                            return { tid, tx };
                          })
                          .filter(
                            ({ tx }) => tx && (contaFilter === "all" || tx.contaId === contaFilter),
                          );
                        if (!rows.length)
                          return (
                            <li className="text-muted-foreground italic">
                              Nenhuma vinculada neste filtro de conta.
                            </li>
                          );
                        return rows.map(({ tid, tx }) => (
                          <li key={tid} className="flex justify-between gap-2">
                            <span className="truncate">
                              {tx?.title ?? tid}
                              {tx && (
                                <span className="text-[10px] text-muted-foreground ml-1">
                                  ({contaLabel(bankAccounts, tx.contaId)})
                                </span>
                              )}
                            </span>
                            <span className="shrink-0 tabular-nums">
                              {tx ? fmtCurrency(tx.amount) : "—"}
                            </span>
                          </li>
                        ));
                      })()}
                    </ul>
                  </div>
                </div>
              )}
            </Panel>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <p className="text-sm text-muted-foreground text-center py-8">
          Nenhum parcelamento neste filtro. Importe um extrato com saída parcelada ou crie na
          revisão.
        </p>
      )}

      <Dialog open={!!payTarget} onOpenChange={(o) => !o && setPayTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Confirmar pagamento</DialogTitle>
          </DialogHeader>
          {payTarget && payTarget.status !== "quitado" && (
            <p className="text-sm text-muted-foreground">
              Marcar parcela <strong className="text-foreground">{payTarget.parcelaAtual}</strong>{" "}
              de <strong className="text-foreground">{payTarget.totalParcelas}</strong> como paga?
              Valor:{" "}
              <strong className="text-foreground tabular-nums">
                {fmtCurrency(payTarget.valorParcela)}
              </strong>
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPayTarget(null)}>
              Cancelar
            </Button>
            <Button onClick={confirmPay}>
              <CheckCircle2 className="size-4 mr-1.5" />
              Confirmar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <p className="text-xs text-muted-foreground">
        O reconhecimento automático na importação compara o valor da linha com a faixa de cada
        parcelamento (±1%) e procura identificadores no texto da descrição.
      </p>
    </div>
  );
}
