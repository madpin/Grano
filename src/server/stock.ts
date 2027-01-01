import { and, eq, isNull, sql } from "drizzle-orm";
import type { DbOrTx, Tx } from "@/db";
import {
  grindingOutputs,
  grindingRuns,
  rawIntakes,
  stockMovements,
  stockReservations,
} from "@/db/schema";
import { cellKey, type Availability, type CellKey } from "@/lib/domain/types";

export class DomainError extends Error {}

/**
 * Serializes every stock-mutating transaction. With a handful of users this
 * is simpler and safer than fine-grained row locks.
 */
export async function lockStock(tx: Tx) {
  await tx.execute(sql`select pg_advisory_xact_lock(7331001)`);
}

export interface StockSnapshot {
  /** Ground stock per cell (Σ ledger). */
  physical: Map<CellKey, number>;
  /** Raw (unground) stock per color. */
  raw: Map<number, number>;
  /** Reserved by approved production orders. */
  reservedOp: Map<CellKey, number>;
  /** Soft holds by collections. */
  heldCollections: Map<CellKey, number>;
}

export async function getStockSnapshot(db: DbOrTx, opts: { excludeCollectionId?: number } = {}): Promise<StockSnapshot> {
  const balances = await db
    .select({
      colorId: stockMovements.colorId,
      granulometryId: stockMovements.granulometryId,
      grams: sql<number>`coalesce(sum(${stockMovements.deltaG}), 0)::int`,
    })
    .from(stockMovements)
    .groupBy(stockMovements.colorId, stockMovements.granulometryId);

  const reservations = await db
    .select({
      sourceType: stockReservations.sourceType,
      colorId: stockReservations.colorId,
      granulometryId: stockReservations.granulometryId,
      grams: sql<number>`coalesce(sum(${stockReservations.grams}), 0)::int`,
    })
    .from(stockReservations)
    .where(
      opts.excludeCollectionId
        ? sql`not (${stockReservations.sourceType} = 'collection' and ${stockReservations.sourceId} = ${opts.excludeCollectionId})`
        : undefined,
    )
    .groupBy(stockReservations.sourceType, stockReservations.colorId, stockReservations.granulometryId);

  const physical = new Map<CellKey, number>();
  const raw = new Map<number, number>();
  for (const b of balances) {
    if (b.granulometryId === null) raw.set(b.colorId, b.grams);
    else physical.set(cellKey({ colorId: b.colorId, granulometryId: b.granulometryId }), b.grams);
  }
  const reservedOp = new Map<CellKey, number>();
  const heldCollections = new Map<CellKey, number>();
  for (const r of reservations) {
    const target = r.sourceType === "op" ? reservedOp : heldCollections;
    const k = cellKey(r);
    target.set(k, (target.get(k) ?? 0) + r.grams);
  }
  return { physical, raw, reservedOp, heldCollections };
}

/** Stock a production order may use: physical − OP reservations. */
export function availableForOrders(s: StockSnapshot): Availability {
  const out: Availability = new Map();
  for (const [k, g] of s.physical) out.set(k, g - (s.reservedOp.get(k) ?? 0));
  return out;
}

