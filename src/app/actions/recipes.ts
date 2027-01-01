"use server";

import { eq } from "drizzle-orm";
import { db } from "@/db";
import { bases, recipes } from "@/db/schema";
import { runAction } from "@/server/action";
import { saveBase, saveRecipe, type BaseInput, type RecipeInput } from "@/server/catalog";
import { DomainError } from "@/server/stock";

export async function saveBaseAction(id: number | null, input: BaseInput) {
  return runAction(() => db.transaction((tx) => saveBase(tx, id, input)));
}

export async function setBaseActive(id: number, active: boolean) {
  return runAction(async () => {
    await db.update(bases).set({ active }).where(eq(bases.id, id));
  });
}

export async function saveRecipeAction(id: number | null, input: RecipeInput) {
  return runAction((user) => db.transaction((tx) => saveRecipe(tx, id, input, user.id)));
}

export async function setRecipeStatus(id: number, status: "draft" | "active" | "archived") {
  return runAction(async () => {
    if (!["draft", "active", "archived"].includes(status)) throw new DomainError("Status inválido.");
    await db.update(recipes).set({ status }).where(eq(recipes.id, id));
  });
}
