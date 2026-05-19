import type { Area, Client, Goal, Investment, Transaction, TxType } from "./types";
import { uid } from "./format";
import { TRANSFER_CATEGORY_LABEL } from "./bankAccounts";

const PF_CONTA = "pf-corrente";
const PJ_CONTA = "pj-corrente";

const today = new Date();
const monthsAgo = (n: number, day = 5) => {
  const d = new Date(today.getFullYear(), today.getMonth() - n, day);
  return d.toISOString();
};
const daysAgo = (n: number) => {
  const d = new Date(today);
  d.setDate(d.getDate() - n);
  return d.toISOString();
};

/** Categorias de receita — pessoal. */
export const personalIncomeCategories = [
  TRANSFER_CATEGORY_LABEL,
  "Salário",
  "Freelance",
  "Vendas",
  "Outros",
];

/** Categorias de despesa — pessoal. */
export const personalExpenseCategories = [
  TRANSFER_CATEGORY_LABEL,
  "Transporte",
  "Mercado",
  "Alimentação",
  "Saúde",
  "Educação",
  "Lazer",
  "Assinaturas",
  "Cartão Pessoal",
  "Dívidas",
  "Dízimo",
  "Outros",
];

/** Categorias de receita — empresa. */
export const businessIncomeCategories = [
  TRANSFER_CATEGORY_LABEL,
  "Contratos",
  "Freelance",
  "Vendas",
  "Outros",
];

/** Categorias de despesa — empresa. */
export const businessExpenseCategories = [
  TRANSFER_CATEGORY_LABEL,
  "Ferramentas",
  "Assinaturas",
  "Equipamentos",
  "Produção",
  "Software",
  "Tarifas Bancárias",
  "Marketing",
  "Freelancers",
  "Pró-labore",
  "Impostos",
  "Outros",
];

/** Lista de categorias conforme área e tipo do lançamento. */
export function categoriesFor(area: Area, type: TxType): string[] {
  if (area === "personal") {
    return type === "income" ? personalIncomeCategories : personalExpenseCategories;
  }
  return type === "income" ? businessIncomeCategories : businessExpenseCategories;
}

/** União (compatibilidade: importação de extrato sem tipo definido). */
const personalCategories = [
  ...new Set([...personalIncomeCategories, ...personalExpenseCategories]),
];
const businessCategories = [
  ...new Set([...businessIncomeCategories, ...businessExpenseCategories]),
];

const client = (
  name: string,
  monthlyValue: number,
  active: boolean,
  createdAt: string,
  contractMonths: number | null = 12,
): Client => ({
  id: uid(),
  name,
  monthlyValue,
  active,
  createdAt,
  contractKind: contractMonths ? "recurring" : "freelance",
  contractMonths,
  totalContractValue: contractMonths ? monthlyValue * contractMonths : null,
});

export const seedClients = (): Client[] => [
  client("Atlas Studio", 2400, true, monthsAgo(8), 12),
  client("Northwind Co.", 1800, true, monthsAgo(6), 12),
  client("Lumen Labs", 3200, true, monthsAgo(4), 6),
  client("Vertex Group", 1500, true, monthsAgo(2), 12),
  client("Helio Brand", 950, false, monthsAgo(10), null),
];

