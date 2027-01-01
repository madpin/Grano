import { asc, eq, inArray } from "drizzle-orm";
import type { DbOrTx, Tx } from "@/db";
import {
  baseComponents,
  bases,
  colors,
  granulometries,
  plateFormats,
  recipeEffects,
  recipes,
  suppliers,
} from "@/db/schema";
import { validateBase, validateRecipe } from "@/lib/domain/production";
import type { BaseDef, Component, RecipeDef } from "@/lib/domain/types";
import { toRecipeDef } from "@/lib/recipe-def";

export { toRecipeDef };
import { DomainError } from "./stock";

export type Color = typeof colors.$inferSelect;
export type Granulometry = typeof granulometries.$inferSelect;
export type PlateFormat = typeof plateFormats.$inferSelect;
export type Supplier = typeof suppliers.$inferSelect;

export interface BaseWithComponents {
  id: number;
  name: string;
  description: string | null;
  active: boolean;
  components: Component[];
}

export interface RecipeRow {
  id: number;
  name: string;
  description: string | null;
  plateFormatId: number;
  baseId: number | null;
  basePctBp: number;
  status: "draft" | "active" | "archived";
  effects: Component[];
  updatedAt: Date;
}

export interface Catalog {
  colors: Color[];
  granulometries: Granulometry[];
  formats: PlateFormat[];
  suppliers: Supplier[];
  bases: BaseWithComponents[];
  recipes: RecipeRow[];
}

export async function getCatalog(db: DbOrTx): Promise<Catalog> {
  const [c, g, f, s, b, bc, r, re] = await Promise.all([
    db.select().from(colors).orderBy(asc(colors.name)),
    db.select().from(granulometries).orderBy(asc(granulometries.sortOrder), asc(granulometries.id)),
    db.select().from(plateFormats).orderBy(asc(plateFormats.name)),
    db.select().from(suppliers).orderBy(asc(suppliers.name)),
    db.select().from(bases).orderBy(asc(bases.name)),
    db.select().from(baseComponents).orderBy(asc(baseComponents.id)),
    db.select().from(recipes).orderBy(asc(recipes.name)),
    db.select().from(recipeEffects).orderBy(asc(recipeEffects.id)),
  ]);
  const comp = (x: { colorId: number; granulometryId: number; pctBp: number }): Component => ({
    colorId: x.colorId,
    granulometryId: x.granulometryId,
    pctBp: x.pctBp,
  });
  return {
    colors: c,
    granulometries: g,
    formats: f,
    suppliers: s,
    bases: b.map((base) => ({
      id: base.id,
      name: base.name,
      description: base.description,
      active: base.active,
      components: bc.filter((x) => x.baseId === base.id).map(comp),
    })),
    recipes: r.map((rec) => ({
      id: rec.id,
      name: rec.name,
      description: rec.description,
      plateFormatId: rec.plateFormatId,
      baseId: rec.baseId,
      basePctBp: rec.basePctBp,
      status: rec.status,
      updatedAt: rec.updatedAt,
      effects: re.filter((x) => x.recipeId === rec.id).map(comp),
    })),
  };
}

export async function loadRecipeDefs(db: DbOrTx, ids: number[]): Promise<Map<number, RecipeDef>> {
  const out = new Map<number, RecipeDef>();
  if (ids.length === 0) return out;
  const recs = await db.select().from(recipes).where(inArray(recipes.id, ids));
  const effects = await db.select().from(recipeEffects).where(inArray(recipeEffects.recipeId, ids));
  const baseIds = [...new Set(recs.map((r) => r.baseId).filter((x): x is number => x !== null))];
  const baseRows = baseIds.length ? await db.select().from(bases).where(inArray(bases.id, baseIds)) : [];
  const comps = baseIds.length
    ? await db.select().from(baseComponents).where(inArray(baseComponents.baseId, baseIds))
    : [];
  const formats = await db.select().from(plateFormats);
  const catalog = {
    formats,
    bases: baseRows.map((b) => ({
      id: b.id,
      name: b.name,
      description: b.description,
      active: b.active,
      components: comps.filter((c) => c.baseId === b.id),
    })),
  };
  for (const r of recs) {
    out.set(r.id, toRecipeDef({ ...r, effects: effects.filter((e) => e.recipeId === r.id) }, catalog));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Bases & recipes persistence
// ---------------------------------------------------------------------------

export interface BaseInput {
  name: string;
  description?: string | null;
  components: Component[];
}

export async function saveBase(tx: Tx, id: number | null, input: BaseInput) {
  if (!input.name.trim()) throw new DomainError("Informe o nome da base.");
  const errors = validateBase(input.components);
  if (errors.length) throw new DomainError(errors.join(" "));
  let baseId = id;
  if (baseId) {
    await tx.update(bases).set({ name: input.name.trim(), description: input.description }).where(eq(bases.id, baseId));
    await tx.delete(baseComponents).where(eq(baseComponents.baseId, baseId));
  } else {
    const [row] = await tx
      .insert(bases)
      .values({ name: input.name.trim(), description: input.description })
      .returning({ id: bases.id });
    baseId = row.id;
  }
  await tx.insert(baseComponents).values(input.components.map((c) => ({ ...c, baseId: baseId! })));
  return baseId;
}

export interface RecipeInput {
  name: string;
  description?: string | null;
  plateFormatId: number;
  baseId: number | null;
  basePctBp: number;
  status: "draft" | "active" | "archived";
  effects: Component[];
}

export async function saveRecipe(tx: Tx, id: number | null, input: RecipeInput, userId: string | null) {
  if (!input.name.trim()) throw new DomainError("Informe o nome da receita.");
  const [format] = await tx.select().from(plateFormats).where(eq(plateFormats.id, input.plateFormatId));
  if (!format) throw new DomainError("Formato de placa inválido.");
  let base: BaseDef | null = null;
  if (input.baseId) {
    const [b] = await tx.select().from(bases).where(eq(bases.id, input.baseId));
    if (!b) throw new DomainError("Base inválida.");
    base = { id: b.id, name: b.name, components: [] };
  }
  const errors = validateRecipe({
    plateWeightG: format.weightG,
    base,
    basePctBp: input.basePctBp,
    effects: input.effects,
  });
  if (errors.length) throw new DomainError(errors.join(" "));

  const values = {
    name: input.name.trim(),
    description: input.description,
    plateFormatId: input.plateFormatId,
    baseId: input.baseId,
    basePctBp: input.basePctBp,
    status: input.status,
  };
  let recipeId = id;
  if (recipeId) {
    await tx.update(recipes).set(values).where(eq(recipes.id, recipeId));
    await tx.delete(recipeEffects).where(eq(recipeEffects.recipeId, recipeId));
  } else {
    const [row] = await tx
      .insert(recipes)
      .values({ ...values, createdBy: userId })
      .returning({ id: recipes.id });
    recipeId = row.id;
  }
  if (input.effects.length) {
    await tx.insert(recipeEffects).values(input.effects.map((e) => ({ ...e, recipeId: recipeId! })));
  }
  return recipeId;
}
