import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

export async function getSession() {
  return auth.api.getSession({ headers: await headers() });
}

/** Use in pages and server actions. Redirects to /login when signed out. */
export async function requireUser() {
  const session = await getSession();
  if (!session || session.user.banned) redirect("/login");
  return session.user;
}

export async function requireAdmin() {
  const user = await requireUser();
  if (user.role !== "admin") throw new Error("Apenas administradores podem fazer isso.");
  return user;
}
