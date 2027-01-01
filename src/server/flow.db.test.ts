/**
 * End-to-end stock flow against a real Postgres (rolled back at the end).
 * Run with: pnpm test:db   (needs DATABASE_URL, e.g. the docker-compose DB)
 */
import { config } from "dotenv";
import { describe, expect, it } from "vitest";

config({ path: ".env.local" });

const enabled = !!process.env.DATABASE_URL && process.env.RUN_DB_TESTS === "1";

class Rollback extends Error {}

describe.skipIf(!enabled)("stock flow (§4 example)", () => {
  it("intake → grinding → approve (reserve) → complete (consume), with holds and shortages", async () => {
    const { db } = await import("@/db");
    const s = await import("@/db/schema");
    const stock = await import("./stock");
    const catalog = await import("./catalog");
    const orders = await import("./orders");
    const { cellKey } = await import("@/lib/domain/types");
    const sfx = Math.random().toString(36).slice(2, 8);

    await expect(
      db.transaction(async (tx) => {
        const mk = async (name: string) =>
          (await tx.insert(s.colors).values({ name: `${name}-${sfx}` }).returning())[0].id;
        const ids: number[] = [];
        for (const n of ["Cristal", "Azul", "Laranja", "Branco", "Preto", "Dourado"]) ids.push(await mk(n));
        const [CRISTAL, AZUL, LARANJA, BRANCO, PRETO, DOURADO] = ids;
        const grans = await tx
          .insert(s.granulometries)
          .values([1, 2, 3, 4, 5].map((i) => ({ name: `T${i}-${sfx}`, sortOrder: i })))
          .returning();
        const [T1, T2, T3, T4, T5] = grans.map((g) => g.id);
        const [fmt] = await tx.insert(s.plateFormats).values({ name: `F-${sfx}`, widthMm: 230, heightMm: 230, weightG: 500 }).returning();
        const [sup] = await tx.insert(s.suppliers).values({ name: `S-${sfx}` }).returning();

        // Intake + grinding: exactly enough for the §4 OP, plus a bit of Cristal.
        const day = "2027-01-01";
        const intakeAndGrind = async (colorId: number, granId: number, grams: number) => {
          await stock.recordIntake(tx, { supplierId: sup.id, colorId, weightG: grams + 100, receivedOn: day }, null);
          await stock.recordGrinding(
            tx,
            { colorId, inputG: grams + 100, performedOn: day, outputs: [{ granulometryId: granId, weightG: grams }] },
            null,
          );
        };
        await intakeAndGrind(CRISTAL, T4, 5600 + 280); // +1 plate worth of Cristal
        await intakeAndGrind(AZUL, T4, 2400);
        await intakeAndGrind(LARANJA, T3, 600);
        await intakeAndGrind(BRANCO, T1, 400);
        await intakeAndGrind(PRETO, T5, 800);
        await intakeAndGrind(DOURADO, T2, 200);

        // Grinding more than raw stock fails.
        await expect(
          stock.recordGrinding(tx, { colorId: AZUL, inputG: 1000, performedOn: day, outputs: [{ granulometryId: T4, weightG: 900 }] }, null),
        ).rejects.toThrow(/insuficiente/);

        const baseId = await catalog.saveBase(tx, null, {
          name: `Oceano-${sfx}`,
          components: [
            { colorId: CRISTAL, granulometryId: T4, pctBp: 7000 },
            { colorId: AZUL, granulometryId: T4, pctBp: 3000 },
          ],
        });
        const coral = await catalog.saveRecipe(
          tx,
          null,
          {
            name: `Coral-${sfx}`,
            plateFormatId: fmt.id,
            baseId,
            basePctBp: 8000,
            status: "active",
            effects: [
              { colorId: LARANJA, granulometryId: T3, pctBp: 1200 },
              { colorId: BRANCO, granulometryId: T1, pctBp: 800 },
            ],
          },
          null,
        );
        const abismo = await catalog.saveRecipe(
          tx,
          null,
          {
            name: `Abismo-${sfx}`,
            plateFormatId: fmt.id,
            baseId,
            basePctBp: 8000,
            status: "active",
            effects: [
              { colorId: PRETO, granulometryId: T5, pctBp: 1600 },
              { colorId: DOURADO, granulometryId: T2, pctBp: 400 },
            ],
          },
          null,
        );

        // A collection holding Coral ×1 blocks simulations but not OPs.
        const colId = await orders.saveCollection(tx, null, { name: `Col-${sfx}`, items: [{ recipeId: coral, qty: 1 }] }, null);
        expect((await orders.holdCollection(tx, colId)).ok).toBe(true);
        let snap = await stock.getStockSnapshot(tx);
        expect(snap.heldCollections.get(cellKey({ colorId: LARANJA, granulometryId: T3 }))).toBe(60);

        // OP from §4: 10 Coral + 10 Abismo.
        const opId = await orders.createOrder(tx, { client: "Cliente X", lines: [{ recipeId: coral, qty: 10 }, { recipeId: abismo, qty: 10 }] }, null);
        const approved = await orders.approveOrder(tx, opId);
        expect(approved.ok).toBe(true);

        snap = await stock.getStockSnapshot(tx);
        const reserved = [...snap.reservedOp.values()].reduce((a, b) => a + b, 0);
        expect(reserved).toBe(10000);
        expect(snap.reservedOp.get(cellKey({ colorId: CRISTAL, granulometryId: T4 }))).toBe(5600);
        expect(snap.reservedOp.get(cellKey({ colorId: AZUL, granulometryId: T4 }))).toBe(2400);
        const avail = stock.availableForOrders(snap);
        expect(avail.get(cellKey({ colorId: CRISTAL, granulometryId: T4 }))).toBe(280);
        expect(avail.get(cellKey({ colorId: LARANJA, granulometryId: T3 }))).toBe(0);

        const [op] = await tx.select().from(s.productionOrders).where((await import("drizzle-orm")).eq(s.productionOrders.id, opId));
        const snapJson = op.snapshot as { premixes: { totalG: number }[] };
        expect(op.code).toBe(`OP-${String(opId).padStart(4, "0")}`);
        expect(snapJson.premixes[0].totalG).toBe(8000);

        // A second OP can't be approved: stock is reserved.
        const op2 = await orders.createOrder(tx, { lines: [{ recipeId: coral, qty: 1 }] }, null);
        const r2 = await orders.approveOrder(tx, op2);
        expect(r2.ok).toBe(false);

        // Adjusting below the reserved amount is refused.
        await expect(
          stock.adjustStock(tx, { colorId: AZUL, granulometryId: T4, deltaG: -1, note: "teste" }, null),
        ).rejects.toThrow(/reservado/);

        // Complete → ledger consumption, reservations gone.
        await orders.completeOrder(tx, opId, null);
        snap = await stock.getStockSnapshot(tx);
        expect([...snap.reservedOp.values()].reduce((a, b) => a + b, 0)).toBe(0);
        expect(snap.physical.get(cellKey({ colorId: CRISTAL, granulometryId: T4 }))).toBe(280);
        expect(snap.physical.get(cellKey({ colorId: AZUL, granulometryId: T4 }))).toBe(0);

        // Cancel releases; converting a collection creates a draft OP and releases the hold.
        await orders.cancelOrder(tx, op2);
        const newOp = await orders.convertCollectionToOrder(tx, colId, null);
        expect(newOp).toBeGreaterThan(0);
        snap = await stock.getStockSnapshot(tx);
        expect(snap.heldCollections.size).toBe(0);

        throw new Rollback();
      }),
    ).rejects.toBeInstanceOf(Rollback);
  });
});
