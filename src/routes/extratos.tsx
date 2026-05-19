import { createFileRoute, Link } from "@tanstack/react-router";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  Link2,
  Loader2,
  Upload,
  XCircle,
} from "lucide-react";
import { PageHeader, Panel } from "@/components/Panel";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { useFinance } from "@/lib/store";
import type { Area, TxType } from "@/lib/types";
import { accountsAcceptingExtrato } from "@/lib/bankAccounts";
import {
  guessBankFromFilename,
  parseBankStatementFile,
  suggestCategoryFromDescription,
  type ParsedStatement,
} from "@/lib/bankStatementParser";
import { categoriesFor } from "@/lib/seed";
import { fmtCurrency, fmtDate, uid } from "@/lib/format";
import {
  addMonthsIso,
  findLinkedInstallmentInfo,
  findPendingInstallmentMatch,
  importRowFingerprint,
  suggestInstallmentIdentifiers,
} from "@/lib/extratoImportUtils";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/extratos")({
  head: () => ({ meta: [{ title: "Importar extrato — Finance Hub" }] }),
  component: ExtratosPage,
});

const ACCEPT = ".csv,.ofx,.ofc,text/csv,application/x-ofx,application/ofx,application/qif";

type UploadStatus = "queue" | "processing" | "done" | "error";

type PreviewRow = {
  key: string;
  uploadId: string;
  date: string;
  description: string;
  amount: number;
  type: TxType;
  category: string;
  selected: boolean;
  originalAmountRaw?: string;
  linkedInstallmentInfo?: { planId: string; planDesc: string; parcela: number };
  pendingInstallmentMatch?: { planId: string; planDesc: string; parcela: number };
  installmentLinkConfirmed?: boolean;
  installmentMatchIgnored?: boolean;
  pagamentoCliente: boolean;
  nomeCliente: string;
  contractDuracaoMeses: string;
  contractDataInicio: string;
  compraParcelada: boolean;
  parcDescricao: string;
  parcValorTotal: string;
  parcTotalParcelas: string;
  parcValorParcela: string;
  parcNumeroParcela: string;
  parcPrimeiraData: string;
  parcIdentificadores: string[];
  parcChipDraft: string;
};

type UploadItem = {
  id: string;
  file: File;
  name: string;
  bankLabel: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  status: UploadStatus;
  progress: number;
  errorMessage?: string;
};

function periodLabel(start: string | null, end: string | null) {
  if (!start || !end) return "—";
  return `${fmtDate(start)} — ${fmtDate(end)}`;
}

function roundMoney(n: number): number {
  return Math.round(n * 100) / 100;
}

function defaultPreviewRow(
  uploadId: string,
  r: {
    date: string;
    description: string;
    amount: number;
    kind: TxType;
    originalAmountRaw?: string;
  },
  importArea: Area,
): PreviewRow {
  const d = new Date(r.date).toISOString().slice(0, 10);
  const suggested = suggestInstallmentIdentifiers(r.description);
  const vp =
    r.kind === "expense" && r.amount > 0 ? String(roundMoney(r.amount)).replace(".", ",") : "";
  const totalDefault =
    r.kind === "expense" && r.amount > 0 ? String(roundMoney(r.amount * 12)).replace(".", ",") : "";
  return {
    key: uid(),
    uploadId,
    date: r.date,
    description: r.description,
    amount: r.amount,
    type: r.kind,
    category: suggestCategoryFromDescription(r.description, importArea, r.kind),
    selected: true,
    originalAmountRaw: r.originalAmountRaw,
    pagamentoCliente: false,
    nomeCliente: "",
    contractDuracaoMeses: "12",
    contractDataInicio: d,
    compraParcelada: false,
    parcDescricao: r.description.slice(0, 80),
    parcValorTotal: totalDefault,
    parcTotalParcelas: "12",
    parcValorParcela: vp,
    parcNumeroParcela: "1",
    parcPrimeiraData: d,
    parcIdentificadores: suggested,
    parcChipDraft: "",
  };
}

async function readAndParse(file: File, onProgress: (n: number) => void): Promise<ParsedStatement> {
  onProgress(15);
  const text = await file.text();
  onProgress(45);
  await new Promise((r) => requestAnimationFrame(r));
  onProgress(70);
  const parsed = parseBankStatementFile(text, file.name);
  onProgress(100);
  return parsed;
}

