import { describe, expect, it } from "vitest";
import { allocate } from "./allocate";
import {
  checkCollection,
  consolidateOrder,
  maxCapacity,
  recipeRequirements,
  validateBase,
  validateRecipe,
} from "./production";
import { cellKey, type Availability, type BaseDef, type RecipeDef } from "./types";

// Colors
const CRISTAL = 1, AZUL = 2, LARANJA = 3, BRANCO = 4, PRETO = 5, DOURADO = 6;
// Granulometries (Tam. N = id N)
const T1 = 1, T2 = 2, T3 = 3, T4 = 4, T5 = 5;

const baseOceano: BaseDef = {
  id: 10,
  name: "Base Oceano",
  components: [
    { colorId: CRISTAL, granulometryId: T4, pctBp: 7000 },
    { colorId: AZUL, granulometryId: T4, pctBp: 3000 },
  ],
};

// §4 of visao.md: 500g plates, base 80%, effects 100g per plate.
const coral: RecipeDef = {
  id: 100,
  name: "Placa Coral",
  plateWeightG: 500,
  base: baseOceano,
  basePctBp: 8000,
  effects: [
    { colorId: LARANJA, granulometryId: T3, pctBp: 1200 }, // 60g/plate
    { colorId: BRANCO, granulometryId: T1, pctBp: 800 }, // 40g/plate
  ],
};
const abismo: RecipeDef = {
  id: 101,
  name: "Placa Abismo",
  plateWeightG: 500,
  base: baseOceano,
  basePctBp: 8000,
  effects: [
    { colorId: PRETO, granulometryId: T5, pctBp: 1600 }, // 80g/plate
    { colorId: DOURADO, granulometryId: T2, pctBp: 400 }, // 20g/plate
  ],
};

const avail = (entries: [number, number, number][]): Availability =>
  new Map(entries.map(([c, g, grams]) => [cellKey({ colorId: c, granulometryId: g }), grams]));

describe("allocate", () => {
  it("splits exactly", () => {
    expect(allocate(8000, [7000, 3000])).toEqual([5600, 2400]);
    expect(allocate(5000, [8000, 1200, 800])).toEqual([4000, 600, 400]);
  });

  it("always sums to the total with awkward ratios", () => {
    for (const total of [1, 7, 100, 333, 499, 500, 1001, 123457]) {
      for (const w of [[1, 1, 1], [3333, 3333, 3334], [1, 2], [5, 0, 5], [9999, 1]]) {
        const parts = allocate(total, w);
        expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
        parts.forEach((p, i) => {
          expect(Math.abs(p - (total * w[i]) / w.reduce((a, b) => a + b))).toBeLessThan(1);
        });
      }
    }
  });

  it("is stable on ties (lower index first)", () => {
    expect(allocate(1, [1, 1, 1])).toEqual([1, 0, 0]);
    expect(allocate(2, [1, 1, 1])).toEqual([1, 1, 0]);
  });

  it("handles empty / zero weights", () => {
    expect(allocate(10, [])).toEqual([]);
    expect(allocate(10, [0, 0])).toEqual([0, 0]);
  });
});

describe("validation", () => {
  it("accepts the §4 base and recipes", () => {
    expect(validateBase(baseOceano.components)).toEqual([]);
    expect(validateRecipe(coral)).toEqual([]);
    expect(validateRecipe(abismo)).toEqual([]);
  });

  it("rejects bad sums and duplicates", () => {
    expect(validateBase([{ colorId: 1, granulometryId: 1, pctBp: 5000 }])).not.toEqual([]);
    expect(
      validateBase([
        { colorId: 1, granulometryId: 1, pctBp: 5000 },
        { colorId: 1, granulometryId: 1, pctBp: 5000 },
      ]),
    ).not.toEqual([]);
    expect(validateRecipe({ ...coral, basePctBp: 7000 })).not.toEqual([]);
    expect(validateRecipe({ ...coral, base: null })).not.toEqual([]);
  });

  it("allows a recipe without base when effects total 100%", () => {
    expect(
      validateRecipe({
        plateWeightG: 500,
        base: null,
        basePctBp: 0,
        effects: [{ colorId: 1, granulometryId: 1, pctBp: 10000 }],
      }),
    ).toEqual([]);
  });
});

describe("§4 example: OP of 20 plates (Coral ×10 + Abismo ×10)", () => {
  const op = consolidateOrder([
    { recipe: coral, qty: 10 },
    { recipe: abismo, qty: 10 },
  ]);

  it("totals 10 kg and 20 plates", () => {
    expect(op.totalG).toBe(10000);
    expect(op.totalPlates).toBe(20);
    expect([...op.cellTotals.values()].reduce((a, b) => a + b, 0)).toBe(10000);
  });

  it("consolidates Base Oceano into a single 8000g pre-mix (5600 Cristal + 2400 Azul)", () => {
    expect(op.premixes).toHaveLength(1);
    const p = op.premixes[0];
    expect(p.baseName).toBe("Base Oceano");
    expect(p.totalG).toBe(8000);
    expect(p.components).toEqual([
      { colorId: CRISTAL, granulometryId: T4, grams: 5600 },
      { colorId: AZUL, granulometryId: T4, grams: 2400 },
    ]);
    expect(p.usage).toEqual([
      { recipeId: 100, qty: 10, grams: 4000 },
      { recipeId: 101, qty: 10, grams: 4000 },
    ]);
  });

  it("lists the 4 effect pots per recipe", () => {
    expect(op.effects).toEqual([
      {
        recipeId: 100,
        recipeName: "Placa Coral",
        qty: 10,
        items: [
          { colorId: LARANJA, granulometryId: T3, grams: 600 },
          { colorId: BRANCO, granulometryId: T1, grams: 400 },
        ],
      },
      {
        recipeId: 101,
        recipeName: "Placa Abismo",
        qty: 10,
        items: [
          { colorId: PRETO, granulometryId: T5, grams: 800 },
          { colorId: DOURADO, granulometryId: T2, grams: 200 },
        ],
      },
    ]);
  });

  it("merges repeated recipe lines", () => {
    const o = consolidateOrder([
      { recipe: coral, qty: 4 },
      { recipe: coral, qty: 6 },
    ]);
    expect(o.effects).toHaveLength(1);
    expect(o.effects[0].qty).toBe(10);
    expect(o.totalG).toBe(5000);
  });
});