/** Stock the simulator shows: physical − OP reservations − collection holds. */
export function availableForSimulation(s: StockSnapshot): Availability {
  const out: Availability = new Map();
  for (const [k, g] of s.physical) {
    out.set(k, g - (s.reservedOp.get(k) ?? 0) - (s.heldCollections.get(k) ?? 0));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Mutations (call inside a transaction)
// ---------------------------------------------------------------------------

export interface IntakeInput {
  supplierId: number;
  colorId: number;
  weightG: number;
  receivedOn: string;
  lotCode?: string | null;
  notes?: string | null;
}

export async function recordIntake(tx: Tx, input: IntakeInput, userId: string | null) {
  if (!Number.isInteger(input.weightG) || input.weightG <= 0) throw new DomainError("Peso inválido.");
  await lockStock(tx);
  const [row] = await tx
    .insert(rawIntakes)
    .values({ ...input, createdBy: userId })
    .returning({ id: rawIntakes.id });
  await tx.insert(stockMovements).values({
    kind: "raw_intake",
    colorId: input.colorId,
    granulometryId: null,
    deltaG: input.weightG,
    refType: "raw_intake",
    refId: row.id,
    createdBy: userId,
  });
  return row.id;
}

export async function deleteIntake(tx: Tx, intakeId: number) {
  await lockStock(tx);
  const [intake] = await tx.select().from(rawIntakes).where(eq(rawIntakes.id, intakeId));
  if (!intake) throw new DomainError("Entrada não encontrada.");
  const raw = await rawBalance(tx, intake.colorId);
  if (raw < intake.weightG) {
    throw new DomainError("Não é possível excluir: parte deste material já foi moída.");
  }
  await tx
    .delete(stockMovements)
    .where(and(eq(stockMovements.refType, "raw_intake"), eq(stockMovements.refId, intakeId)));
  await tx.delete(rawIntakes).where(eq(rawIntakes.id, intakeId));
}

async function rawBalance(tx: DbOrTx, colorId: number) {
  const [r] = await tx
    .select({ g: sql<number>`coalesce(sum(${stockMovements.deltaG}), 0)::int` })
    .from(stockMovements)
    .where(and(eq(stockMovements.colorId, colorId), isNull(stockMovements.granulometryId)));
  return r?.g ?? 0;
}

async function cellBalance(tx: DbOrTx, colorId: number, granulometryId: number) {
  const [r] = await tx
    .select({ g: sql<number>`coalesce(sum(${stockMovements.deltaG}), 0)::int` })
    .from(stockMovements)
    .where(and(eq(stockMovements.colorId, colorId), eq(stockMovements.granulometryId, granulometryId)));
  return r?.g ?? 0;
}

async function cellReservedByOrders(tx: DbOrTx, colorId: number, granulometryId: number) {
  const [r] = await tx
    .select({ g: sql<number>`coalesce(sum(${stockReservations.grams}), 0)::int` })
    .from(stockReservations)
    .where(
      and(
        eq(stockReservations.sourceType, "op"),
        eq(stockReservations.colorId, colorId),
        eq(stockReservations.granulometryId, granulometryId),
      ),
    );
  return r?.g ?? 0;
}

export interface GrindingInput {
  colorId: number;
  inputG: number;
  performedOn: string;
  notes?: string | null;
  outputs: { granulometryId: number; weightG: number }[];
}

export async function recordGrinding(tx: Tx, input: GrindingInput, userId: string | null) {
  const outputs = input.outputs.filter((o) => o.weightG > 0);
  if (!Number.isInteger(input.inputG) || input.inputG <= 0) throw new DomainError("Peso de entrada inválido.");
  if (outputs.length === 0) throw new DomainError("Informe a produção de pelo menos uma granulometria.");
  if (outputs.some((o) => !Number.isInteger(o.weightG))) throw new DomainError("Pesos de saída inválidos.");
  const totalOut = outputs.reduce((a, o) => a + o.weightG, 0);
  if (totalOut > input.inputG) {
    throw new DomainError("A soma das saídas não pode ser maior que o material de entrada.");
  }
  if (new Set(outputs.map((o) => o.granulometryId)).size !== outputs.length) {
    throw new DomainError("Granulometria repetida nas saídas.");
  }

  await lockStock(tx);
  const raw = await rawBalance(tx, input.colorId);
  if (raw < input.inputG) {
    throw new DomainError(`Estoque bruto insuficiente para esta cor (disponível: ${(raw / 1000).toLocaleString("pt-BR")} kg).`);
  }

  const [run] = await tx
    .insert(grindingRuns)
    .values({
      colorId: input.colorId,
      inputG: input.inputG,
      performedOn: input.performedOn,
      notes: input.notes,
      createdBy: userId,
    })
    .returning({ id: grindingRuns.id });

  await tx.insert(grindingOutputs).values(outputs.map((o) => ({ runId: run.id, ...o })));
  await tx.insert(stockMovements).values([
    {
      kind: "grind_raw_out" as const,
      colorId: input.colorId,
      granulometryId: null,
      deltaG: -input.inputG,
      refType: "grinding_run",
      refId: run.id,
      createdBy: userId,
    },
    ...outputs.map((o) => ({
      kind: "grind_output" as const,
      colorId: input.colorId,
      granulometryId: o.granulometryId,
      deltaG: o.weightG,
      refType: "grinding_run",
      refId: run.id,
      createdBy: userId,
    })),
  ]);
  return run.id;
}

export interface AdjustmentInput {
  colorId: number;
  /** null = raw stock. */
  granulometryId: number | null;
  deltaG: number;
  note: string;
}

export async function adjustStock(tx: Tx, input: AdjustmentInput, userId: string | null) {
  if (!Number.isInteger(input.deltaG) || input.deltaG === 0) throw new DomainError("Informe um ajuste diferente de zero.");
  if (!input.note.trim()) throw new DomainError("Informe o motivo do ajuste.");
  await lockStock(tx);
  if (input.granulometryId === null) {
    const raw = await rawBalance(tx, input.colorId);
    if (raw + input.deltaG < 0) throw new DomainError("O ajuste deixaria o estoque bruto negativo.");
  } else {
    const bal = await cellBalance(tx, input.colorId, input.granulometryId);
    const reserved = await cellReservedByOrders(tx, input.colorId, input.granulometryId);
    if (bal + input.deltaG < reserved) {
      throw new DomainError(
        `O ajuste deixaria o estoque abaixo do reservado por OPs aprovadas (${(reserved / 1000).toLocaleString("pt-BR")} kg).`,
      );
    }
  }
  await tx.insert(stockMovements).values({
    kind: "adjustment",
    colorId: input.colorId,
    granulometryId: input.granulometryId,
    deltaG: input.deltaG,
    refType: "adjustment",
    note: input.note.trim(),
    createdBy: userId,
  });
}


/** Soft holds per collection: { collectionId: { cellKey: grams } }. */
export async function getCollectionHolds(db: DbOrTx): Promise<Record<number, Record<string, number>>> {
  const rows = await db
    .select()
    .from(stockReservations)
    .where(eq(stockReservations.sourceType, "collection"));
  const out: Record<number, Record<string, number>> = {};
  for (const r of rows) {
    const m = (out[r.sourceId] ??= {});
    const k = cellKey(r);
    m[k] = (m[k] ?? 0) + r.grams;
  }
  return out;
}