function ExtratosPage() {
  const addTransactions = useFinance((s) => s.addTransactions);
  const bankAccounts = useFinance((s) => s.bankAccounts);
  const contasExtrato = useMemo(() => accountsAcceptingExtrato(bankAccounts), [bankAccounts]);
  const addClient = useFinance((s) => s.addClient);
  const clients = useFinance((s) => s.clients);
  const addBusinessContract = useFinance((s) => s.addBusinessContract);
  const addPurchaseInstallment = useFinance((s) => s.addPurchaseInstallment);
  const linkPurchaseInstallmentPayment = useFinance((s) => s.linkPurchaseInstallmentPayment);
  const purchaseInstallments = useFinance((s) => s.purchaseInstallments);

  const [extratoContaId, setExtratoContaId] = useState("pj-corrente");

  useEffect(() => {
    try {
      const v = sessionStorage.getItem("financeHub.preselectExtratoConta");
      if (v && contasExtrato.some((a) => a.id === v)) {
        setExtratoContaId(v);
        sessionStorage.removeItem("financeHub.preselectExtratoConta");
      }
    } catch {
      /* ignore */
    }
  }, [contasExtrato]);

  const companyLabel = useFinance((s) => s.appSettings?.companyTabName || "Empresa");
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [rows, setRows] = useState<PreviewRow[]>([]);
  const [importArea, setImportArea] = useState<Area>("personal");
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const acc = bankAccounts.find((a) => a.id === extratoContaId);
    if (acc?.perfil === "pf") setImportArea("personal");
    if (acc?.perfil === "pj") setImportArea("business");
  }, [extratoContaId, bankAccounts]);

  useEffect(() => {
    setRows((prev) =>
      prev.map((r) => {
        const pool = categoriesFor(importArea, r.type);
        return {
          ...r,
          category: pool.includes(r.category)
            ? r.category
            : suggestCategoryFromDescription(r.description, importArea, r.type),
        };
      }),
    );
  }, [importArea]);

  const mergeParsedIntoRows = useCallback(
    (uploadId: string, parsed: ParsedStatement) => {
      const { transactions: txs, purchaseInstallments: plans } = useFinance.getState();
      const next: PreviewRow[] = parsed.rows.map((r) => {
        const base = defaultPreviewRow(uploadId, r, importArea);
        const linked = findLinkedInstallmentInfo(r.date, r.amount, r.description, txs, plans);
        const pending =
          r.kind === "expense"
            ? findPendingInstallmentMatch(r.date, r.amount, r.description, plans)
            : null;
        return {
          ...base,
          linkedInstallmentInfo: linked ?? undefined,
          pendingInstallmentMatch: pending ?? undefined,
        };
      });
      setRows((prev) => [...next, ...prev]);
    },
    [importArea],
  );

  const processQueue = useCallback(
    async (items: UploadItem[]) => {
      for (const item of items) {
        setUploads((prev) =>
          prev.map((u) =>
            u.id === item.id ? { ...u, status: "processing" as const, progress: 0 } : u,
          ),
        );
        try {
          const parsed = await readAndParse(item.file, (p) => {
            setUploads((prev) => prev.map((u) => (u.id === item.id ? { ...u, progress: p } : u)));
          });
          setUploads((prev) =>
            prev.map((u) =>
              u.id === item.id
                ? {
                    ...u,
                    status: "done" as const,
                    progress: 100,
                    bankLabel: parsed.bankLabel ?? u.bankLabel,
                    periodStart: parsed.periodStart,
                    periodEnd: parsed.periodEnd,
                  }
                : u,
            ),
          );
          mergeParsedIntoRows(item.id, parsed);
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          setUploads((prev) =>
            prev.map((u) =>
              u.id === item.id
                ? { ...u, status: "error" as const, errorMessage: msg, progress: 0 }
                : u,
            ),
          );
          toast.error(`Falha ao ler ${item.name}`, { description: msg });
        }
      }
    },
    [mergeParsedIntoRows],
  );

  const enqueueFiles = useCallback(
    (fileList: FileList | File[]) => {
      const arr = Array.from(fileList);
      const allowed = arr.filter((f) => {
        const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
        return ext === "csv" || ext === "ofx" || ext === "ofc" || ext === "txt";
      });
      const rejected = arr.length - allowed.length;
      if (rejected > 0) {
        toast.message("Arquivos ignorados", {
          description: "Somente CSV ou OFX/OFC são aceitos.",
        });
      }
      if (!allowed.length) return;

      const newItems: UploadItem[] = allowed.map((file) => ({
        id: uid(),
        file,
        name: file.name,
        bankLabel: guessBankFromFilename(file.name),
        periodStart: null,
        periodEnd: null,
        status: "queue",
        progress: 0,
      }));

      setUploads((prev) => [...newItems, ...prev]);
      void processQueue(newItems);
    },
    [processQueue],
  );

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    enqueueFiles(e.dataTransfer.files);
  };

  const patchRow = (key: string, patch: Partial<PreviewRow>) => {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  };

  const toggleRow = (key: string) => {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, selected: !r.selected } : r)));
  };

  const setRowCategory = (key: string, category: string) => {
    patchRow(key, { category });
  };

  const selectAll = (v: boolean) => setRows((prev) => prev.map((r) => ({ ...r, selected: v })));

  const selectedRows = useMemo(() => rows.filter((r) => r.selected), [rows]);

  const confirmImport = () => {
    if (!selectedRows.length) {
      toast.error("Selecione ao menos uma transação");
      return;
    }

    for (const r of selectedRows) {
      if (r.linkedInstallmentInfo) continue;
      if (importArea === "business" && r.pagamentoCliente && r.type === "income") {
        const name = r.nomeCliente.trim();
        const months = parseInt(r.contractDuracaoMeses, 10);
        if (!name || !Number.isFinite(months) || months < 1) {
          toast.error(
            "Pagamento de cliente: informe nome e duração em meses em todas as linhas marcadas.",
          );
          return;
        }
      }
      if (r.compraParcelada && r.type === "expense") {
        const total = parseFloat(r.parcValorTotal.replace(",", "."));
        const vp = parseFloat(r.parcValorParcela.replace(",", "."));
        const tp = parseInt(r.parcTotalParcelas, 10);
        const pn = parseInt(r.parcNumeroParcela, 10);
        if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(vp) || vp <= 0) {
          toast.error("Compra parcelada: preencha valor total e valor da parcela.");
          return;
        }
        if (!Number.isFinite(tp) || tp < 2 || !Number.isFinite(pn) || pn < 1 || pn > tp) {
          toast.error("Compra parcelada: número de parcelas inválido.");
          return;
        }
        if (!r.parcPrimeiraData) {
          toast.error("Compra parcelada: informe a data da primeira parcela.");
          return;
        }
      }
    }

    let imported = 0;
    let skipped = 0;

    for (const r of selectedRows) {
      if (r.linkedInstallmentInfo) {
        skipped++;
        continue;
      }

      const fp = importRowFingerprint(r.date, r.amount, r.description);
      const txsNow = useFinance.getState().transactions;
      if (txsNow.some((t) => t.importFingerprint === fp)) {
        skipped++;
        continue;
      }

      if (r.pendingInstallmentMatch && r.installmentLinkConfirmed && !r.installmentMatchIgnored) {
        const batch = [
          {
            title: r.description.slice(0, 120) || "Importado do extrato",
            description: `Importação extrato · ${r.description}`,
            amount: r.amount,
            type: r.type,
            category: r.category || categoriesFor(importArea, r.type)[0],
            area: importArea,
            paymentMethod: "Extrato bancário",
            cardType: "none" as const,
            status: "paid" as const,
            recurring: false,
            date: r.date,
            importFingerprint: fp,
            contaId: extratoContaId,
          },
        ];
        const created = addTransactions(batch);
        const tx = created[0];
        if (tx) {
          linkPurchaseInstallmentPayment(
            r.pendingInstallmentMatch.planId,
            tx.id,
            r.pendingInstallmentMatch.parcela,
          );
          imported++;
        }
        continue;
      }

      const batch = [
        {
          title: r.description.slice(0, 120) || "Importado do extrato",
          description: `Importação extrato · ${r.description}`,
          amount: r.amount,
          type: r.type,
          category: r.category || categoriesFor(importArea, r.type)[0],
          area: importArea,
          paymentMethod: "Extrato bancário",
          cardType: "none" as const,
          status: "paid" as const,
          recurring: false,
          date: r.date,
          client:
            importArea === "business" && r.pagamentoCliente && r.type === "income"
              ? r.nomeCliente.trim() || undefined
              : undefined,
          importFingerprint: fp,
          contaId: extratoContaId,
        },
      ];

      const created = addTransactions(batch);
      const tx = created[0];
      if (!tx) continue;
      imported++;

      if (importArea === "business" && r.pagamentoCliente && r.type === "income") {
        const name = r.nomeCliente.trim();
        const months = parseInt(r.contractDuracaoMeses, 10);
        const dataInicio = new Date(r.contractDataInicio + "T12:00:00").toISOString();
        const dataFim = addMonthsIso(dataInicio, months);
        const valorMensal = roundMoney(r.amount / months);
        const contractsNow = useFinance.getState().businessContracts;
        if (!contractsNow.some((c) => c.transacaoOrigemId === tx.id)) {
          const st = useFinance.getState();
          let clientId = st.clients.find(
            (c) => c.name.trim().toLowerCase() === name.toLowerCase(),
          )?.id;
          if (!clientId) {
            addClient({
              name,
              monthlyValue: valorMensal,
              active: true,
              contractKind: "recurring",
              contractMonths: months,
              totalContractValue: roundMoney(valorMensal * months),
            });
            clientId = useFinance.getState().clients.find((c) => c.name === name)?.id;
          }
          addBusinessContract({
            clienteNome: name,
            valorMensal,
            duracaoMeses: months,
            dataInicio,
            dataFim,
            status: "ativo",
            transacaoOrigemId: tx.id,
            origem: "extrato",
            clientId,
          });
        }
      }

      if (r.compraParcelada && r.type === "expense") {
        const total = parseFloat(r.parcValorTotal.replace(",", "."));
        const vp = parseFloat(r.parcValorParcela.replace(",", "."));
        const tp = parseInt(r.parcTotalParcelas, 10);
        const pn = parseInt(r.parcNumeroParcela, 10);
        const dataInicio = new Date(r.parcPrimeiraData + "T12:00:00").toISOString();
        const parcelasPagas = [pn];
        const finished = pn >= tp;
        const parcelaAtual = finished ? tp + 1 : pn + 1;
        const proximoVencimento = finished ? dataInicio : addMonthsIso(dataInicio, pn);
        const ids = r.parcIdentificadores.map((x) => x.trim()).filter(Boolean);
        addPurchaseInstallment({
          descricao: r.parcDescricao.trim() || r.description.slice(0, 120),
          valorTotal: roundMoney(total),
          valorParcela: roundMoney(vp),
          totalParcelas: tp,
          parcelaAtual,
          parcelasPagas,
          dataInicio,
          proximoVencimento,
          status: finished ? "quitado" : "em_andamento",
          transacoesVinculadas: [tx.id],
          identificadores: ids.length ? ids : suggestInstallmentIdentifiers(r.description),
          valorParcelaMin: roundMoney(vp * 0.99),
          valorParcelaMax: roundMoney(vp * 1.01),
          origem: "extrato",
        });
      }
    }

    setRows((prev) => prev.filter((r) => !r.selected));
    toast.success(
      `${imported} lançamento(ns) importado(s)${skipped ? ` · ${skipped} ignorado(s) (já vinculados ou duplicados)` : ""}`,
    );
  };

  const removeUpload = (id: string) => {
    setUploads((prev) => prev.filter((u) => u.id !== id));
    setRows((prev) => prev.filter((r) => r.uploadId !== id));
  };

  const busy = uploads.some((u) => u.status === "processing" || u.status === "queue");

  const colSpan = 6;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Importar extrato bancário"
        description="Envie CSV ou OFX exportados pelo app do seu banco. Revise a prévia antes de confirmar."
      />

      <div className="rounded-lg border border-primary/25 bg-primary/5 px-4 py-3 text-sm text-muted-foreground">
        <strong className="text-foreground">Dica:</strong> no aplicativo ou internet banking, use a
        opção de exportar extrato ou fatura em <strong className="text-foreground">CSV</strong> ou{" "}
        <strong className="text-foreground">OFX</strong> (às vezes chamado de Quicken ou Money).
        Evite PDF nesta tela — o sistema só lê CSV e OFX/OFC.
      </div>

      <Panel
        title="Upload de arquivos"
        description="Arraste arquivos ou clique para selecionar (múltiplos permitidos)"
      >
        <div className="mb-4 space-y-2 max-w-md">
          <Label>De qual conta é este extrato?</Label>
          <Select value={extratoContaId} onValueChange={setExtratoContaId}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {contasExtrato.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            Só contas correntes (PJ/PF). Cartões não suportam upload de fatura nesta versão.
          </p>
        </div>
        <div
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragEnter={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOver(false);
          }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={onDrop}
          onClick={() => inputRef.current?.click()}
          className={`cursor-pointer rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
            dragOver
              ? "border-primary bg-primary/10"
              : "border-border bg-white/[0.02] hover:border-primary/40"
          }`}
        >
          <Upload className="size-10 mx-auto text-muted-foreground mb-3" />
          <p className="text-sm font-medium text-foreground">Solte os extratos aqui</p>
          <p className="text-xs text-muted-foreground mt-1">
            CSV, OFX ou OFC · vários bancos de uma vez
          </p>
          <Button type="button" variant="secondary" className="mt-4 pointer-events-none" size="sm">
            Selecionar arquivos
          </Button>
          <input
            ref={inputRef}
            type="file"
            className="hidden"
            accept={ACCEPT}
            multiple
            onChange={(e) => {
              if (e.target.files?.length) enqueueFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </div>

        {uploads.length > 0 && (
          <ul className="mt-6 space-y-2">
            {uploads.map((u) => (
              <li
                key={u.id}
                className="flex flex-wrap items-center gap-3 rounded-lg border border-border px-3 py-2.5 text-sm"
              >
                <FileSpreadsheet className="size-4 shrink-0 text-muted-foreground" />
                <div className="flex-1 min-w-0">
                  <div className="font-medium truncate">{u.name}</div>
                  <div className="text-xs text-muted-foreground flex flex-wrap gap-x-2">
                    <span>Banco: {u.bankLabel ?? "não identificado"}</span>
                    <span>· Período: {periodLabel(u.periodStart, u.periodEnd)}</span>
                  </div>
                  {u.status === "processing" && (
                    <div className="mt-2 h-1.5 rounded-full bg-white/10 overflow-hidden max-w-xs">
                      <div
                        className="h-full rounded-full bg-primary transition-[width] duration-300"
                        style={{ width: `${u.progress}%` }}
                      />
                    </div>
                  )}
                  {u.errorMessage && (
                    <div className="text-xs text-destructive mt-1 flex items-start gap-1">
                      <AlertCircle className="size-3.5 shrink-0 mt-0.5" />
                      {u.errorMessage}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {u.status === "queue" && (
                    <span className="text-xs text-muted-foreground flex items-center gap-1">
                      <Loader2 className="size-3.5 animate-spin" /> na fila
                    </span>
                  )}
                  {u.status === "processing" && (
                    <span className="text-xs text-muted-foreground flex items-center gap-1">
                      <Loader2 className="size-3.5 animate-spin" /> processando
                    </span>
                  )}
                  {u.status === "done" && (
                    <span className="text-xs text-success flex items-center gap-1">
                      <CheckCircle2 className="size-3.5" /> pronto
                    </span>
                  )}
                  {u.status === "error" && (
                    <span className="text-xs text-destructive flex items-center gap-1">
                      <XCircle className="size-3.5" /> erro
                    </span>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8"
                    onClick={() => removeUpload(u.id)}
                  >
                    Remover
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel
        title="Prévia das transações"
        description="Edite tipo, categoria e opções por linha. Contratos e parcelamentos são criados ao confirmar."
      >
        <div className="flex flex-wrap items-end gap-4 mb-4">
          <div>
            <Label className="text-xs">Área destino</Label>
            <Select value={importArea} onValueChange={(v: Area) => setImportArea(v)}>
              <SelectTrigger className="w-[200px] mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="personal">Pessoal</SelectItem>
                <SelectItem value="business">{companyLabel}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => selectAll(true)}
            disabled={!rows.length}
          >
            Selecionar todas
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => selectAll(false)}
            disabled={!rows.length}
          >
            Limpar seleção
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={confirmImport}
            disabled={!selectedRows.length || busy}
          >
            Importar selecionadas ({selectedRows.length})
          </Button>
        </div>

        {busy && (
          <p className="text-xs text-muted-foreground mb-2 flex items-center gap-2">
            <Loader2 className="size-3.5 animate-spin" /> Processando arquivos…
          </p>
        )}

        {!rows.length ? (
          <p className="text-sm text-muted-foreground py-8 text-center">
            Nenhuma transação na prévia. Envie um extrato válido acima.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border max-h-[640px] overflow-y-auto scrollbar-thin">
            <table className="w-full text-sm min-w-[900px]">
              <thead className="sticky top-0 bg-background/95 backdrop-blur z-10 border-b border-border">
                <tr>
                  <th className="text-left p-2 w-10">
                    <span className="sr-only">Importar</span>
                  </th>
                  <th className="text-left p-2">Data</th>
                  <th className="text-left p-2 min-w-[200px]">Descrição</th>
                  <th className="text-left p-2 w-[120px]">Tipo</th>
                  <th className="text-right p-2 min-w-[140px]" scope="col">
                    <span className="block">Valor</span>
                    <span className="block text-[10px] font-normal text-muted-foreground normal-case">
                      no app · extrato
                    </span>
                  </th>
                  <th className="text-left p-2 min-w-[140px]">Categoria</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <Fragment key={r.key}>
                    <tr className="border-b border-border/60 hover:bg-white/[0.02]">
                      <td className="p-2 align-top">
                        <input
                          type="checkbox"
                          checked={r.selected}
                          onChange={() => toggleRow(r.key)}
                          className="size-4 rounded border-border accent-primary"
                          disabled={!!r.linkedInstallmentInfo}
                        />
                      </td>
                      <td className="p-2 align-top whitespace-nowrap tabular-nums text-muted-foreground">
                        {fmtDate(r.date)}
                      </td>
                      <td className="p-2 align-top max-w-[280px]">
                        <span className="line-clamp-2" title={r.description}>
                          {r.description}
                        </span>
                        {r.linkedInstallmentInfo && (
                          <Badge variant="secondary" className="mt-1 text-[10px] font-normal">
                            Já vinculada — {r.linkedInstallmentInfo.planDesc.slice(0, 40)}
                            {r.linkedInstallmentInfo.planDesc.length > 40 ? "…" : ""} · parcela{" "}
                            {r.linkedInstallmentInfo.parcela}
                          </Badge>
                        )}
                        {r.pendingInstallmentMatch && !r.installmentMatchIgnored && (
                          <div className="mt-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-1.5 text-[11px] space-y-1.5">
                            <div className="flex items-start gap-1 text-amber-200">
                              <Link2 className="size-3.5 shrink-0 mt-0.5" />
                              <span>
                                Possível parcela {r.pendingInstallmentMatch.parcela} de{" "}
                                {purchaseInstallments.find(
                                  (p) => p.id === r.pendingInstallmentMatch?.planId,
                                )?.totalParcelas ?? "?"}{" "}
                                — {r.pendingInstallmentMatch.planDesc.slice(0, 48)}
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-1">
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                className="h-7 text-[10px]"
                                onClick={() =>
                                  patchRow(r.key, {
                                    installmentLinkConfirmed: true,
                                    installmentMatchIgnored: false,
                                  })
                                }
                              >
                                Confirmar vínculo
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-7 text-[10px]"
                                onClick={() =>
                                  patchRow(r.key, {
                                    installmentMatchIgnored: true,
                                    installmentLinkConfirmed: false,
                                  })
                                }
                              >
                                Ignorar
                              </Button>
                            </div>
                          </div>
                        )}
                        {importArea === "business" && r.type === "income" && (
                          <div className="mt-2 flex items-center justify-between gap-2 rounded border border-border/80 px-2 py-1.5">
                            <Label className="text-[10px] text-muted-foreground">
                              Pagamento de cliente?
                            </Label>
                            <Switch
                              checked={r.pagamentoCliente}
                              onCheckedChange={(v) =>
                                patchRow(r.key, {
                                  pagamentoCliente: v,
                                  nomeCliente: v ? r.nomeCliente : "",
                                })
                              }
                            />
                          </div>
                        )}
                        {r.type === "expense" && (
                          <div className="mt-2 flex items-center justify-between gap-2 rounded border border-border/80 px-2 py-1.5">
                            <Label className="text-[10px] text-muted-foreground">
                              Compra parcelada?
                            </Label>
                            <Switch
                              checked={r.compraParcelada}
                              onCheckedChange={(v) => patchRow(r.key, { compraParcelada: v })}
                            />
                          </div>
                        )}
                      </td>
                      <td className="p-2 align-top">
                        <Select
                          value={r.type}
                          onValueChange={(v: TxType) =>
                            patchRow(r.key, {
                              type: v,
                              compraParcelada: v === "income" ? false : r.compraParcelada,
                              pagamentoCliente: v === "expense" ? false : r.pagamentoCliente,
                            })
                          }
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="income">Entrada</SelectItem>
                            <SelectItem value="expense">Saída</SelectItem>
                          </SelectContent>
                        </Select>
                      </td>
                      <td
                        className={cn(
                          "p-2 text-right align-top tabular-nums",
                          r.type === "income" ? "text-success" : "",
                        )}
                      >
                        <div className="font-medium">
                          {r.type === "income" ? "+" : "−"}
                          {fmtCurrency(r.amount)}
                        </div>
                        {r.originalAmountRaw != null && r.originalAmountRaw !== "" && (
                          <div
                            className="text-[10px] text-muted-foreground mt-1 max-w-[180px] ml-auto break-all font-mono"
                            title={`Original no arquivo: ${r.originalAmountRaw}`}
                          >
                            <span className="opacity-80 font-sans">Extrato:</span>{" "}
                            {r.originalAmountRaw}
                          </div>
                        )}
                      </td>
                      <td className="p-2 align-top">
                        <Select value={r.category} onValueChange={(v) => setRowCategory(r.key, v)}>
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {categoriesFor(importArea, r.type).map((c) => (
                              <SelectItem key={c} value={c}>
                                {c}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </td>
                    </tr>

                    {importArea === "business" && r.pagamentoCliente && r.type === "income" && (
                      <tr className="bg-muted/15 border-b border-border/60">
                        <td colSpan={colSpan} className="p-3 space-y-3">
                          <div className="text-xs font-medium text-muted-foreground">
                            Contrato (recebimento)
                          </div>
                          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                            <div className="sm:col-span-2">
                              <Label className="text-xs">Nome do cliente</Label>
                              <Input
                                className="mt-1 h-8 text-xs"
                                list={`client-datalist-${r.key}`}
                                value={r.nomeCliente}
                                onChange={(e) => patchRow(r.key, { nomeCliente: e.target.value })}
                                placeholder="Busque ou digite um novo nome"
                              />
                              <datalist id={`client-datalist-${r.key}`}>
                                {clients.map((c) => (
                                  <option key={c.id} value={c.name} />
                                ))}
                              </datalist>
                            </div>
                            <div>
                              <Label className="text-xs">Duração (meses)</Label>
                              <Input
                                className="mt-1 h-8 text-xs"
                                inputMode="numeric"
                                value={r.contractDuracaoMeses}
                                onChange={(e) =>
                                  patchRow(r.key, { contractDuracaoMeses: e.target.value })
                                }
                              />
                            </div>
                            <div>
                              <Label className="text-xs">Data início</Label>
                              <Input
                                type="date"
                                className="mt-1 h-8 text-xs"
                                value={r.contractDataInicio}
                                onChange={(e) =>
                                  patchRow(r.key, { contractDataInicio: e.target.value })
                                }
                              />
                            </div>
                            <div className="sm:col-span-2 text-xs text-muted-foreground">
                              Valor mensal estimado:{" "}
                              <span className="text-foreground font-medium tabular-nums">
                                {(() => {
                                  const m = parseInt(r.contractDuracaoMeses, 10);
                                  if (!Number.isFinite(m) || m < 1) return "—";
                                  return fmtCurrency(roundMoney(r.amount / m));
                                })()}
                              </span>
                              {" · "}
                              Término:{" "}
                              <span className="text-foreground">
                                {(() => {
                                  const m = parseInt(r.contractDuracaoMeses, 10);
                                  if (!Number.isFinite(m) || m < 1 || !r.contractDataInicio)
                                    return "—";
                                  const di = new Date(
                                    r.contractDataInicio + "T12:00:00",
                                  ).toISOString();
                                  return fmtDate(addMonthsIso(di, m));
                                })()}
                              </span>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}

                    {r.compraParcelada && r.type === "expense" && (
                      <tr className="bg-muted/15 border-b border-border/60">
                        <td colSpan={colSpan} className="p-3 space-y-3">
                          <div className="text-xs font-medium text-muted-foreground">
                            Parcelamento (saída)
                          </div>
                          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                            <div className="sm:col-span-2">
                              <Label className="text-xs">Descrição da compra</Label>
                              <Input
                                className="mt-1 h-8 text-xs"
                                value={r.parcDescricao}
                                onChange={(e) => patchRow(r.key, { parcDescricao: e.target.value })}
                              />
                            </div>
                            <div>
                              <Label className="text-xs">Valor total (R$)</Label>
                              <Input
                                className="mt-1 h-8 text-xs"
                                value={r.parcValorTotal}
                                onChange={(e) =>
                                  patchRow(r.key, { parcValorTotal: e.target.value })
                                }
                              />
                            </div>
                            <div>
                              <Label className="text-xs">Nº parcelas</Label>
                              <Input
                                className="mt-1 h-8 text-xs"
                                inputMode="numeric"
                                value={r.parcTotalParcelas}
                                onChange={(e) =>
                                  patchRow(r.key, { parcTotalParcelas: e.target.value })
                                }
                              />
                            </div>
                            <div>
                              <Label className="text-xs">Valor por parcela (R$)</Label>
                              <Input
                                className="mt-1 h-8 text-xs"
                                value={r.parcValorParcela}
                                onChange={(e) =>
                                  patchRow(r.key, { parcValorParcela: e.target.value })
                                }
                              />
                            </div>
                            <div>
                              <Label className="text-xs">Parcela desta linha</Label>
                              <Input
                                className="mt-1 h-8 text-xs"
                                inputMode="numeric"
                                value={r.parcNumeroParcela}
                                onChange={(e) =>
                                  patchRow(r.key, { parcNumeroParcela: e.target.value })
                                }
                              />
                            </div>
                            <div>
                              <Label className="text-xs">Data 1ª parcela</Label>
                              <Input
                                type="date"
                                className="mt-1 h-8 text-xs"
                                value={r.parcPrimeiraData}
                                onChange={(e) =>
                                  patchRow(r.key, { parcPrimeiraData: e.target.value })
                                }
                              />
                            </div>
                          </div>
                          <div>
                            <Label className="text-xs">Palavras-chave identificadoras</Label>
                            <div className="mt-1 flex flex-wrap gap-1">
                              {r.parcIdentificadores.map((chip) => (
                                <span
                                  key={chip}
                                  className="inline-flex items-center gap-1 rounded border border-border px-1.5 py-0.5 text-[10px]"
                                >
                                  {chip}
                                  <button
                                    type="button"
                                    className="text-muted-foreground hover:text-destructive"
                                    onClick={() =>
                                      patchRow(r.key, {
                                        parcIdentificadores: r.parcIdentificadores.filter(
                                          (x) => x !== chip,
                                        ),
                                      })
                                    }
                                  >
                                    ×
                                  </button>
                                </span>
                              ))}
                            </div>
                            <div className="flex gap-2 mt-1">
                              <Input
                                className="h-8 text-xs max-w-xs"
                                placeholder="Adicionar"
                                value={r.parcChipDraft}
                                onChange={(e) => patchRow(r.key, { parcChipDraft: e.target.value })}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    const t = r.parcChipDraft.trim();
                                    if (!t) return;
                                    patchRow(r.key, {
                                      parcIdentificadores: [
                                        ...new Set([...r.parcIdentificadores, t]),
                                      ],
                                      parcChipDraft: "",
                                    });
                                  }
                                }}
                              />
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <p className="text-xs text-muted-foreground">
        Voltar para{" "}
        <Link to="/personal" className="text-primary hover:underline">
          Pessoal
        </Link>
        ,{" "}
        <Link to="/business" className="text-primary hover:underline">
          {companyLabel}
        </Link>
        ,{" "}
        <Link to="/parcelamentos" className="text-primary hover:underline">
          Parcelamentos
        </Link>{" "}
        ou{" "}
        <Link to="/contratos" className="text-primary hover:underline">
          Contratos
        </Link>
        .
      </p>
    </div>
  );
}