describe("recipeRequirements rounding", () => {
  it("keeps exact totals for odd ratios", () => {
    const odd: RecipeDef = {
      ...coral,
      basePctBp: 3333,
      effects: [
        { colorId: LARANJA, granulometryId: T3, pctBp: 3333 },
        { colorId: BRANCO, granulometryId: T1, pctBp: 3334 },
      ],
    };
    for (const qty of [1, 3, 7, 11]) {
      const r = recipeRequirements(odd, qty);
      const sum = r.baseG + r.effects.reduce((a, e) => a + e.grams, 0);
      expect(sum).toBe(500 * qty);
      expect(r.baseCells.reduce((a, c) => a + c.grams, 0)).toBe(r.baseG);
    }
  });
});

describe("maxCapacity", () => {
  it("finds the bottleneck", () => {
    const stock = avail([
      [CRISTAL, T4, 100000],
      [AZUL, T4, 100000],
      [LARANJA, T3, 600], // 60g/plate → 10 plates
      [BRANCO, T1, 100000],
    ]);
    const cap = maxCapacity(coral, stock);
    expect(cap.maxPlates).toBe(10);
    expect(cap.bottlenecks.map((b) => b.colorId)).toEqual([LARANJA]);
  });

  it("returns 0 when a cell is missing", () => {
    const cap = maxCapacity(coral, avail([[CRISTAL, T4, 100000]]));
    expect(cap.maxPlates).toBe(0);
  });

  it("aggregates a cell shared between base and effect", () => {
    // Effect uses Azul T4, same cell as the base component.
    const shared: RecipeDef = {
      ...coral,
      effects: [{ colorId: AZUL, granulometryId: T4, pctBp: 2000 }],
    };
    // Azul T4 per plate: 500×0.8×0.3 = 120 + 500×0.2 = 100 → 220g.
    const stock = avail([
      [CRISTAL, T4, 1_000_000],
      [AZUL, T4, 2200],
    ]);
    const cap = maxCapacity(shared, stock);
    expect(cap.cells.find((c) => c.colorId === AZUL)?.perPlateG).toBeCloseTo(220);
    expect(cap.maxPlates).toBe(10);
  });

  it("never reports capacity the real (rounded) allocation cannot meet", () => {
    const odd: RecipeDef = {
      ...coral,
      plateWeightG: 333,
      basePctBp: 3333,
      effects: [
        { colorId: LARANJA, granulometryId: T3, pctBp: 3333 },
        { colorId: BRANCO, granulometryId: T1, pctBp: 3334 },
      ],
    };
    for (const g of [37, 111, 1000, 9999]) {
      const stock = avail([
        [CRISTAL, T4, g],
        [AZUL, T4, g],
        [LARANJA, T3, g],
        [BRANCO, T1, g],
      ]);
      const cap = maxCapacity(odd, stock);
      const n = cap.maxPlates!;
      const check = checkCollection([{ recipe: odd, qty: n }], stock);
      expect(check.feasible).toBe(true);
      const over = checkCollection([{ recipe: odd, qty: n + 2 }], stock);
      expect(over.feasible).toBe(false);
    }
  });
});

describe("incomplete recipes (simulator while editing)", () => {
  it("keeps headline capacity consistent with per-cell capacity when shares sum < 100%", () => {
    const partial: RecipeDef = { ...coral, effects: [] }; // base 80%, nothing else yet
    const stock = avail([
      [CRISTAL, T4, 6440],
      [AZUL, T4, 2760],
    ]);
    const cap = maxCapacity(partial, stock);
    expect(cap.cells.map((c) => c.maxPlates)).toEqual([23, 23]);
    expect(cap.maxPlates).toBe(23);
    const req = recipeRequirements(partial, 10);
    expect(req.baseG).toBe(4000);
  });
});

describe("checkCollection", () => {
  it("detects competition for shared stock between recipes", () => {
    // Enough Base Oceano for 20 plates total, each recipe alone fits 15.
    const stock = avail([
      [CRISTAL, T4, 20 * 280],
      [AZUL, T4, 20 * 120],
      [LARANJA, T3, 10000],
      [BRANCO, T1, 10000],
      [PRETO, T5, 10000],
      [DOURADO, T2, 10000],
    ]);
    expect(maxCapacity(coral, stock).maxPlates).toBe(20);
    expect(maxCapacity(abismo, stock).maxPlates).toBe(20);

    const ok = checkCollection(
      [
        { recipe: coral, qty: 10 },
        { recipe: abismo, qty: 10 },
      ],
      stock,
    );
    expect(ok.feasible).toBe(true);
    expect(ok.scale).toBeCloseTo(1);

    const tooMuch = checkCollection(
      [
        { recipe: coral, qty: 15 },
        { recipe: abismo, qty: 15 },
      ],
      stock,
    );
    expect(tooMuch.feasible).toBe(false);
    const cristal = tooMuch.cells.find((c) => c.colorId === CRISTAL)!;
    expect(cristal.demandG).toBe(30 * 280);
    expect(cristal.shortfallG).toBe(10 * 280);
    expect(tooMuch.scale).toBeCloseTo(20 / 30);
  });
});
