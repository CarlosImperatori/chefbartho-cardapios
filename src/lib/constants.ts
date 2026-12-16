// Constantes de domínio. Como o SQLite não suporta enums, validamos por aqui.

// A ordem aqui define a ordem dos grupos na geração e em toda a exibição do
// cardápio (grade, link do cliente, ficha, etiquetas, export).
export const MACRO_GROUPS = [
  { value: "PROTEINA", label: "Proteína" },
  { value: "CARBOIDRATO", label: "Carboidrato" },
  { value: "LEGUMINOSOS", label: "Leguminosos" },
  { value: "LEGUMES", label: "Legumes" },
] as const;

export type MacroGroup = (typeof MACRO_GROUPS)[number]["value"];

export const MACRO_GROUP_VALUES = MACRO_GROUPS.map((g) => g.value);

export function macroGroupLabel(value: string): string {
  return MACRO_GROUPS.find((g) => g.value === value)?.label ?? value;
}

export const ROLES = [
  { value: "ADMIN", label: "Administrador" },
  { value: "GERENTE", label: "Gerente" },
  { value: "ATENDENTE", label: "Atendente" },
  { value: "PRODUCAO", label: "Produção" },
] as const;

export type Role = (typeof ROLES)[number]["value"];

export function roleLabel(value: string): string {
  return ROLES.find((r) => r.value === value)?.label ?? value;
}

// Áreas do sistema que podem ser liberadas por perfil (controle de acesso).
// A ordem também define para onde o usuário é levado se não puder ver o painel.
export const AREAS = [
  { key: "dashboard", label: "Painel inicial", href: "/" },
  { key: "cardapios", label: "Cardápios", href: "/cardapios" },
  { key: "clientes", label: "Clientes", href: "/clientes" },
  { key: "renovacoes", label: "Renovações", href: "/renovacoes" },
  { key: "relatorios", label: "Relatórios", href: "/relatorios" },
  { key: "producao_ordens", label: "Ordens de produção", href: "/producao/ordens" },
  { key: "producao_insumos", label: "Relação de insumos", href: "/producao" },
  { key: "ingredientes", label: "Ingredientes", href: "/ingredientes" },
  { key: "preparacoes", label: "Preparações", href: "/preparacoes" },
  { key: "nutricionistas", label: "Veterinários", href: "/nutricionistas" },
  { key: "integracoes", label: "Integrações", href: "/integracoes" },
  { key: "usuarios", label: "Usuários e permissões", href: "/usuarios" },
] as const;

export type AreaKey = (typeof AREAS)[number]["key"];
export const AREA_KEYS = AREAS.map((a) => a.key);

export function areaLabel(key: string): string {
  return AREAS.find((a) => a.key === key)?.label ?? key;
}

// ADMIN sempre tem tudo (não editável, evita travar o sistema).
// Os demais perfis são configuráveis; estes são apenas os padrões iniciais.
export const EDITABLE_ROLES = ["GERENTE", "ATENDENTE", "PRODUCAO"] as const;

export const DEFAULT_PERMISSIONS: Record<string, string[]> = {
  GERENTE: [
    "dashboard",
    "cardapios",
    "clientes",
    "renovacoes",
    "relatorios",
    "producao_ordens",
    "producao_insumos",
    "ingredientes",
    "preparacoes",
    "nutricionistas",
    "integracoes",
  ],
  // Atendente NÃO tem o painel/dashboard (faturamento); usa cardápios/clientes/renovações.
  ATENDENTE: ["cardapios", "clientes", "renovacoes"],
  PRODUCAO: ["producao_ordens", "producao_insumos"],
};

// Unidades de medida do ingrediente.
//  measure = unidade do peso bruto/líquido e da receita (g/ml/un)
//  priceLabel = rótulo do "valor" (R$/kg, R$/L ou R$/un)
export const INGREDIENT_UNITS = [
  { value: "KG", label: "Quilo (kg)", measure: "g", recipe: "g", priceLabel: "Valor do kg" },
  { value: "ML", label: "Litro (ml)", measure: "ml", recipe: "ml", priceLabel: "Valor do litro" },
  { value: "UN", label: "Unidade (un)", measure: "un", recipe: "un", priceLabel: "Valor unitário" },
] as const;

