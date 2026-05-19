import type { BankAccount } from "./types";

/** Categoria reservada para transferências internas (par de lançamentos). */
export const TRANSFER_CATEGORY_LABEL = "Transferência entre contas";

/** Contas pré-definidas no primeiro acesso (ids estáveis). */
export const DEFAULT_BANK_ACCOUNTS: BankAccount[] = [
  {
    id: "pj-corrente",
    nome: "Conta Corrente PJ",
    tipo: "corrente",
    perfil: "pj",
    aceitaExtrato: true,
  },
  {
    id: "pf-corrente",
    nome: "Conta Corrente PF",
    tipo: "corrente",
    perfil: "pf",
    aceitaExtrato: true,
  },
  {
    id: "pj-cartao",
    nome: "Cartão de Crédito PJ",
    tipo: "cartao",
    perfil: "pj",
    aceitaExtrato: false,
  },
  {
    id: "pf-cartao",
    nome: "Cartão de Crédito PF",
    tipo: "cartao",
    perfil: "pf",
    aceitaExtrato: false,
  },
];

/** Migração: transações antigas sem `contaId` passam a PJ corrente. */
export const MIGRATION_DEFAULT_CONTA_ID = "pj-corrente";

function cloneDefaults(): BankAccount[] {
  return DEFAULT_BANK_ACCOUNTS.map((a) => ({ ...a }));
}

/** Funde contas guardadas com defaults (preserva renomeações nos ids fixos; mantém contas custom). */
export function mergeBankAccounts(loaded: unknown): BankAccount[] {
  const base = new Map(cloneDefaults().map((a) => [a.id, { ...a }]));
  if (!Array.isArray(loaded)) return Array.from(base.values());

  for (const row of loaded) {
    if (!row || typeof row !== "object") continue;
    const a = row as Partial<BankAccount> & { id?: string };
    if (!a.id || typeof a.nome !== "string") continue;
    const prev = base.get(a.id);
    if (prev) {
      base.set(a.id, {
        ...prev,
        nome: a.nome.trim() || prev.nome,
        tipo: a.tipo === "cartao" ? "cartao" : "corrente",
        perfil: a.perfil === "pf" ? "pf" : "pj",
        aceitaExtrato: typeof a.aceitaExtrato === "boolean" ? a.aceitaExtrato : prev.aceitaExtrato,
      });
    } else if (a.custom === true) {
      base.set(a.id, {
        id: a.id,
        nome: a.nome.trim(),
        tipo: a.tipo === "cartao" ? "cartao" : "corrente",
        perfil: a.perfil === "pf" ? "pf" : "pj",
        aceitaExtrato: a.aceitaExtrato === true,
        custom: true,
      });
    }
  }
  return Array.from(base.values());
}

export function accountsAcceptingExtrato(accounts: BankAccount[]): BankAccount[] {
  return accounts.filter((a) => a.aceitaExtrato);
}
