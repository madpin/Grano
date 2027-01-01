import { allocate } from "./allocate";
import {
  BP_TOTAL,
  cellKey,
  parseCellKey,
  type Availability,
  type BaseDef,
  type CellGrams,
  type CellKey,
  type Component,
  type RecipeDef,
} from "./types";

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

export function sumBp(components: { pctBp: number }[]): number {
  return components.reduce((a, c) => a + c.pctBp, 0);
}

function duplicates(components: Component[]): boolean {
  const seen = new Set<CellKey>();
  for (const c of components) {
    const k = cellKey(c);
    if (seen.has(k)) return true;
    seen.add(k);
  }
  return false;
}

/** Returns a list of human-readable (pt-BR) errors; empty means valid. */
export function validateBase(components: Component[]): string[] {
  const errors: string[] = [];
  if (components.length === 0) errors.push("A base precisa de pelo menos um componente.");
  if (components.some((c) => c.pctBp <= 0)) errors.push("Todos os percentuais devem ser maiores que zero.");
  if (duplicates(components)) errors.push("Há cor/granulometria repetida na base.");
  const total = sumBp(components);
  if (components.length > 0 && total !== BP_TOTAL) {
    errors.push(`A soma dos componentes da base deve ser 100% (atual: ${formatBp(total)}).`);
  }
  return errors;
}

export function validateRecipe(r: Pick<RecipeDef, "base" | "basePctBp" | "effects" | "plateWeightG">): string[] {
  const errors: string[] = [];
  if (!Number.isInteger(r.plateWeightG) || r.plateWeightG <= 0) errors.push("Peso da placa inválido.");
  if (r.base === null && r.basePctBp !== 0) errors.push("Sem base selecionada, o percentual da base deve ser 0%.");
  if (r.base !== null && r.basePctBp <= 0) errors.push("Informe o percentual da base.");
  if (r.effects.some((c) => c.pctBp <= 0)) errors.push("Todos os percentuais das cores de efeito devem ser maiores que zero.");
  if (duplicates(r.effects)) errors.push("Há cor/granulometria de efeito repetida.");
  const total = r.basePctBp + sumBp(r.effects);
  if (total !== BP_TOTAL) {
    errors.push(`Base + cores de efeito devem somar 100% (atual: ${formatBp(total)}).`);
  }
  return errors;
}

