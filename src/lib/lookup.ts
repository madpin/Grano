import type { Cell } from "./domain/types";

interface Named {
  id: number;
  name: string;
}

export interface Lookup {
  color: (id: number) => { name: string; hex: string };
  gran: (id: number) => string;
  cell: (c: Cell) => string;
  recipe: (id: number) => string;
  base: (id: number) => string;
  supplier: (id: number) => string;
}

export function makeLookup(c: {
  colors: (Named & { hex: string })[];
  granulometries: Named[];
  recipes?: Named[];
  bases?: Named[];
  suppliers?: Named[];
}): Lookup {
  const colors = new Map(c.colors.map((x) => [x.id, x]));
  const grans = new Map(c.granulometries.map((x) => [x.id, x.name]));
  const recipes = new Map((c.recipes ?? []).map((x) => [x.id, x.name]));
  const bases = new Map((c.bases ?? []).map((x) => [x.id, x.name]));
  const suppliers = new Map((c.suppliers ?? []).map((x) => [x.id, x.name]));
  const color = (id: number) => colors.get(id) ?? { name: `Cor #${id}`, hex: "#ccc" };
  const gran = (id: number) => grans.get(id) ?? `Gran. #${id}`;
  return {
    color,
    gran,
    cell: (x) => `${color(x.colorId).name} ${gran(x.granulometryId)}`,
    recipe: (id) => recipes.get(id) ?? `Receita #${id}`,
    base: (id) => bases.get(id) ?? `Base #${id}`,
    supplier: (id) => suppliers.get(id) ?? `Fornecedor #${id}`,
  };
}
