// Cálculo da duração/fim estimado da dieta a partir da entrega.
// Quantidade = total de marmitas; refeições/dia = 2 se AMBOS, senão 1.

export function mealsPerDay(mealType: string): number {
  return mealType === "AMBOS" ? 2 : 1;
}

export function dietDurationDays(quantity: number, mealType: string): number {
  return Math.max(1, Math.ceil(quantity / mealsPerDay(mealType)));
}

export function dietEndDate(
  deliveryDate: Date,
  quantity: number,
  mealType: string,
): Date {
  const end = new Date(deliveryDate);
  end.setDate(end.getDate() + dietDurationDays(quantity, mealType));
  return end;
}

// Diferença em dias (inteiros) entre `date` e hoje (positivo = futuro).
export function daysUntil(date: Date, from: Date = new Date()): number {
  const a = new Date(from);
  a.setHours(0, 0, 0, 0);
  const b = new Date(date);
  b.setHours(0, 0, 0, 0);
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}
