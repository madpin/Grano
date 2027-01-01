import "server-only";
import { and, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  collectionItems,
  collections,
  grindingOutputs,
  grindingRuns,
  opLines,
  productionOrders,
  rawIntakes,
  stockMovements,
  user,
} from "@/db/schema";

export async function listIntakes(limit = 100) {
  return db
    .select({
      id: rawIntakes.id,
      supplierId: rawIntakes.supplierId,
      colorId: rawIntakes.colorId,
      weightG: rawIntakes.weightG,
      receivedOn: rawIntakes.receivedOn,
      lotCode: rawIntakes.lotCode,
      notes: rawIntakes.notes,
      createdAt: rawIntakes.createdAt,
      userName: user.name,
    })
    .from(rawIntakes)
    .leftJoin(user, eq(user.id, rawIntakes.createdBy))
    .orderBy(desc(rawIntakes.receivedOn), desc(rawIntakes.id))
    .limit(limit);
}

export async function listGrindingRuns(limit = 100) {
  const runs = await db
    .select({
      id: grindingRuns.id,
      colorId: grindingRuns.colorId,
      inputG: grindingRuns.inputG,
      performedOn: grindingRuns.performedOn,
      notes: grindingRuns.notes,
      userName: user.name,
    })
    .from(grindingRuns)
    .leftJoin(user, eq(user.id, grindingRuns.createdBy))
    .orderBy(desc(grindingRuns.performedOn), desc(grindingRuns.id))
    .limit(limit);
  const outputs = runs.length
    ? await db.select().from(grindingOutputs).where(inArray(grindingOutputs.runId, runs.map((r) => r.id)))
    : [];
  return runs.map((r) => {
    const outs = outputs.filter((o) => o.runId === r.id);
    const outG = outs.reduce((a, o) => a + o.weightG, 0);
    return { ...r, outputs: outs, outputG: outG, lossG: r.inputG - outG };
  });
}

export async function listMovements(limit = 50) {
  return db
    .select({
      id: stockMovements.id,
      kind: stockMovements.kind,
      colorId: stockMovements.colorId,
      granulometryId: stockMovements.granulometryId,
      deltaG: stockMovements.deltaG,
      refType: stockMovements.refType,
      refId: stockMovements.refId,
      note: stockMovements.note,
      createdAt: stockMovements.createdAt,
      userName: user.name,
    })
    .from(stockMovements)
    .leftJoin(user, eq(user.id, stockMovements.createdBy))
    .orderBy(desc(stockMovements.id))
    .limit(limit);
}

export async function listOrders() {
  const orders = await db.select().from(productionOrders).orderBy(desc(productionOrders.id));
  const lines = orders.length
    ? await db.select().from(opLines).where(inArray(opLines.opId, orders.map((o) => o.id)))
    : [];
  return orders.map((o) => ({ ...o, lines: lines.filter((l) => l.opId === o.id) }));
}

export async function getOrder(id: number) {
  const [op] = await db
    .select({ op: productionOrders, userName: user.name })
    .from(productionOrders)
    .leftJoin(user, eq(user.id, productionOrders.createdBy))
    .where(eq(productionOrders.id, id));
  if (!op) return null;
  const lines = await db.select().from(opLines).where(eq(opLines.opId, id)).orderBy(opLines.id);
  let collectionName: string | null = null;
  if (op.op.collectionId) {
    const [c] = await db.select({ name: collections.name }).from(collections).where(eq(collections.id, op.op.collectionId));
    collectionName = c?.name ?? null;
  }
  return { ...op.op, createdByName: op.userName, lines, collectionName };
}

export async function listCollections() {
  const cols = await db.select().from(collections).orderBy(desc(collections.updatedAt));
  const items = cols.length
    ? await db.select().from(collectionItems).where(inArray(collectionItems.collectionId, cols.map((c) => c.id)))
    : [];
  return cols.map((c) => ({
    ...c,
    items: items.filter((i) => i.collectionId === c.id).map((i) => ({ recipeId: i.recipeId, qty: i.qty })),
  }));
}

// ---------------------------------------------------------------------------
// ESG
// ---------------------------------------------------------------------------

export interface Period {
  from?: string;
  to?: string;
}

function between(col: Parameters<typeof gte>[0], p: Period) {
  return and(p.from ? gte(col, p.from) : undefined, p.to ? lte(col, p.to) : undefined);
}

function betweenTs(col: typeof stockMovements.createdAt, p: Period) {
  return and(
    p.from ? sql`${col} >= ${p.from}::date` : undefined,
    p.to ? sql`${col} < (${p.to}::date + interval '1 day')` : undefined,
  );
}

export async function esgReport(p: Period) {
  const intakeBySupplier = await db
    .select({
      supplierId: rawIntakes.supplierId,
      colorId: rawIntakes.colorId,
      grams: sql<number>`sum(${rawIntakes.weightG})::int`,
      count: sql<number>`count(*)::int`,
    })
    .from(rawIntakes)
    .where(between(rawIntakes.receivedOn, p))
    .groupBy(rawIntakes.supplierId, rawIntakes.colorId);

  const grinding = await db
    .select({
      inputG: sql<number>`coalesce(sum(${grindingRuns.inputG}), 0)::int`,
      runs: sql<number>`count(*)::int`,
    })
    .from(grindingRuns)
    .where(between(grindingRuns.performedOn, p));
  const grindingOut = await db
    .select({ outputG: sql<number>`coalesce(sum(${grindingOutputs.weightG}), 0)::int` })
    .from(grindingOutputs)
    .innerJoin(grindingRuns, eq(grindingRuns.id, grindingOutputs.runId))
    .where(between(grindingRuns.performedOn, p));

  const consumption = await db
    .select({
      opId: productionOrders.id,
      code: productionOrders.code,
      client: productionOrders.client,
      collectionId: productionOrders.collectionId,
      collectionName: collections.name,
      plates: productionOrders.totalPlates,
      grams: sql<number>`(-sum(${stockMovements.deltaG}))::int`,
      completedAt: productionOrders.completedAt,
    })
    .from(stockMovements)
    .innerJoin(productionOrders, eq(productionOrders.id, stockMovements.refId))
    .leftJoin(collections, eq(collections.id, productionOrders.collectionId))
    .where(and(eq(stockMovements.kind, "op_consume"), betweenTs(stockMovements.createdAt, p)))
    .groupBy(productionOrders.id, collections.name)
    .orderBy(desc(productionOrders.completedAt));

  return {
    intakeBySupplier,
    grinding: { inputG: grinding[0]?.inputG ?? 0, runs: grinding[0]?.runs ?? 0, outputG: grindingOut[0]?.outputG ?? 0 },
    consumption,
  };
}
