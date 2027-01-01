import { and, eq } from "drizzle-orm";
import type { DbOrTx, Tx } from "@/db";
import {
  collectionItems,
  collections,
  opLines,
  productionOrders,
  stockMovements,
  stockReservations,
} from "@/db/schema";
import { checkDemand, consolidateOrder, type CellCheck } from "@/lib/domain/production";
import { parseCellKey, type RecipeDef } from "@/lib/domain/types";
import { loadRecipeDefs } from "./catalog";
import { toSnapshot, type OrderSnapshot } from "@/lib/order-snapshot";

export { toSnapshot, type OrderSnapshot };
import { availableForOrders, availableForSimulation, DomainError, getStockSnapshot, lockStock } from "./stock";

export interface LineInput {
  recipeId: number;
  qty: number;
}

function cleanLines(lines: LineInput[]) {
  const merged = new Map<number, number>();
  for (const l of lines) {
    if (!Number.isInteger(l.qty) || l.qty < 0) throw new DomainError("Quantidade inválida.");
    if (l.qty === 0) continue;
    merged.set(l.recipeId, (merged.get(l.recipeId) ?? 0) + l.qty);
  }
  if (merged.size === 0) throw new DomainError("Adicione pelo menos uma receita com quantidade.");
  return [...merged].map(([recipeId, qty]) => ({ recipeId, qty }));
}

export async function createOrder(
  tx: Tx,
  input: { client?: string | null; notes?: string | null; lines: LineInput[]; collectionId?: number | null },
  userId: string | null,
) {
  const lines = cleanLines(input.lines);
  const [row] = await tx
    .insert(productionOrders)
    .values({
      code: `tmp-${crypto.randomUUID()}`,
      client: input.client || null,
      notes: input.notes || null,
      collectionId: input.collectionId ?? null,
      createdBy: userId,
    })
    .returning({ id: productionOrders.id });
  await tx
    .update(productionOrders)
    .set({ code: `OP-${String(row.id).padStart(4, "0")}` })
    .where(eq(productionOrders.id, row.id));
  await tx.insert(opLines).values(lines.map((l) => ({ ...l, opId: row.id })));
  return row.id;
}

async function getOrderForUpdate(tx: Tx, id: number) {
  const [op] = await tx.select().from(productionOrders).where(eq(productionOrders.id, id)).for("update");
  if (!op) throw new DomainError("OP não encontrada.");
  return op;
}

export async function updateDraftOrder(
  tx: Tx,
  id: number,
  input: { client?: string | null; notes?: string | null; lines: LineInput[] },
) {
  const op = await getOrderForUpdate(tx, id);
  if (op.status !== "draft") throw new DomainError("Apenas OPs em rascunho podem ser editadas.");
  const lines = cleanLines(input.lines);
  await tx
    .update(productionOrders)
    .set({ client: input.client || null, notes: input.notes || null })
    .where(eq(productionOrders.id, id));
  await tx.delete(opLines).where(eq(opLines.opId, id));
  await tx.insert(opLines).values(lines.map((l) => ({ ...l, opId: id })));
}

export async function deleteDraftOrder(tx: Tx, id: number) {
  const op = await getOrderForUpdate(tx, id);
  if (op.status !== "draft") throw new DomainError("Apenas OPs em rascunho podem ser excluídas.");
  await tx.delete(productionOrders).where(eq(productionOrders.id, id));
}

export async function computeOrder(db: DbOrTx, lines: LineInput[]) {
  const defs = await loadRecipeDefs(
    db,
    lines.map((l) => l.recipeId),
  );
  const orderLines = lines
    .map((l) => ({ recipe: defs.get(l.recipeId), qty: l.qty }))
    .filter((l): l is { recipe: RecipeDef; qty: number } => !!l.recipe);
  return consolidateOrder(orderLines);
}

export type ApproveResult = { ok: true } | { ok: false; shortages: CellCheck[] };

/**
 * Approves a draft OP: checks stock (physical − OP reservations), then
 * reserves exactly the consolidated grams and freezes the snapshot.
 */
export async function approveOrder(tx: Tx, id: number): Promise<ApproveResult> {
  await lockStock(tx);
  const op = await getOrderForUpdate(tx, id);
  if (op.status !== "draft") throw new DomainError("Apenas OPs em rascunho podem ser aprovadas.");
  const lines = await tx.select().from(opLines).where(eq(opLines.opId, id));
  const order = await computeOrder(tx, lines);
  if (order.totalPlates === 0) throw new DomainError("OP sem itens.");

  const available = availableForOrders(await getStockSnapshot(tx));
  const checks = checkDemand(order.cellTotals, available);
  const shortages = checks.filter((c) => c.shortfallG > 0);
  if (shortages.length) return { ok: false, shortages };

  await tx.insert(stockReservations).values(
    [...order.cellTotals].map(([k, grams]) => ({ sourceType: "op" as const, sourceId: id, ...parseCellKey(k), grams })),
  );
  await tx
    .update(productionOrders)
    .set({
      status: "approved",
      approvedAt: new Date(),
      snapshot: toSnapshot(order),
      totalG: order.totalG,
      totalPlates: order.totalPlates,
    })
    .where(eq(productionOrders.id, id));
  return { ok: true };
}

