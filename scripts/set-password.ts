/**
 * Resets a user's password directly in the database and signs them out everywhere.
 *   pnpm user:password <email> <new-password>
 * Uses DATABASE_URL from the environment (falls back to .env.local).
 */
import { config } from "dotenv";
config({ path: ".env.local" });
config();

async function main() {
  const [email, password] = process.argv.slice(2);
  if (!email || !password || password.length < 8) {
    console.error("Uso: pnpm user:password <email> <nova-senha (mín. 8)>");
    process.exit(1);
  }
  const { db, pool } = await import("../src/db");
  const { account, session, user } = await import("../src/db/schema");
  const { and, eq } = await import("drizzle-orm");
  const { hashPassword, verifyPassword } = await import("better-auth/crypto");

  const [u] = await db.select().from(user).where(eq(user.email, email.toLowerCase()));
  if (!u) throw new Error(`Usuário ${email} não encontrado.`);
  const hash = await hashPassword(password);
  const updated = await db
    .update(account)
    .set({ password: hash })
    .where(and(eq(account.userId, u.id), eq(account.providerId, "credential")))
    .returning({ password: account.password });
  if (updated.length === 0) throw new Error("Conta de e-mail/senha não encontrada para este usuário.");
  if (!(await verifyPassword({ hash: updated[0].password!, password }))) throw new Error("Falha ao verificar a nova senha.");
  await db.delete(session).where(eq(session.userId, u.id));
  console.log(`✓ Senha de ${u.email} redefinida (sessões encerradas).`);
  await pool.end();
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
