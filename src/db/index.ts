import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { attachDatabasePool } from "@vercel/functions";
import * as schema from "./schema";

/** pg treats sslmode=require as verify-full today; say so explicitly to keep that behavior and silence the warning. */
export function normalizeSsl(url: string | undefined) {
  return url?.replace(/sslmode=(require|prefer|verify-ca)\b/, "sslmode=verify-full");
}

const globalForDb = globalThis as unknown as { pgPool?: Pool };

function createPool() {
  const connectionString = normalizeSsl(process.env.DATABASE_URL);
  if (!connectionString) throw new Error("DATABASE_URL não configurada.");
  const pool = new Pool({ connectionString, max: 5, idleTimeoutMillis: 10_000 });
  // On Vercel Fluid compute, close idle clients before the instance suspends.
  attachDatabasePool(pool);
  return pool;
}

export const pool = globalForDb.pgPool ?? createPool();
if (process.env.NODE_ENV !== "production") globalForDb.pgPool = pool;

export const db = drizzle(pool, { schema, casing: "snake_case" });
export type DB = typeof db;
export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];
export type DbOrTx = DB | Tx;
