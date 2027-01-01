import type { BaseDef, Component, RecipeDef } from "./domain/types";

interface RecipeLike {
  id: number;
  name: string;
  plateFormatId: number;
  baseId: number | null;
  basePctBp: number;
  effects: Component[];
}

/** Builds a domain RecipeDef from catalog rows (client- and server-safe). */
export function toRecipeDef(
  recipe: RecipeLike,
  catalog: { bases: { id: number; name: string; components: Component[] }[]; formats: { id: number; weightG: number }[] },
): RecipeDef {
  const format = catalog.formats.find((f) => f.id === recipe.plateFormatId);
  const base = recipe.baseId ? catalog.bases.find((b) => b.id === recipe.baseId) : null;
  return {
    id: recipe.id,
    name: recipe.name,
    plateWeightG: format?.weightG ?? 0,
    base: base ? ({ id: base.id, name: base.name, components: base.components } satisfies BaseDef) : null,
    basePctBp: recipe.basePctBp,
    effects: recipe.effects,
  };
}