export const seedTransactions = (clients: Client[]): Transaction[] => {
  const txs: Transaction[] = [];

  // 8 months of recurring personal income (salary)
  for (let i = 0; i < 8; i++) {
    txs.push({
      id: uid(),
      title: "Salário",
      amount: 5200 + Math.random() * 200,
      type: "income",
      category: "Salário",
      area: "personal",
      paymentMethod: "Banco",
      cardType: "none",
      status: "paid",
      recurring: true,
      date: monthsAgo(i, 3),
      createdAt: monthsAgo(i, 3),
      contaId: PF_CONTA,
    });
  }

  // Personal expenses across categories
  const expenseSamples = [
    ["Corridas Uber", "Transporte", 220],
    ["Combustível", "Transporte", 180],
    ["Hortifruti", "Mercado", 340],
    ["Mercado Local", "Mercado", 210],
    ["Restaurante", "Alimentação", 120],
    ["Cafeteria", "Alimentação", 65],
    ["Farmácia", "Saúde", 80],
    ["Academia", "Saúde", 60],
    ["Curso online", "Educação", 99],
    ["Cinema", "Lazer", 45],
    ["Show", "Lazer", 180],
    ["Netflix", "Assinaturas", 18],
    ["Spotify", "Assinaturas", 11],
    ["iCloud", "Assinaturas", 3],
    ["Pagamento de cartão", "Cartão Pessoal", 420],
    ["Parcela de empréstimo", "Dívidas", 250],
    ["Diversos", "Outros", 70],
  ] as const;

  for (let m = 0; m < 8; m++) {
    expenseSamples.forEach(([title, cat, base]) => {
      txs.push({
        id: uid(),
        title,
        amount: base * (0.8 + Math.random() * 0.5),
        type: "expense",
        category: cat,
        area: "personal",
        paymentMethod: cat === "Cartão Pessoal" ? "Cartão de Crédito" : "Débito",
        cardType: cat === "Cartão Pessoal" ? "personal" : "none",
        status: m === 0 && Math.random() < 0.3 ? "pending" : "paid",
        recurring: cat === "Assinaturas",
        date: monthsAgo(m, 5 + Math.floor(Math.random() * 20)),
        createdAt: monthsAgo(m),
        contaId: cat === "Cartão Pessoal" ? "pf-cartao" : PF_CONTA,
      });
    });
  }

  // EVOZZN business revenue per client
  for (let m = 0; m < 8; m++) {
    clients
      .filter((c) => c.active)
      .forEach((c) => {
        txs.push({
          id: uid(),
          title: `Contract — ${c.name}`,
          amount: c.monthlyValue * (0.9 + Math.random() * 0.3),
          type: "income",
          category: "Contrato",
          area: "business",
          paymentMethod: "TED",
          cardType: "none",
          status: "paid",
          recurring: true,
          client: c.name,
          date: monthsAgo(m, 10),
          createdAt: monthsAgo(m, 10),
          contaId: PJ_CONTA,
        });
      });
    // one-time service occasionally
    if (m % 2 === 0) {
      txs.push({
        id: uid(),
        title: "Serviço pontual",
        amount: 1200 + Math.random() * 800,
        type: "income",
        category: "Avulso",
        area: "business",
        paymentMethod: "TED",
        cardType: "none",
        status: "paid",
        recurring: false,
        client: clients[m % clients.length].name,
        date: monthsAgo(m, 18),
        createdAt: monthsAgo(m, 18),
        contaId: PJ_CONTA,
      });
    }
  }

  // EVOZZN operational expenses
  const businessSamples = [
    ["Figma", "Software", 45],
    ["Notion", "Software", 24],
    ["Vercel", "Software", 60],
    ["Adobe CC", "Ferramentas", 90],
    ["Locação de equipamentos", "Equipamentos", 220],
    ["Produção", "Produção", 540],
    ["Tarifas bancárias", "Tarifas Bancárias", 35],
    ["Anúncios", "Marketing", 320],
    ["Freelancer", "Freelancers", 800],
    ["Pró-labore", "Pró-labore", 2500],
    ["Impostos", "Impostos", 680],
  ] as const;

  for (let m = 0; m < 8; m++) {
    businessSamples.forEach(([title, cat, base]) => {
      txs.push({
        id: uid(),
        title,
        amount: base * (0.85 + Math.random() * 0.4),
        type: "expense",
        category: cat,
        area: "business",
        paymentMethod: cat === "Software" || cat === "Marketing" ? "Cartão de Crédito" : "TED",
        cardType: cat === "Software" || cat === "Marketing" ? "evozzn" : "none",
        status: m === 0 && Math.random() < 0.2 ? "pending" : "paid",
        recurring: ["Software", "Ferramentas", "Pró-labore"].includes(cat),
        date: monthsAgo(m, 12 + Math.floor(Math.random() * 15)),
        createdAt: monthsAgo(m),
        contaId: cat === "Software" || cat === "Marketing" ? "pj-cartao" : PJ_CONTA,
      });
    });
  }

  return txs;
};

export const seedInvestments = (): Investment[] => [
  {
    id: uid(),
    assetName: "Reserva em renda fixa",
    category: "Renda fixa",
    investedAmount: 8500,
    profitability: 4.2,
    objective: "Reserva",
    date: monthsAgo(7),
    createdAt: monthsAgo(7),
  },
  {
    id: uid(),
    assetName: "Tesouro IPCA+",
    category: "Tesouro Direto",
    investedAmount: 5200,
    profitability: 5.1,
    date: monthsAgo(5),
    createdAt: monthsAgo(5),
  },
  {
    id: uid(),
    assetName: "ETF S&P 500",
    category: "Exterior / dólar",
    investedAmount: 6800,
    profitability: 12.4,
    date: monthsAgo(4),
    createdAt: monthsAgo(4),
  },
  {
    id: uid(),
    assetName: "Bitcoin",
    category: "Criptoativos",
    investedAmount: 2200,
    profitability: 28.7,
    date: monthsAgo(3),
    createdAt: monthsAgo(3),
  },
  {
    id: uid(),
    assetName: "Ethereum",
    category: "Criptoativos",
    investedAmount: 1100,
    profitability: 14.2,
    date: monthsAgo(2),
    createdAt: monthsAgo(2),
  },
  {
    id: uid(),
    assetName: "Fundo multimercado",
    category: "Fundos de investimento",
    investedAmount: 3400,
    profitability: 8.9,
    date: monthsAgo(2),
    createdAt: monthsAgo(2),
  },
  {
    id: uid(),
    assetName: "Ações B3",
    category: "Ações",
    investedAmount: 1800,
    profitability: 6.3,
    date: monthsAgo(1),
    createdAt: monthsAgo(1),
  },
];

export const seedGoals = (): Goal[] => [
  {
    id: uid(),
    title: "Reserva de Emergência",
    targetAmount: 20000,
    currentAmount: 8500,
    deadline: monthsAgo(-12),
    category: "reserva",
    createdAt: monthsAgo(6),
  },
  {
    id: uid(),
    title: "Novos Equipamentos",
    targetAmount: 5000,
    currentAmount: 3200,
    deadline: monthsAgo(-3),
    category: "negocio",
    createdAt: monthsAgo(3),
  },
  {
    id: uid(),
    title: "Mudança para o Exterior",
    targetAmount: 30000,
    currentAmount: 6400,
    deadline: monthsAgo(-18),
    category: "moradia",
    createdAt: monthsAgo(2),
  },
  {
    id: uid(),
    title: "Capital da empresa",
    targetAmount: 50000,
    currentAmount: 12500,
    deadline: monthsAgo(-24),
    category: "negocio",
    createdAt: monthsAgo(4),
  },
];

export { personalCategories, businessCategories };
