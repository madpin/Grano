import { gunzipSync, gzipSync } from "node:zlib";
import { db } from "@/db";
import { auth } from "@/lib/auth";
import { BackupFormatError, backupFileName, parseBackup } from "@/lib/backup-format";
import { exportBackup, restoreBackup } from "@/server/backup";

async function requireAdmin(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session || session.user.banned) return { error: json({ error: "Sessão expirada. Entre novamente." }, 401) };
  if (session.user.role !== "admin") return { error: json({ error: "Apenas administradores podem usar o backup." }, 403) };
  return { user: session.user };
}

function json(body: unknown, status = 200) {
  return Response.json(body, { status });
}

/** GET /api/backup → downloads a full backup (.json.gz by default, ?format=json for plain JSON). */
export async function GET(request: Request) {
  const { user, error } = await requireAdmin(request);
  if (error) return error;
  const plain = new URL(request.url).searchParams.get("format") === "json";
  const backup = await exportBackup(db, user.name);
  const text = JSON.stringify(backup, null, plain ? 1 : 0);
  const body = plain ? text : new Uint8Array(gzipSync(text));
  return new Response(body, {
    headers: {
      "content-type": plain ? "application/json; charset=utf-8" : "application/gzip",
      "content-disposition": `attachment; filename="${backupFileName(backup.exportedAt, !plain)}"`,
      "cache-control": "no-store",
    },
  });
}

/**
 * POST /api/backup → replaces all domain data with the uploaded backup.
 * Body: the backup file, gzip-compressed (the browser compresses it) or plain JSON.
 */
export async function POST(request: Request) {
  const { error } = await requireAdmin(request);
  if (error) return error;

  // CSRF: only accept same-origin requests.
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || new URL(origin).host !== host) return json({ error: "Origem não permitida." }, 403);
  if (request.headers.get("x-grano-confirm") !== "RESTAURAR") return json({ error: "Confirmação ausente." }, 400);

  let backup;
  try {
    const raw = Buffer.from(await request.arrayBuffer());
    const isGzip = raw[0] === 0x1f && raw[1] === 0x8b;
    backup = parseBackup(JSON.parse((isGzip ? gunzipSync(raw) : raw).toString("utf8")));
  } catch (e) {
    const msg = e instanceof BackupFormatError ? e.message : "Arquivo ilegível — envie o .json ou .json.gz exportado pelo Grano.";
    return json({ error: msg }, 400);
  }

  try {
    const result = await restoreBackup(db, backup);
    return json({ ok: true, ...result });
  } catch (e) {
    console.error(e);
    const detail = (e as { message?: string })?.message;
    return json({ error: `Falha ao restaurar — nenhum dado foi alterado.${detail ? ` (${detail})` : ""}` }, 500);
  }
}
