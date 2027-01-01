import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { getTableName, isTable } from "drizzle-orm";
import {
  BACKUP_FORMAT,
  BACKUP_FORMAT_VERSION,
  BACKUP_SCHEMA,
  BACKUP_TABLES,
  BackupFormatError,
  backupFileName,
  parseBackup,
} from "./backup-format";

const empty = () => Object.fromEntries(BACKUP_TABLES.map((t) => [t, [] as unknown[]]));
const envelope = (over: Record<string, unknown> = {}) => ({
  format: BACKUP_FORMAT,
  formatVersion: BACKUP_FORMAT_VERSION,
  schema: BACKUP_SCHEMA,
  app: { name: "grano", version: "0.1.0" },
  exportedAt: "2027-01-01T12:00:00.000Z",
  exportedBy: "Admin",
  tables: empty(),
  ...over,
});

describe("backup format", () => {
  it("schema tag matches the last Drizzle migration (bump it + add an upgrade step when migrating)", () => {
    const journal = JSON.parse(readFileSync(path.resolve("drizzle/meta/_journal.json"), "utf8"));
    expect(BACKUP_SCHEMA).toBe(journal.entries.at(-1).tag);
  });

  it("covers every non-auth table in the schema", () => {
    const auth = new Set(["user", "session", "account", "verification"]);
    const all = Object.values(schema)
      .filter((v) => isTable(v))
      .map((t) => getTableName(t as never))
      .filter((n) => !auth.has(n));
    expect([...BACKUP_TABLES].sort()).toEqual(all.sort());
  });

  it("parses a valid envelope and recomputes counts", () => {
    const tables = empty();
    tables.colors = [{ id: 1, name: "Azul" }, { id: 2, name: "Cristal" }];
    const b = parseBackup(envelope({ tables, counts: { colors: 999 } }));
    expect(b.counts.colors).toBe(2);
    expect(b.counts.stock_movements).toBe(0);
  });

  it("rejects non-backups, newer formats, unknown schemas, missing tables and rows without id", () => {
    expect(() => parseBackup({ foo: 1 })).toThrow(/não é um backup/);
    expect(() => parseBackup(envelope({ formatVersion: BACKUP_FORMAT_VERSION + 1 }))).toThrow(/mais novo/);
    expect(() => parseBackup(envelope({ schema: "9999_future" }))).toThrow(/incompatível/);
    const missing = empty();
    delete missing.stock_movements;
    expect(() => parseBackup(envelope({ tables: missing }))).toThrow(/stock_movements/);
    const noId = empty();
    noId.colors = [{ name: "x" }];
    expect(() => parseBackup(envelope({ tables: noId }))).toThrow(BackupFormatError);
  });

  it("names files with version and timestamp", () => {
    expect(backupFileName("2027-01-01T12:34:56.000Z", true)).toBe(`grano-backup-v${BACKUP_FORMAT_VERSION}-2027-01-01_12h34.json.gz`);
  });
});