export function formatBp(bp: number): string {
  return `${(bp / 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;
}

// ---------------------------------------------------------------------------
// Requirements
// ---------------------------------------------------------------------------

export interface RecipeRequirement {
  recipeId: number;
  qty: number;
  totalG: number;
  baseId: number | null;
  baseG: number;
  /** Base split into cells (for a single recipe, standalone). */
  baseCells: CellGrams[];
  effects: CellGrams[];
}

/** Grams needed to produce `qty` plates of a recipe. Sums are exact. */
export function recipeRequirements(recipe: RecipeDef, qty: number): RecipeRequirement {
  const totalG = recipe.plateWeightG * qty;
  const weights = [recipe.basePctBp, ...recipe.effects.map((e) => e.pctBp)];
  // Shares are fractions of 100%. If an in-progress recipe sums to less than
  // 100%, the gap stays unallocated instead of inflating the other parts.
  const sumW = weights.reduce((a, b) => a + b, 0);
  const slots = sumW < BP_TOTAL ? [...weights, BP_TOTAL - sumW] : weights;
  const [baseG, ...effectG] = allocate(totalG, slots);
  const baseCells = recipe.base ? splitBase(recipe.base, baseG) : [];
  return {
    recipeId: recipe.id,
    qty,
    totalG,
    baseId: recipe.base?.id ?? null,
    baseG,
    baseCells,
    effects: recipe.effects.map((e, i) => ({
      colorId: e.colorId,
      granulometryId: e.granulometryId,
      grams: effectG[i],
    })),
  };
}

function splitBase(base: BaseDef, grams: number): CellGrams[] {
  const parts = allocate(grams, base.components.map((c) => c.pctBp));
  return base.components.map((c, i) => ({
    colorId: c.colorId,
    granulometryId: c.granulometryId,
    grams: parts[i],
  }));
}

export interface OrderLine {
  recipe: RecipeDef;
  qty: number;
}

export interface PremixOrder {
  baseId: number;
  baseName: string;
  totalG: number;
  components: CellGrams[];
  /** How much of this premix goes to each recipe. */
  usage: { recipeId: number; qty: number; grams: number }[];
}

export interface EffectPicking {
  recipeId: number;
  recipeName: string;
  qty: number;
  items: CellGrams[];
}

export interface ConsolidatedOrder {
  premixes: PremixOrder[];
  effects: EffectPicking[];
  cellTotals: Map<CellKey, number>;
  totalG: number;
  totalPlates: number;
}

/**
 * Consolidates a multi-recipe production order:
 * - Recipes sharing a base get one pre-mix order with the summed grams.
 * - Effect colors are listed individually per recipe (picking list).
 * - Per-cell totals (premix + effects) drive stock reservation.
 */
export function consolidateOrder(lines: OrderLine[]): ConsolidatedOrder {
  // Merge repeated recipes.
  const merged = new Map<number, OrderLine>();
  for (const l of lines) {
    if (l.qty <= 0) continue;
    const prev = merged.get(l.recipe.id);
    merged.set(l.recipe.id, { recipe: l.recipe, qty: (prev?.qty ?? 0) + l.qty });
  }

  const premixMap = new Map<number, { base: BaseDef; usage: PremixOrder["usage"] }>();
  const effects: EffectPicking[] = [];
  let totalG = 0;
  let totalPlates = 0;

  for (const { recipe, qty } of merged.values()) {
    const req = recipeRequirements(recipe, qty);
    totalG += req.totalG;
    totalPlates += qty;
    if (recipe.base && req.baseG > 0) {
      const entry = premixMap.get(recipe.base.id) ?? { base: recipe.base, usage: [] };
      entry.usage.push({ recipeId: recipe.id, qty, grams: req.baseG });
      premixMap.set(recipe.base.id, entry);
    }
    effects.push({ recipeId: recipe.id, recipeName: recipe.name, qty, items: req.effects });
  }

  const cellTotals = new Map<CellKey, number>();
  const add = (c: CellGrams) => {
    if (c.grams === 0) return;
    const k = cellKey(c);
    cellTotals.set(k, (cellTotals.get(k) ?? 0) + c.grams);
  };

  const premixes: PremixOrder[] = [];
  for (const { base, usage } of premixMap.values()) {
    const total = usage.reduce((a, u) => a + u.grams, 0);
    // Split the summed total once, so the mix sheet is internally consistent.
    const components = splitBase(base, total);
    components.forEach(add);
    premixes.push({ baseId: base.id, baseName: base.name, totalG: total, components, usage });
  }
  effects.forEach((e) => e.items.forEach(add));

  return { premixes, effects, cellTotals, totalG, totalPlates };
}

// ---------------------------------------------------------------------------
// Availability checks
// ---------------------------------------------------------------------------

export interface CellCheck extends CellGrams {
  demandG: number;
  availableG: number;
  shortfallG: number;
}

export function checkDemand(demand: Map<CellKey, number>, available: Availability): CellCheck[] {
  const rows: CellCheck[] = [];
  for (const [k, demandG] of demand) {
    const availableG = Math.max(0, available.get(k) ?? 0);
    rows.push({
      ...parseCellKey(k),
      grams: demandG,
      demandG,
      availableG,
      shortfallG: Math.max(0, demandG - availableG),
    });
  }
  return rows;
}

export interface CapacityCell extends CellGrams {
  /** Exact grams per plate (may be fractional). */
  perPlateG: number;
  availableG: number;
  maxPlates: number;
}

export interface CapacityResult {
  /** null when the recipe has no components (unbounded / invalid). */
  maxPlates: number | null;
  /** Cells that limit production (ties included). */
  bottlenecks: CapacityCell[];
  /** All cells, sorted by the most limiting first. */
  cells: CapacityCell[];
}

/** Per-plate demand per cell in units of grams × 10^8 (exact integers). */
function perPlateUnits(recipe: RecipeDef): Map<CellKey, bigint> {
  const units = new Map<CellKey, bigint>();
  const W = BigInt(recipe.plateWeightG);
  const addU = (k: CellKey, u: bigint) => units.set(k, (units.get(k) ?? 0n) + u);
  if (recipe.base) {
    for (const c of recipe.base.components) {
      addU(cellKey(c), W * BigInt(recipe.basePctBp) * BigInt(c.pctBp));
    }
  }
  for (const e of recipe.effects) addU(cellKey(e), W * BigInt(e.pctBp) * BigInt(BP_TOTAL));
  for (const [k, u] of units) if (u === 0n) units.delete(k);
  return units;
}

const UNIT = BigInt(BP_TOTAL) * BigInt(BP_TOTAL);

/**
 * How many plates of `recipe` can be produced with `available` stock, and
 * which cell is the bottleneck. A cell used by both the base and an effect is
 * aggregated before dividing.
 */
export function maxCapacity(recipe: RecipeDef, available: Availability): CapacityResult {
  const units = perPlateUnits(recipe);
  const cells: CapacityCell[] = [];
  for (const [k, u] of units) {
    const availableG = Math.max(0, available.get(k) ?? 0);
    const maxPlates = Number((BigInt(availableG) * UNIT) / u);
    cells.push({
      ...parseCellKey(k),
      grams: Number(u) / Number(UNIT),
      perPlateG: Number(u) / Number(UNIT),
      availableG,
      maxPlates,
    });
  }
  cells.sort((a, b) => a.maxPlates - b.maxPlates || b.perPlateG - a.perPlateG);
  if (cells.length === 0) return { maxPlates: null, bottlenecks: [], cells };

  let n = cells[0].maxPlates;
  // Integer rounding of the real allocation can need up to ~1g more per cell
  // than the exact fraction; step down until the real requirement fits.
  for (let guard = 0; n > 0 && guard < 50; guard++) {
    const demand = consolidateOrder([{ recipe, qty: n }]).cellTotals;
    if (checkDemand(demand, available).every((c) => c.shortfallG === 0)) break;
    n--;
  }
  const minPlates = cells[0].maxPlates;
  return { maxPlates: n, bottlenecks: cells.filter((c) => c.maxPlates === minPlates), cells };
}

export interface CollectionCheck {
  order: ConsolidatedOrder;
  cells: CellCheck[];
  feasible: boolean;
  /**
   * Fraction of the collection that current stock supports uniformly
   * (1 = exactly enough; >1 = surplus). Infinity when there is no demand.
   */
  scale: number;
}

/** Checks whether a set of recipes × quantities fits in stock together. */
export function checkCollection(lines: OrderLine[], available: Availability): CollectionCheck {
  const order = consolidateOrder(lines);
  const cells = checkDemand(order.cellTotals, available).sort(
    (a, b) => b.shortfallG - a.shortfallG || a.availableG / a.demandG - b.availableG / b.demandG,
  );
  const scale = cells.reduce((m, c) => Math.min(m, c.availableG / c.demandG), Infinity);
  return { order, cells, feasible: cells.every((c) => c.shortfallG === 0), scale };
}