/** Completes an approved OP: reservations become ledger consumption. */
export async function completeOrder(tx: Tx, id: number, userId: string | null) {
  await lockStock(tx);
  const op = await getOrderForUpdate(tx, id);
  if (op.status !== "approved") throw new DomainError("Apenas OPs aprovadas podem ser concluídas.");
  const res = await tx
    .select()
    .from(stockReservations)
    .where(and(eq(stockReservations.sourceType, "op"), eq(stockReservations.sourceId, id)));
  if (res.length) {
    await tx.insert(stockMovements).values(
      res.map((r) => ({
        kind: "op_consume" as const,
        colorId: r.colorId,
        granulometryId: r.granulometryId,
        deltaG: -r.grams,
        refType: "production_order",
        refId: id,
        createdBy: userId,
      })),
    );
  }
  await tx.delete(stockReservations).where(and(eq(stockReservations.sourceType, "op"), eq(stockReservations.sourceId, id)));
  await tx.update(productionOrders).set({ status: "completed", completedAt: new Date() }).where(eq(productionOrders.id, id));
}

export async function cancelOrder(tx: Tx, id: number) {
  await lockStock(tx);
  const op = await getOrderForUpdate(tx, id);
  if (op.status !== "draft" && op.status !== "approved") {
    throw new DomainError("Esta OP não pode ser cancelada.");
  }
  await tx.delete(stockReservations).where(and(eq(stockReservations.sourceType, "op"), eq(stockReservations.sourceId, id)));
  await tx.update(productionOrders).set({ status: "cancelled", cancelledAt: new Date() }).where(eq(productionOrders.id, id));
}

// ---------------------------------------------------------------------------
// Collections
// ---------------------------------------------------------------------------

export async function saveCollection(
  tx: Tx,
  id: number | null,
  input: { name: string; description?: string | null; items: LineInput[] },
  userId: string | null,
) {
  if (!input.name.trim()) throw new DomainError("Informe o nome da coleção.");
  const items = cleanLines(input.items);
  let collectionId = id;
  if (collectionId) {
    const [c] = await tx.select().from(collections).where(eq(collections.id, collectionId)).for("update");
    if (!c) throw new DomainError("Coleção não encontrada.");
    if (c.status !== "draft") throw new DomainError("Libere a reserva antes de editar a coleção.");
    await tx
      .update(collections)
      .set({ name: input.name.trim(), description: input.description })
      .where(eq(collections.id, collectionId));
    await tx.delete(collectionItems).where(eq(collectionItems.collectionId, collectionId));
  } else {
    const [row] = await tx
      .insert(collections)
      .values({ name: input.name.trim(), description: input.description, createdBy: userId })
      .returning({ id: collections.id });
    collectionId = row.id;
  }
  await tx.insert(collectionItems).values(items.map((i) => ({ ...i, collectionId: collectionId! })));
  return collectionId;
}

/** Soft hold: reserve the collection's demand against simulator availability. */
export async function holdCollection(tx: Tx, id: number): Promise<ApproveResult> {
  await lockStock(tx);
  const [c] = await tx.select().from(collections).where(eq(collections.id, id)).for("update");
  if (!c) throw new DomainError("Coleção não encontrada.");
  if (c.status !== "draft") throw new DomainError("Apenas coleções em simulação podem ser reservadas.");
  const items = await tx.select().from(collectionItems).where(eq(collectionItems.collectionId, id));
  const order = await computeOrder(tx, items);
  const available = availableForSimulation(await getStockSnapshot(tx, { excludeCollectionId: id }));
  const shortages = checkDemand(order.cellTotals, available).filter((x) => x.shortfallG > 0);
  if (shortages.length) return { ok: false, shortages };
  await tx.insert(stockReservations).values(
    [...order.cellTotals].map(([k, grams]) => ({
      sourceType: "collection" as const,
      sourceId: id,
      ...parseCellKey(k),
      grams,
    })),
  );
  await tx.update(collections).set({ status: "held" }).where(eq(collections.id, id));
  return { ok: true };
}

export async function releaseCollection(tx: Tx, id: number, nextStatus: "draft" | "archived" = "draft") {
  await lockStock(tx);
  await tx
    .delete(stockReservations)
    .where(and(eq(stockReservations.sourceType, "collection"), eq(stockReservations.sourceId, id)));
  await tx.update(collections).set({ status: nextStatus }).where(eq(collections.id, id));
}

export async function convertCollectionToOrder(tx: Tx, id: number, userId: string | null) {
  const [c] = await tx.select().from(collections).where(eq(collections.id, id)).for("update");
  if (!c) throw new DomainError("Coleção não encontrada.");
  if (c.status === "converted" || c.status === "archived") throw new DomainError("Coleção já convertida ou arquivada.");
  const items = await tx.select().from(collectionItems).where(eq(collectionItems.collectionId, id));
  const opId = await createOrder(
    tx,
    { client: null, notes: `Gerada a partir da coleção "${c.name}"`, lines: items, collectionId: id },
    userId,
  );
  await releaseCollection(tx, id, "draft");
  await tx.update(collections).set({ status: "converted" }).where(eq(collections.id, id));
  return opId;
}