export type IngredientUnit = (typeof INGREDIENT_UNITS)[number]["value"];
export const INGREDIENT_UNIT_VALUES = INGREDIENT_UNITS.map((u) => u.value);

export function unitInfo(value: string) {
  return INGREDIENT_UNITS.find((u) => u.value === value) ?? INGREDIENT_UNITS[0];
}

// Status de produção das dietas aprovadas (área da cozinha)
export const PRODUCTION_STATUS = [
  { value: "NAO_INICIADO", label: "Não iniciado", color: "slate" },
  { value: "EM_PRODUCAO", label: "Em produção", color: "amber" },
  { value: "AGUARDANDO_PRODUTO", label: "Aguardando produto", color: "red" },
  { value: "FINALIZADO", label: "Finalizado", color: "green" },
] as const;

export type ProductionStatus = (typeof PRODUCTION_STATUS)[number]["value"];

export const PRODUCTION_STATUS_VALUES = PRODUCTION_STATUS.map((s) => s.value);

export function productionStatusLabel(value: string): string {
  return PRODUCTION_STATUS.find((s) => s.value === value)?.label ?? value;
}

export function productionStatusColor(value: string): string {
  return PRODUCTION_STATUS.find((s) => s.value === value)?.color ?? "slate";
}

export const MEAL_TYPES = [
  { value: "ALMOCO", label: "Almoço" },
  { value: "JANTAR", label: "Jantar" },
  { value: "AMBOS", label: "Almoço + Jantar" },
] as const;

export type MealType = (typeof MEAL_TYPES)[number]["value"];

export function mealTypeLabel(value: string): string {
  return MEAL_TYPES.find((m) => m.value === value)?.label ?? value;
}

// Quantidades de refeições permitidas
export const MEAL_QUANTITIES = [14, 28, 42] as const;

// Marcador de "preparação" interna que embrulha um ingrediente (Chef Barthô).
// Essas preparações são invisíveis ao usuário (não aparecem em Preparações).
export const WRAP_PRODUCT = "__INGREDIENTE__";

// Planos de recorrência (Chef Barthô). `portions` é o padrão de porções do plano
// (editável depois). O desconto de cada plano é configurado na Precificação.
export const PLANS = [
  { value: "QUINZENAL", label: "Quinzenal", portions: 15 },
  { value: "MENSAL", label: "Mensal", portions: 30 },
  { value: "TRIMESTRAL", label: "Trimestral", portions: 90 },
] as const;

export type PlanType = (typeof PLANS)[number]["value"];
export const PLAN_VALUES = PLANS.map((p) => p.value);

export function planLabel(value: string): string {
  return PLANS.find((p) => p.value === value)?.label ?? value;
}

export function planPortions(value: string): number {
  return PLANS.find((p) => p.value === value)?.portions ?? 15;
}

// Pedido mínimo que o cliente pode aprovar no link público.
export const MIN_APPROVAL_MEALS = 1;

// Dias do cardápio: domingo (0) a sábado (6)
export const WEEK_DAYS = [
  { value: 0, label: "Domingo", short: "Dom" },
  { value: 1, label: "Segunda", short: "Seg" },
  { value: 2, label: "Terça", short: "Ter" },
  { value: 3, label: "Quarta", short: "Qua" },
  { value: 4, label: "Quinta", short: "Qui" },
  { value: 5, label: "Sexta", short: "Sex" },
  { value: 6, label: "Sábado", short: "Sáb" },
] as const;

export function weekDayLabel(value: number): string {
  return WEEK_DAYS.find((d) => d.value === value)?.label ?? String(value);
}

// % de desconto no pagamento via PIX. Fonte única — usado tanto na precificação
// interna (PAYMENT_METHODS) quanto no link de aprovação do cliente.
export const PIX_DISCOUNT_PCT = 5;

// Formas de pagamento.
// discount: % de desconto. canPayOnline: gera link/QR (PIX ou cartão). VA/VR só sinal.
export const PAYMENT_METHODS = [
  { value: "PIX", label: "PIX", discount: PIX_DISCOUNT_PCT, canPayOnline: true, canInstallments: false },
  { value: "CREDITO", label: "Cartão de crédito", discount: 0, canPayOnline: true, canInstallments: true },
  { value: "DEBITO", label: "Cartão de débito", discount: 0, canPayOnline: true, canInstallments: false },
  { value: "VA", label: "Vale-alimentação (VA)", discount: 0, canPayOnline: false, canInstallments: false },
  { value: "VR", label: "Vale-refeição (VR)", discount: 0, canPayOnline: false, canInstallments: false },
] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number]["value"];

