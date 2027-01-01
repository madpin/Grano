/** 10000 basis points = 100%. */
export const BP_TOTAL = 10000;

/** A cell in the stock matrix: one color at one granulometry. */
export interface Cell {
  colorId: number;
  granulometryId: number;
}

export type CellKey = `${number}:${number}`;

export function cellKey(c: Cell): CellKey {
  return `${c.colorId}:${c.granulometryId}`;
}

export function parseCellKey(k: CellKey): Cell {
  const [colorId, granulometryId] = k.split(":").map(Number);
  return { colorId, granulometryId };
}

/** A component of a base or an effect: a cell plus its share in basis points. */
export interface Component extends Cell {
  pctBp: number;
}

export interface BaseDef {
  id: number;
  name: string;
  /** Shares of the base pre-mix; must sum to 10000. */
  components: Component[];
}

export interface RecipeDef {
  id: number;
  name: string;
  /** Raw material mass per plate, in grams (from the plate format). */
  plateWeightG: number;
  base: BaseDef | null;
  /** Share of the plate taken by the base, in basis points. */
  basePctBp: number;
  /** Effect colors; shares of the whole plate. basePctBp + Σ effects = 10000. */
  effects: Component[];
}

export interface CellGrams extends Cell {
  grams: number;
}

/** Available grams per cell. Missing keys mean 0. */
export type Availability = Map<CellKey, number>;
