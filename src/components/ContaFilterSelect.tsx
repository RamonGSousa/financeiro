import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useFinance } from "@/lib/store";
import { setSessionContaFilter, useSessionContaFilter } from "@/lib/sessionContaFilter";

export function ContaFilterSelect({ className }: { className?: string }) {
  const bankAccounts = useFinance((s) => s.bankAccounts);
  const value = useSessionContaFilter();

  return (
    <div className={className}>
      <span className="sr-only">Filtrar por conta</span>
      <Select value={value} onValueChange={(v) => setSessionContaFilter(v as typeof value)}>
        <SelectTrigger className="h-8 w-[min(100vw-8rem,220px)] text-xs" aria-label="Conta">
          <SelectValue placeholder="Conta" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Todas as contas</SelectItem>
          {bankAccounts.map((a) => (
            <SelectItem key={a.id} value={a.id}>
              {a.nome}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