export function paymentMethod(value: string) {
  return PAYMENT_METHODS.find((m) => m.value === value);
}

export function paymentMethodLabel(value: string): string {
  return paymentMethod(value)?.label ?? value;
}

// % de sinal obrigatório na primeira compra
export const FIRST_PURCHASE_SIGNAL_PCT = 20;

// Desconto negociado (manual) por perfil:
//  - Atendente: até 5% (em crédito, VA ou VR). Acima disso precisa de aprovação.
//  - Administrador: até 50%.
export const ATTENDANT_MAX_DISCOUNT_PCT = 5;
export const ADMIN_MAX_DISCOUNT_PCT = 50;

// Formas em que o atendente pode conceder os 5% sem aprovação.
export const ATTENDANT_DISCOUNT_METHODS = ["CREDITO", "VA", "VR"] as const;

// Teto de desconto negociado conforme o perfil do usuário.
export function maxNegotiatedDiscount(role: string): number {
  return role === "ADMIN" ? ADMIN_MAX_DISCOUNT_PCT : ATTENDANT_MAX_DISCOUNT_PCT;
}

// Chave PIX da empresa (CNPJ)
export const COMPANY_PIX_KEY = "48094237000105";

// Condições comerciais — exibidas em todos os PDFs.
export const COMMERCIAL_TERMS =
  "Condições Comerciais: Não aceitamos devoluções de Dietas Personalizadas. " +
  "Caso não esteja de acordo com o que foi entregue, as marmitas serão retiradas e analisadas. " +
  "Caso tenha algum erro, será refeita e enviada novamente. Não fazemos estornos de dietas.";

// Termo de aceite obrigatório no link de aprovação do cliente. O cliente só
// consegue aprovar o cardápio após marcar que leu e aceita estas regras.
export const APPROVAL_TERMS_INTRO =
  "Pra deixar tudo combinado e sem surpresas, dá uma olhadinha em como funciona antes de aprovar:";

export const APPROVAL_TERMS = [
  "Deu algo diferente do esperado? É só nos avisar em até 7 dias após receber suas marmitas que a gente resolve pra você.",
  "Como cada dieta é preparada de forma personalizada só pra você, não conseguimos fazer reembolso do valor pago.",
  "Se houver qualquer problema com as refeições, a gente analisa com carinho. Confirmado que foi algo na nossa produção, refazemos e enviamos uma nova remessa na mesma quantidade de refeições retiradas, sem custo nenhum.",
  "A data e o horário da entrega são combinados na hora da compra. Se não tiver ninguém para receber e a entrega precisar voltar, há uma taxa de R$ 30,00 para reenviar.",
  "Precisa mudar a data da entrega? Sem problema — é só avisar com pelo menos 12 horas de antecedência.",
  "Depois de aprovar o cardápio, ainda dá pra ajustar dentro de 24 horas. Passado esse prazo, ele já entra em produção. 😉",
] as const;

// Métodos aceitos para o sinal/antecipado (PIX ou cartão de crédito)
export const ADVANCE_METHODS = ["PIX", "CREDITO"] as const;

export const MAX_INSTALLMENTS = 3; // crédito até 3x sem juros

export const PAYMENT_STATUS = [
  { value: "PENDENTE", label: "Pendente" },
  { value: "SINAL_PAGO", label: "Sinal pago" },
  { value: "PAGO", label: "Pago" },
] as const;

export function paymentStatusLabel(value: string): string {
  return PAYMENT_STATUS.find((s) => s.value === value)?.label ?? value;
}

export const MENU_STATUS = [
  { value: "RASCUNHO", label: "Rascunho" },
  { value: "ENVIADO", label: "Enviado ao cliente" },
  { value: "VISUALIZADO", label: "Visualizado pelo cliente" },
  { value: "APROVADO", label: "Aprovado" },
  { value: "REPROVADO", label: "Reprovado" },
] as const;

export function menuStatusLabel(value: string): string {
  return MENU_STATUS.find((s) => s.value === value)?.label ?? value;
}
