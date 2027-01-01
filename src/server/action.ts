import "server-only";
import { refresh } from "next/cache";
import { requireUser } from "@/lib/session";
import type { CellCheck } from "@/lib/domain/production";
import { DomainError } from "./stock";

export type ActionResult<T = unknown> =
  | { ok: true; data?: T; message?: string }
  | { ok: false; error: string; shortages?: CellCheck[] };

type User = Awaited<ReturnType<typeof requireUser>>;

function pgCode(e: unknown): string | undefined {
  const err = e as { code?: string; cause?: { code?: string } };
  return err?.code ?? err?.cause?.code;
}

/** Runs a mutation for a signed-in user, maps domain errors, refreshes the UI. */
export async function runAction<T>(fn: (user: User) => Promise<T>, opts: { admin?: boolean } = {}): Promise<ActionResult<T>> {
  const user = await requireUser();
  if (opts.admin && user.role !== "admin") return { ok: false, error: "Apenas administradores podem fazer isso." };
  try {
    const data = await fn(user);
    refresh();
    return { ok: true, data };
  } catch (e) {
    if (e instanceof DomainError) return { ok: false, error: e.message };
    const code = pgCode(e);
    if (code === "23505") return { ok: false, error: "Já existe um registro com esse nome." };
    if (code === "23503") return { ok: false, error: "Registro em uso por outros dados — desative-o em vez de excluir." };
    console.error(e);
    return { ok: false, error: "Erro inesperado. Tente novamente." };
  }
}

export function str(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
}

export function int(fd: FormData, key: string): number {
  const n = Number(str(fd, key));
  return Number.isInteger(n) ? n : NaN;
}
