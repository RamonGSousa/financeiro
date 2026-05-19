export type Area = "personal" | "business";
export type BankAccountProfile = "pj" | "pf";
export type BankAccountType = "corrente" | "cartao";

/** Conta bancária / cartão lógico para extratos e saldos. */
export interface BankAccount {
  id: string;
  nome: string;
  tipo: BankAccountType;
  perfil: BankAccountProfile;
  aceitaExtrato: boolean;
  /** Contas criadas pelo utilizador (não fazem parte do seed fixo). */
  custom?: boolean;
}

export type TxType = "income" | "expense";
/** ID do cartão cadastrado ou "none" | legado "personal" | "evozzn" */
export type CardRef = string;
export type TxStatus = "paid" | "pending";

/** Compra parcelada no cartão (controle de parcelas e vencimentos). */
export interface CreditInstallmentPlan {
  totalPurchaseAmount: number;
  totalParcels: number;
  /** Próxima parcela a pagar (1 … totalParcels). */
  nextParcelNumber: number;
  /** Data de vencimento da primeira parcela (ISO). */
  firstParcelDueDate: string;
  cardRef?: CardRef;
  settled: boolean;
}

export interface Transaction {
  id: string;
  title: string;
  description?: string;
  amount: number;
  type: TxType;
  category: string;
  subcategory?: string;
  area: Area;
  paymentMethod: string;
  cardType: CardRef;
  status: TxStatus;
  recurring: boolean;
  installment?: { current: number; total: number };
  /** Metadados de compra parcelada no cartão (valor em `amount` = valor da parcela). */
  creditInstallment?: CreditInstallmentPlan;
  client?: string;
  date: string; // ISO
  createdAt: string;
  /** Dedupe de reimportação de extrato (mesma linha lógica). */
  importFingerprint?: string;
  /** Conta à qual o lançamento pertence (corrente ou cartão lógico). */
  contaId: string;
  /** Par de transferência interna (mesmo id nas duas pernas). */
  transferenciaParId?: string;
  /** Outra conta na transferência (para exibir rótulo). */
  counterpartyContaId?: string;
}

/** Contrato de prestação de serviço (aba Contratos / vínculo extrato). */
export type BusinessContractStatus = "ativo" | "encerrado";

export interface BusinessContractRecord {
  id: string;
  clienteNome: string;
  valorMensal: number;
  duracaoMeses: number;
  dataInicio: string;
  dataFim: string;
  status: BusinessContractStatus;
  transacaoOrigemId: string;
  origem: "manual" | "extrato";
  /** Cliente cadastrado na Empresa, se existir. */
  clientId?: string;
  createdAt: string;
}

/** Compra parcelada acompanhada (cartão/boleto; aba Parcelamentos). */
export type PurchaseInstallmentStatus = "em_andamento" | "quitado";

export interface PurchaseInstallmentRecord {
  id: string;
  descricao: string;
  valorTotal: number;
  valorParcela: number;
  totalParcelas: number;
  /** Próxima parcela a pagar (1 … totalParcelas). */
  parcelaAtual: number;
  parcelasPagas: number[];
  dataInicio: string;
  proximoVencimento: string;
  status: PurchaseInstallmentStatus;
  transacoesVinculadas: string[];
  identificadores: string[];
  valorParcelaMin: number;
  valorParcelaMax: number;
  origem: "extrato" | "manual";
  createdAt: string;
}

export interface Investment {
  id: string;
  assetName: string;
  category: string;
  investedAmount: number;
  /** Rentabilidade % anual informada ou calculada (FIIs) */
  profitability: number;
  objective?: string;
  notes?: string;
  date: string;
  createdAt: string;
  /** Quantidade de cotas (ex.: FII) */
  quantity?: number;
  /** Dividendo mensal por cota em R$ */
  dividendPerCota?: number;
}

export interface Goal {
  id: string;
  title: string;
  targetAmount: number;
  currentAmount: number;
  deadline: string;
  /** Slug da categoria da meta (ver GOAL_CATEGORY_LABELS) */
  category: string;
  createdAt: string;
}

/** freelance = projeto pontual; recurring = contrato recorrente */
export type ContractKind = "freelance" | "recurring";

export interface Client {
  id: string;
  name: string;
  monthlyValue: number;
  active: boolean;
  createdAt: string;
  contractKind: ContractKind;
  /** Duração em meses (ex.: 12). Omitido ou null em freelance */
  contractMonths?: number | null;
  /** Valor total do contrato fechado (opcional) */
  totalContractValue?: number | null;
}

export interface CreditCard {
  id: string;
  name: string;
  lastFour: string;
  limit: number;
  brand: string;
  dueDay: number;
  color: string;
  createdAt: string;
}

export interface AppSettings {
  /** Nome curto na sidebar / aba empresa */
  companyTabName: string;
  /** Título ao lado do logo */
  appShortTitle: string;
  /** Concluiu o cadastro inicial em tela cheia (controla exibição do assistente após hidratação) */
  setupWizardComplete: boolean;
  /**
   * Indicador persistente: cadastro inicial já foi concluído ao menos uma vez.
   * Não é limpo em reopenSetupWizard — evita perda acidental e serve à migração.
   */
  initialSetupDone: boolean;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  companyTabName: "Empresa",
  appShortTitle: "Finance Hub",
  setupWizardComplete: false,
  initialSetupDone: false,
};

/** Categorias de meta: valor = chave persistida */
export const GOAL_CATEGORY_OPTIONS: { value: string; label: string; hint: string }[] = [
  {
    value: "reserva",
    label: "Reserva & segurança",
    hint: "Reserva de emergência, fundo imprevistos",
  },
  { value: "moradia", label: "Moradia", hint: "Entrada de imóvel, reforma, mudança" },
  { value: "veiculo", label: "Veículo", hint: "Carro, moto, manutenção maior" },
  { value: "educacao", label: "Educação", hint: "Cursos, faculdade, certificações" },
  { value: "negocio", label: "Negócio / empresa", hint: "Capital de giro, equipamentos, escalar" },
  { value: "lazer", label: "Viagem & lazer", hint: "Férias, experiências" },
  {
    value: "aposentadoria",
    label: "Aposentadoria / longo prazo",
    hint: "Independência financeira",
  },
  { value: "outro", label: "Outro", hint: "Qualquer objetivo que não se encaixe acima" },
];
