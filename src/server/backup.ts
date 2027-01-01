import { sql } from "drizzle-orm";
import type { DbOrTx } from "@/db";
import {
  BACKUP_FORMAT,
  BACKUP_FORMAT_VERSION,
  BACKUP_SCHEMA,
  BACKUP_TABLES,
  TABLES_WITH_CREATED_BY,
  countRows,
  type Backup,
  type BackupTables,
} from "@/lib/backup-format";
import pkg from "../../package.json";
import { lockStock } from "./stock";

/**
 * Serialization is done by Postgres itself (json_agg / json_populate_recordset), so enums,
 * jsonb, dates and timestamps round-trip exactly and IDs are preserved — stock_movements.ref_id
 * and stock_reservations.source_id point at other tables without a foreign key.
 */
export async function exportBackup(db: DbOrTx, exportedBy: string | null): Promise<Backup> {
  const tables = {} as BackupTables;
  for (const t of BACKUP_TABLES) {
    const res = await db.execute<{ rows: BackupTables[typeof t] }>(
      sql`select coalesce(json_agg(x order by x.id), '[]'::json) as rows from ${sql.identifier(t)} x`,
    );
    tables[t] = res.rows[0].rows;
  }
  return {
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_FORMAT_VERSION,
    schema: BACKUP_SCHEMA,
    app: { name: pkg.name, version: pkg.version },
    exportedAt: new Date().toISOString(),
    exportedBy,
    counts: countRows(tables),
    tables,
  };
}

export async function currentCounts(db: DbOrTx) {
  const parts = BACKUP_TABLES.map((t) => sql`select ${t} as t, count(*)::int as n from ${sql.identifier(t)}`);
  const res = await db.execute<{ t: string; n: number }>(sql.join(parts, sql` union all `));
  return Object.fromEntries(res.rows.map((r) => [r.t, r.n])) as Record<(typeof BACKUP_TABLES)[number], number>;
}

export interface RestoreResult {
  counts: Record<(typeof BACKUP_TABLES)[number], number>;
  /** Rows whose created_by pointed at a user that doesn't exist here (set to null). */
  unlinkedAuthors: number;
}

/**
 * Replaces ALL domain data with the backup's, atomically. Users/sessions are untouched.
 * `backup` must come from parseBackup (validated and upgraded to the current schema).
 */
export async function restoreBackup(db: DbOrTx, backup: Backup): Promise<RestoreResult> {
  return db.transaction(async (tx) => {
    await lockStock(tx);
    const users = await tx.execute<{ id: string }>(sql`select id from "user"`);
    const userIds = new Set(users.rows.map((u) => u.id));
    let unlinkedAuthors = 0;

    const list = sql.join(
      BACKUP_TABLES.map((t) => sql.identifier(t)),
      sql`, `,
    );
    await tx.execute(sql`truncate ${list} restart identity cascade`);

    for (const t of BACKUP_TABLES) {
      let rows = backup.tables[t];
      if (TABLES_WITH_CREATED_BY.includes(t)) {
        rows = rows.map((r) => {
          if (r.created_by == null || userIds.has(String(r.created_by))) return r;
          unlinkedAuthors++;
          return { ...r, created_by: null };
        });
      }
      const id = sql.identifier(t);
      // Insert in chunks to keep each statement's parameter reasonably sized.
      for (let i = 0; i < rows.length; i += 2000) {
        const chunk = JSON.stringify(rows.slice(i, i + 2000));
        await tx.execute(
          sql`insert into ${id} overriding system value select * from json_populate_recordset(null::${id}, ${chunk}::json)`,
        );
      }
      await tx.execute(
        sql`select setval(pg_get_serial_sequence(${`"${t}"`}, 'id'), coalesce((select max(id) from ${id}), 0) + 1, false)`,
      );
    }
    return { counts: await currentCounts(tx), unlinkedAuthors };
  });
}
