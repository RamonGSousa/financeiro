import { createFileRoute, Link } from "@tanstack/react-router";
import { FileText } from "lucide-react";
import { PageHeader, Panel } from "@/components/Panel";
import { useFinance } from "@/lib/store";
import { fmtCurrency, fmtDate } from "@/lib/format";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/contratos")({
  head: () => ({ meta: [{ title: "Contratos — Finance Hub" }] }),
  component: ContratosPage,
});

function ContratosPage() {
  const contracts = useFinance((s) => s.businessContracts);
  const sorted = [...contracts].sort(
    (a, b) => new Date(b.dataInicio).getTime() - new Date(a.dataInicio).getTime(),
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Contratos"
        description="Contratos de prestação de serviço vinculados a recebimentos (cadastro manual ou importação de extrato)."
        action={
          <Link
            to="/business"
            className="text-sm text-primary hover:underline inline-flex items-center gap-1"
          >
            Voltar à Empresa
          </Link>
        }
      />

      <Panel title="Registros" description={`${sorted.length} contrato(s)`}>
        {sorted.length === 0 ? (
          <p className="text-sm text-muted-foreground py-10 text-center">
            Nenhum contrato ainda. Vincule um pagamento de cliente na revisão do extrato (área
            Empresa).
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {sorted.map((c) => (
              <li key={c.id} className="py-4 flex flex-col sm:flex-row sm:items-start gap-3">
                <div className="size-10 rounded-lg bg-primary/15 grid place-items-center shrink-0">
                  <FileText className="size-5 text-primary" />
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{c.clienteNome}</span>
                    <Badge
                      variant={c.status === "ativo" ? "default" : "secondary"}
                      className="text-[10px]"
                    >
                      {c.status}
                    </Badge>
                    <Badge variant="outline" className="text-[10px]">
                      {c.origem === "extrato" ? "Extrato" : "Manual"}
                    </Badge>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {fmtDate(c.dataInicio)} — {fmtDate(c.dataFim)} · {c.duracaoMeses} meses ·{" "}
                    {fmtCurrency(c.valorMensal)}/mês
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
