"use server";

import { eq, ne } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/db";
import { colors, granulometries, plateFormats, suppliers } from "@/db/schema";
import { auth } from "@/lib/auth";
import { int, runAction, str } from "@/server/action";
import { DomainError } from "@/server/stock";

const idOf = (fd: FormData) => (str(fd, "id") ? int(fd, "id") : null);
const bool = (fd: FormData, k: string) => fd.get(k) === "on" || fd.get(k) === "true";

export async function saveColor(fd: FormData) {
  return runAction(async () => {
    const name = str(fd, "name");
    if (!name) throw new DomainError("Informe o nome da cor.");
    const hex = /^#[0-9a-fA-F]{6}$/.test(str(fd, "hex")) ? str(fd, "hex") : "#cccccc";
    const id = idOf(fd);
    if (id) await db.update(colors).set({ name, hex, active: bool(fd, "active") }).where(eq(colors.id, id));
    else await db.insert(colors).values({ name, hex });
  });
}

export async function saveGranulometry(fd: FormData) {
  return runAction(async () => {
    const name = str(fd, "name");
    if (!name) throw new DomainError("Informe o nome da granulometria.");
    const sortOrder = Number.isInteger(int(fd, "sortOrder")) ? int(fd, "sortOrder") : 0;
    const values = { name, sieve: str(fd, "sieve") || null, sortOrder };
    const id = idOf(fd);
    if (id) await db.update(granulometries).set({ ...values, active: bool(fd, "active") }).where(eq(granulometries.id, id));
    else await db.insert(granulometries).values(values);
  });
}

export async function saveFormat(fd: FormData) {
  return runAction(async () => {
    const name = str(fd, "name");
    const widthMm = int(fd, "widthMm");
    const heightMm = int(fd, "heightMm");
    const weightG = int(fd, "weightG");
    if (!name) throw new DomainError("Informe o nome do formato.");
    if (![widthMm, heightMm, weightG].every((n) => Number.isInteger(n) && n > 0)) {
      throw new DomainError("Dimensões e peso devem ser números inteiros positivos.");
    }
    const isDefault = bool(fd, "isDefault");
    const id = idOf(fd);
    await db.transaction(async (tx) => {
      let rowId = id;
      if (id) {
        await tx
          .update(plateFormats)
          .set({ name, widthMm, heightMm, weightG, isDefault, active: bool(fd, "active") })
          .where(eq(plateFormats.id, id));
      } else {
        const [r] = await tx.insert(plateFormats).values({ name, widthMm, heightMm, weightG, isDefault }).returning();
        rowId = r.id;
      }
      if (isDefault) await tx.update(plateFormats).set({ isDefault: false }).where(ne(plateFormats.id, rowId!));
    });
  });
}

export async function saveSupplier(fd: FormData) {
  return runAction(async () => {
    const name = str(fd, "name");
    if (!name) throw new DomainError("Informe o nome do fornecedor.");
    const values = { name, contact: str(fd, "contact") || null, notes: str(fd, "notes") || null };
    const id = idOf(fd);
    if (id) await db.update(suppliers).set({ ...values, active: bool(fd, "active") }).where(eq(suppliers.id, id));
    else await db.insert(suppliers).values(values);
  });
}

// ---------------------------------------------------------------------------
// Users (admin only) — via better-auth admin API
// ---------------------------------------------------------------------------

function authError(e: unknown): never {
  const msg = (e as { body?: { message?: string }; message?: string })?.body?.message ?? (e as Error)?.message;
  throw new DomainError(msg || "Falha na operação de usuário.");
}

export async function createUser(fd: FormData) {
  return runAction(
    async () => {
      const email = str(fd, "email").toLowerCase();
      const password = str(fd, "password");
      const name = str(fd, "name");
      const role = str(fd, "role") === "admin" ? "admin" : "user";
      if (!email || !name) throw new DomainError("Informe nome e e-mail.");
      if (password.length < 8) throw new DomainError("A senha deve ter pelo menos 8 caracteres.");
      await auth.api.createUser({ body: { email, password, name, role }, headers: await headers() }).catch(authError);
    },
    { admin: true },
  );
}

export async function updateUser(fd: FormData) {
  return runAction(
    async (me) => {
      const userId = str(fd, "userId");
      const role = str(fd, "role") === "admin" ? "admin" : "user";
      const password = str(fd, "password");
      const active = bool(fd, "active");
      const h = await headers();
      if (userId === me.id && (role !== "admin" || !active)) {
        throw new DomainError("Você não pode remover seu próprio acesso de administrador.");
      }
      await auth.api.setRole({ body: { userId, role }, headers: h }).catch(authError);
      if (password) {
        if (password.length < 8) throw new DomainError("A senha deve ter pelo menos 8 caracteres.");
        await auth.api.setUserPassword({ body: { userId, newPassword: password }, headers: h }).catch(authError);
      }
      if (active) await auth.api.unbanUser({ body: { userId }, headers: h }).catch(authError);
      else await auth.api.banUser({ body: { userId, banReason: "Desativado" }, headers: h }).catch(authError);
    },
    { admin: true },
  );
}
