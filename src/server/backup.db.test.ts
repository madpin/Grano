/**
 * Backup round-trip against a real Postgres (everything rolled back at the end).
 * Run with: pnpm test:db
 */
import { config } from "dotenv";
import { describe, expect, it } from "vitest";

config({ path: ".env.local" });

const enabled = !!process.env.DATABASE_URL && process.env.RUN_DB_TESTS === "1";

class Rollback extends Error {}

describe.skipIf(!enabled)("backup export → restore", () => {
  it("restores exactly what was exported, preserving ids, sequences and the ledger", async () => {
    const { db } = await import("@/db");
    const s = await import("@/db/schema");
    const { exportBackup, restoreBackup } = await import("./backup");
    const { parseBackup } = await import("@/lib/backup-format");
    const { recordIntake, recordGrinding } = await import("./stock");
    const sfx = Math.random().toString(36).slice(2, 8);

    await expect(
      db.transaction(async (tx) => {
        // Make sure there is something of every interesting kind (date, enum, jsonb, bigint).
        const [color] = await tx.insert(s.colors).values({ name: `Bk-${sfx}`, hex: "#123456" }).returning();
        const [gran] = await tx.insert(s.granulometries).values({ name: `BkT-${sfx}`, sortOrder: 99 }).returning();
        const [sup] = await tx.insert(s.suppliers).values({ name: `BkS-${sfx}` }).returning();
        await recordIntake(tx, { supplierId: sup.id, colorId: color.id, weightG: 5000, receivedOn: "2027-01-01" }, null);
        await recordGrinding(
          tx,
          { colorId: color.id, inputG: 4000, performedOn: "2027-01-02", outputs: [{ granulometryId: gran.id, weightG: 3900 }] },
          null,
        );
        await tx.insert(s.productionOrders).values({ code: `BK-${sfx}`, status: "draft", snapshot: { a: [1, { b: "ç" }] } });

        const before = await exportBackup(tx, "teste");
        // Through JSON, as a real file would be.
        const file = parseBackup(JSON.parse(JSON.stringify(before)));
        // An author that doesn't exist in this database is unlinked, not an error.
        const ghost = file.tables.raw_intakes.find((r) => r.lot_code === null && r.weight_g === 5000);
        if (ghost) ghost.created_by = `ghost-${sfx}`;

        // Diverge from the backup, then restore.
        await tx.insert(s.colors).values({ name: `Extra-${sfx}` });
        await tx.delete(s.productionOrders);

        const result = await restoreBackup(tx, file);
        expect(result.counts).toEqual(before.counts);
        expect(result.unlinkedAuthors).toBe(ghost ? 1 : 0);

        const after = await exportBackup(tx, "teste");
        expect(after.tables).toEqual(before.tables);

        // Sequences continue after the restored ids.
        const [next] = await tx.insert(s.colors).values({ name: `Next-${sfx}` }).returning();
        const maxId = Math.max(...before.tables.colors.map((c) => Number(c.id)));
        expect(next.id).toBe(maxId + 1);

        throw new Rollback();
      }),
    ).rejects.toBeInstanceOf(Rollback);
  });
});
