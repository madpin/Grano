import { db } from "@/db";
import { auth } from "@/lib/auth";
import { makeLookup } from "@/lib/lookup";
import { getCatalog } from "@/server/catalog";
import { esgReport } from "@/server/queries";

const isDate = (s: string | null): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
const esc = (v: unknown) => {
  const s = String(v ?? "");
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const kg = (g: number) => (g / 1000).toFixed(3).replace(".", ",");

export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return new Response("Não autorizado", { status: 401 });
  const url = new URL(request.url);
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  const period = { from: isDate(from) ? from : undefined, to: isDate(to) ? to : undefined };
  const [catalog, r] = await Promise.all([getCatalog(db), esgReport(period)]);
  const L = makeLookup(catalog);

  const lines: string[][] = [["tipo", "referencia", "cor", "cliente", "colecao", "placas", "kg"]];
  for (const x of r.intakeBySupplier) {
    lines.push(["entrada", L.supplier(x.supplierId), L.color(x.colorId).name, "", "", "", kg(x.grams)]);
  }
  lines.push(["moagem_entrada", "", "", "", "", "", kg(r.grinding.inputG)]);
  lines.push(["moagem_saida", "", "", "", "", "", kg(r.grinding.outputG)]);
  for (const c of r.consumption) {
    lines.push(["producao", c.code, "", c.client ?? "", c.collectionName ?? "", String(c.plates ?? ""), kg(c.grams)]);
  }
  const csv = "\uFEFF" + lines.map((l) => l.map(esc).join(";")).join("\n");
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="grano-esg${period.from ? `-${period.from}` : ""}${period.to ? `_${period.to}` : ""}.csv"`,
    },
  });
}
