"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui";
import { MACRO_GROUPS, macroGroupLabel, unitInfo } from "@/lib/constants";
import { ingredientCost, pricePerUnit, formatBRL, formatBRLFine, round2 } from "@/lib/pricing";
import { savePreparation } from "./actions";

export interface IngredientOption {
  id: string;
  name: string;
  group: string;
  unit: string;
  price: number;
  netMeasure: number;
  containsGluten: boolean;
  containsLactose: boolean;
}

export interface PreparationInitial {
  id?: string;
  product: string;
  name: string;
  group: string;
  manualGluten: boolean;
  manualLactose: boolean;
  lines: { ingredientId: string; grams: number }[];
}

let rowKey = 0;
const num = (v: string) => Number(String(v).replace(",", ".")) || 0;

export default function PreparationForm({
  ingredients,
  products = [],
  initial,
}: {
  ingredients: IngredientOption[];
  products?: string[];
  initial?: PreparationInitial;
}) {
  const [product, setProduct] = useState(initial?.product ?? "");
  const [name, setName] = useState(initial?.name ?? "");
  const [group, setGroup] = useState(initial?.group ?? MACRO_GROUPS[0].value);
  const [manualGluten, setManualGluten] = useState(initial?.manualGluten ?? false);
  const [manualLactose, setManualLactose] = useState(initial?.manualLactose ?? false);
  const [lines, setLines] = useState<{ key: number; ingredientId: string; grams: string }[]>(
    () =>
      (initial?.lines ?? []).map((l) => ({
        key: rowKey++,
        ingredientId: l.ingredientId,
        grams: String(l.grams),
      })),
  );

  const byId = useMemo(
    () => Object.fromEntries(ingredients.map((i) => [i.id, i])),
    [ingredients],
  );

  const lineCost = (ing: IngredientOption | undefined, amount: number) =>
    ing && amount > 0
      ? ingredientCost({ amount, unit: ing.unit, price: ing.price, netMeasure: ing.netMeasure })
      : 0;

  const totals = useMemo(() => {
    let cost = 0;
    let gluten = manualGluten;
    let lactose = manualLactose;
    for (const l of lines) {
      const ing = byId[l.ingredientId];
      cost += lineCost(ing, num(l.grams));
      if (ing?.containsGluten) gluten = true;
      if (ing?.containsLactose) lactose = true;
    }
    return { cost: round2(cost), gluten, lactose };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines, byId, manualGluten, manualLactose]);

  const addLine = () =>
    setLines((ls) => [...ls, { key: rowKey++, ingredientId: "", grams: "" }]);
  const removeLine = (key: number) =>
    setLines((ls) => ls.filter((l) => l.key !== key));
  const updateLine = (key: number, patch: Partial<{ ingredientId: string; grams: string }>) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const linesJson = JSON.stringify(
    lines
      .filter((l) => l.ingredientId && num(l.grams) > 0)
      .map((l) => ({ ingredientId: l.ingredientId, grams: num(l.grams) })),
  );

  const inputCls = "rounded-lg border border-slate-300 px-3 py-2 text-sm";

  return (
    <form action={savePreparation} className="space-y-5">
      {initial?.id && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="lines" value={linesJson} />
      <input type="hidden" name="manualGluten" value={manualGluten ? "on" : ""} />
      <input type="hidden" name="manualLactose" value={manualLactose ? "on" : ""} />

      <div className="grid md:grid-cols-3 gap-3">
        <div>
          <label className="block text-sm font-medium mb-1">Produto base</label>
          <input name="product" value={product} onChange={(e) => setProduct(e.target.value)} list="produtos" required placeholder="Ex.: Carne, Frango, Arroz" className={`w-full ${inputCls}`} />
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Subproduto (nome no cardápio)</label>
          <input name="name" value={name} onChange={(e) => setName(e.target.value)} required placeholder="Ex.: Strogonoff, Picadinho" className={`w-full ${inputCls}`} />
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Grupo no cardápio</label>
          <select name="group" value={group} onChange={(e) => setGroup(e.target.value)} className={`w-full bg-white ${inputCls}`}>
            {MACRO_GROUPS.map((g) => (
              <option key={g.value} value={g.value}>{g.label}</option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-2">
          <label className="text-sm font-medium">Ingredientes (quantidade por refeição, na unidade do ingrediente)</label>
          <Button type="button" variant="secondary" onClick={addLine}>+ Ingrediente</Button>
        </div>
        <div className="space-y-2">
          {lines.length === 0 && (
            <p className="text-sm text-slate-500">Nenhum ingrediente. Clique em “+ Ingrediente”.</p>
          )}
          {lines.map((l) => {
            const ing = byId[l.ingredientId];
            const recipeUnit = ing ? unitInfo(ing.unit).recipe : "";
            const grams = num(l.grams);
            const cost = lineCost(ing, grams);
            const perUnit = ing ? pricePerUnit(ing.price, ing.netMeasure) : 0;
            const measure = ing ? unitInfo(ing.unit).measure : "";
            return (
              <div key={l.key} className="flex flex-wrap items-center gap-2">
                <select
                  value={l.ingredientId}
                  onChange={(e) => updateLine(l.key, { ingredientId: e.target.value })}
                  className={`flex-1 min-w-[180px] bg-white ${inputCls}`}
                >
                  <option value="">Selecione...</option>
                  {ingredients.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name} ({macroGroupLabel(i.group)}) — {unitInfo(i.unit).recipe}
                    </option>
                  ))}
                </select>
                <div className="relative">
                  <input
                    value={l.grams}
                    onChange={(e) => updateLine(l.key, { grams: e.target.value })}
                    inputMode="decimal"
                    placeholder={recipeUnit || "qtd"}
                    className={`w-28 ${inputCls}`}
                  />
                  {recipeUnit && (
                    <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                      {recipeUnit}
                    </span>
                  )}
                </div>
                <div className="w-40 text-right text-sm">
                  <div className="font-medium text-slate-700">{formatBRL(round2(cost))}</div>
                  {ing && grams > 0 && (
                    <div className="text-[11px] text-slate-400">
                      {grams} {recipeUnit} × {formatBRLFine(perUnit)}/{measure}
                    </div>
                  )}
                </div>
                <button type="button" onClick={() => removeLine(l.key)} className="text-slate-400 hover:text-red-600 px-2" aria-label="Remover">✕</button>
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap gap-4">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={manualGluten} onChange={(e) => setManualGluten(e.target.checked)} />
          Contém glúten (tempero/preparo)
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={manualLactose} onChange={(e) => setManualLactose(e.target.checked)} />
          Contém lactose (tempero/preparo)
        </label>
      </div>

      <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex flex-wrap items-center gap-6">
        <div>
          <p className="text-xs text-slate-500">Custo de insumos (por refeição)</p>
          <p className="text-lg font-semibold">{formatBRL(totals.cost)}</p>
        </div>
        <p className="text-xs text-slate-400 max-w-xs">
          A margem de lucro é aplicada sobre o cardápio inteiro (ver Ingredientes → margem).
        </p>
        <div className="flex items-center gap-2 text-sm">
          {totals.gluten && <span className="rounded-full bg-amber-100 text-amber-700 px-2 py-0.5">Glúten</span>}
          {totals.lactose && <span className="rounded-full bg-amber-100 text-amber-700 px-2 py-0.5">Lactose</span>}
          {!totals.gluten && !totals.lactose && <span className="text-slate-400">Sem glúten/lactose</span>}
        </div>
      </div>

      <datalist id="produtos">
        {products.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>

      <div className="flex gap-2">
        <Button type="submit">Salvar preparação</Button>
      </div>
    </form>
  );
}
