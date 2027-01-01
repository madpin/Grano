/**
 * Backup file format (shared by server and browser — no DB imports here).
 *
 * A backup is a versioned JSON envelope:
 *   - `formatVersion` — shape of the envelope itself. Bump when the envelope changes.
 *   - `schema`        — last Drizzle migration tag the data was exported from. Rows are
 *                       stored exactly as Postgres returns them (snake_case columns), so a
 *                       backup can only be restored into the same schema — or upgraded
 *                       first by a step in `SCHEMA_UPGRADES`.
 *   - `app`           — app name/version that produced the file (informative).
 */
import { z } from "zod";

export const BACKUP_FORMAT = "grano-backup";
export const BACKUP_FORMAT_VERSION = 1;
/** Must equal the last tag in drizzle/meta/_journal.json (enforced by a test). */
export const BACKUP_SCHEMA = "0000_init";

/**
 * Domain tables, in foreign-key order (parents first). Auth tables (user, session,
 * account, verification) are intentionally excluded: restoring never logs anyone out
 * and password hashes never leave the database.
 */
export const BACKUP_TABLES = [
  "colors",
  "granulometries",
  "plate_formats",
  "suppliers",
  "bases",
  "base_components",
  "recipes",
  "recipe_effects",
  "collections",
  "collection_items",
  "production_orders",
  "op_lines",
  "raw_intakes",
  "grinding_runs",
  "grinding_outputs",
  "stock_movements",
  "stock_reservations",
] as const;
export type BackupTable = (typeof BACKUP_TABLES)[number];

/** Tables with a `created_by` → user.id column (nulled on restore when the user doesn't exist). */
export const TABLES_WITH_CREATED_BY: readonly BackupTable[] = [
  "recipes",
  "collections",
  "production_orders",
  "raw_intakes",
  "grinding_runs",
  "stock_movements",
];

export const BACKUP_TABLE_LABELS: Record<BackupTable, string> = {
  colors: "Cores",
  granulometries: "Granulometrias",
  plate_formats: "Formatos de placa",
  suppliers: "Fornecedores",
  bases: "Bases",
  base_components: "Componentes de bases",
  recipes: "Receitas",
  recipe_effects: "Cores de efeito",
  collections: "Coleções",
  collection_items: "Itens de coleções",
  production_orders: "Ordens de produção",
  op_lines: "Itens de OPs",
  raw_intakes: "Entradas de resíduos",
  grinding_runs: "Moagens",
  grinding_outputs: "Saídas de moagem",
  stock_movements: "Lançamentos de estoque",
  stock_reservations: "Reservas de estoque",
};

export type Row = Record<string, unknown>;
export type BackupTables = Record<BackupTable, Row[]>;

export interface Backup {
  format: typeof BACKUP_FORMAT;
  formatVersion: number;
  schema: string;
  app: { name: string; version: string };
  exportedAt: string;
  exportedBy: string | null;
  counts: Record<BackupTable, number>;
  tables: BackupTables;
}

const rowSchema = z.record(z.string(), z.unknown()).refine((r) => Number.isInteger(r.id), { message: "linha sem id" });

const envelopeSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  formatVersion: z.number().int().positive(),
  schema: z.string(),
  app: z.object({ name: z.string(), version: z.string() }),
  exportedAt: z.string(),
  exportedBy: z.string().nullable().optional(),
  tables: z.record(z.string(), z.array(rowSchema)),
});

export class BackupFormatError extends Error {}

/**
 * Upgrades a backup's rows from an older schema to the next one. When a migration is
 * added, add a step keyed by the *previous* tag that reshapes the rows, e.g.:
 *   "0000_init": (t) => ({ next: "0001_add_x", tables: { ...t, colors: t.colors.map(...) } })
 */
const SCHEMA_UPGRADES: Record<string, (t: BackupTables) => { next: string; tables: BackupTables }> = {};

export function countRows(tables: BackupTables): Record<BackupTable, number> {
  return Object.fromEntries(BACKUP_TABLES.map((t) => [t, tables[t].length])) as Record<BackupTable, number>;
}

/** Validates a parsed JSON value and upgrades it to the current schema. Throws BackupFormatError (pt-BR). */
export function parseBackup(value: unknown): Backup {
  if (!value || typeof value !== "object" || (value as { format?: unknown }).format !== BACKUP_FORMAT) {
    throw new BackupFormatError("Este arquivo não é um backup do Grano.");
  }
  const parsed = envelopeSchema.safeParse(value);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new BackupFormatError(`Backup inválido: ${issue.path.join(".") || "arquivo"} — ${issue.message}.`);
  }
  const env = parsed.data;
  if (env.formatVersion > BACKUP_FORMAT_VERSION) {
    throw new BackupFormatError(
      `Este backup usa o formato v${env.formatVersion}, mais novo que o suportado (v${BACKUP_FORMAT_VERSION}). Atualize o sistema antes de restaurar.`,
    );
  }
  for (const t of BACKUP_TABLES) {
    if (!Array.isArray(env.tables[t])) throw new BackupFormatError(`Backup incompleto: tabela "${t}" ausente.`);
  }
  let tables = Object.fromEntries(BACKUP_TABLES.map((t) => [t, env.tables[t]])) as BackupTables;
  let schema = env.schema;
  const seen = new Set<string>();
  while (schema !== BACKUP_SCHEMA) {
    const step = SCHEMA_UPGRADES[schema];
    if (!step || seen.has(schema)) {
      throw new BackupFormatError(
        `Este backup foi gerado com a versão de banco "${schema}", incompatível com a atual ("${BACKUP_SCHEMA}").`,
      );
    }
    seen.add(schema);
    ({ next: schema, tables } = step(tables));
  }
  return {
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_FORMAT_VERSION,
    schema,
    app: env.app,
    exportedAt: env.exportedAt,
    exportedBy: env.exportedBy ?? null,
    counts: countRows(tables),
    tables,
  };
}

export function backupFileName(exportedAt: string, gzip: boolean) {
  const stamp = exportedAt.slice(0, 16).replace("T", "_").replace(":", "h");
  return `grano-backup-v${BACKUP_FORMAT_VERSION}-${stamp}.json${gzip ? ".gz" : ""}`;
}
