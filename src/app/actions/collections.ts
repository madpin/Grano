"use server";

import { db } from "@/db";
import { runAction, type ActionResult } from "@/server/action";
import {
  convertCollectionToOrder,
  holdCollection,
  releaseCollection,
  saveCollection,
  type LineInput,
} from "@/server/orders";

export async function saveCollectionAction(id: number | null, input: { name: string; description?: string | null; items: LineInput[] }) {
  return runAction((user) => db.transaction((tx) => saveCollection(tx, id, input, user.id)));
}

export async function holdCollectionAction(id: number): Promise<ActionResult> {
  const r = await runAction(() => db.transaction((tx) => holdCollection(tx, id)));
  if (r.ok && r.data && !r.data.ok) {
    return { ok: false, error: "Estoque livre insuficiente para reservar esta coleção.", shortages: r.data.shortages };
  }
  return r;
}

export async function releaseCollectionAction(id: number) {
  return runAction(() => db.transaction((tx) => releaseCollection(tx, id, "draft")));
}

export async function archiveCollectionAction(id: number) {
  return runAction(() => db.transaction((tx) => releaseCollection(tx, id, "archived")));
}

export async function convertCollectionAction(id: number) {
  return runAction((user) => db.transaction((tx) => convertCollectionToOrder(tx, id, user.id)));
}
