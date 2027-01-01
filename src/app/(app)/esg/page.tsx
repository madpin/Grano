import type { Metadata } from "next";
import { Suspense } from "react";
import { Download } from "lucide-react";
import { db } from "@/db";
import { Button, buttonClass, Card, CardHeader, ColorDot, EmptyState, Field, Input, PageHeader, PageSkeleton, Stat, Table, Td, Th } from "@/components/ui";
import { fmtDate, fmtInt, fmtKg } from "@/lib/format";
import { makeLookup } from "@/lib/lookup";
import { requireUser } from "@/lib/session";
import { getCatalog } from "@/server/catalog";
import { esgReport } from "@/server/queries";

export const metadata: Metadata = { title: "ESG" };

export default function Page({ searchParams }: PageProps<"/esg">) {
  return (
    <>
      <PageHeader
        title="Rastreabilidade ESG"
        description="Dados auditáveis do material reciclado: quanto entrou, de quem, quanto virou placa e para quem."
      />
      <Suspense fallback={<PageSkeleton />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const isDate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireUser();
  const sp = await searchParams;
  const period = { from: isDate(sp.from) ? sp.from : undefined, to: isDate(sp.to) ? sp.to : undefined };
  const [catalog, r] = await Promise.all([getCatalog(db), esgReport(period)]);
  const L = makeLookup(catalog);

  const received = r.intakeBySupplier.reduce((a, x) => a + x.grams, 0);
  const consumed = r.consumption.reduce((a, x) => a + x.grams, 0);
  const plates = r.consumption.reduce((a, x) => a + (x.plates ?? 0), 0);
  const loss = r.grinding.inputG - r.grinding.outputG;

  const bySupplier = new Map<number, { total: number; colors: Map<number, number> }>();
  for (const x of r.intakeBySupplier) {
    const e = bySupplier.get(x.supplierId) ?? { total: 0, colors: new Map() };
    e.total += x.grams;
    e.colors.set(x.colorId, (e.colors.get(x.colorId) ?? 0) + x.grams);
    bySupplier.set(x.supplierId, e);
  }
  const group = (key: (c: (typeof r.consumption)[number]) => string) => {
    const m = new Map<string, { grams: number; plates: number; ops: number }>();
    for (const c of r.consumption) {
      const k = key(c);
      const e = m.get(k) ?? { grams: 0, plates: 0, ops: 0 };
      e.grams += c.grams;
      e.plates += c.plates ?? 0;
      e.ops += 1;
      m.set(k, e);
    }
    return [...m].sort((a, b) => b[1].grams - a[1].grams);
  };
  const byClient = group((c) => c.client || "(sem cliente)");
  const byCollection = group((c) => c.collectionName || "(sem coleção)");
  const qs = new URLSearchParams(Object.entries(period).filter(([, v]) => v) as [string, string][]).toString();

  return (
    <div className="flex flex-col gap-6">
      <Card className="p-4">
        <form className="flex flex-wrap items-end gap-3">
          <Field label="De">
            <Input type="date" name="from" defaultValue={period.from} />
          </Field>
          <Field label="Até">
            <Input type="date" name="to" defaultValue={period.to} />
          </Field>
          <Button type="submit" variant="secondary">
            Filtrar
          </Button>
          <a href={`/esg/csv${qs ? `?${qs}` : ""}`} className={buttonClass("secondary")}>
            <Download className="size-4" /> Exportar CSV
          </a>
        </form>
      </Card>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Resíduo recebido" value={fmtKg(received)} hint="desviado de aterros" />
        <Stat label="Material moído" value={fmtKg(r.grinding.outputG)} hint={`${r.grinding.runs} moagens`} />
        <Stat
          label="Perda no beneficiamento"
          value={fmtKg(loss)}
          hint={r.grinding.inputG ? `${((loss / r.grinding.inputG) * 100).toFixed(1)}% da entrada no moinho` : undefined}
        />
        <Stat label="Transformado em placas" value={fmtKg(consumed)} hint={`${fmtInt(plates)} placas concluídas`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Resíduo recebido por fornecedor" />
          {bySupplier.size === 0 ? (
            <div className="p-4">
              <EmptyState>Sem entradas no período.</EmptyState>
            </div>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Fornecedor</Th>
                  <Th>Cores</Th>
                  <Th className="text-right">Total</Th>
                </tr>
              </thead>
              <tbody>
                {[...bySupplier].map(([sid, e]) => (
                  <tr key={sid}>
                    <Td className="font-medium">{L.supplier(sid)}</Td>
                    <Td>
                      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
                        {[...e.colors].map(([cid, g]) => (
                          <span key={cid} className="flex items-center gap-1">
                            <ColorDot hex={L.color(cid).hex} />
                            {L.color(cid).name} {fmtKg(g)}
                          </span>
                        ))}
                      </div>
                    </Td>
                    <Td className="text-right font-semibold tabular-nums">{fmtKg(e.total)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>

        <div className="flex flex-col gap-6">
          <GroupTable title="Por cliente" rows={byClient} />
          <GroupTable title="Por coleção" rows={byCollection} />
        </div>
      </div>

      <Card>
        <CardHeader title="OPs concluídas no período" />
        {r.consumption.length === 0 ? (
          <div className="p-4">
            <EmptyState>Nenhuma OP concluída no período.</EmptyState>
          </div>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>OP</Th>
                <Th>Concluída</Th>
                <Th>Cliente</Th>
                <Th>Coleção</Th>
                <Th className="text-right">Placas</Th>
                <Th className="text-right">Material reciclado</Th>
              </tr>
            </thead>
            <tbody>
              {r.consumption.map((c) => (
                <tr key={c.opId}>
                  <Td className="font-mono">{c.code}</Td>
                  <Td>{fmtDate(c.completedAt)}</Td>
                  <Td>{c.client ?? "—"}</Td>
                  <Td>{c.collectionName ?? "—"}</Td>
                  <Td className="text-right tabular-nums">{c.plates}</Td>
                  <Td className="text-right tabular-nums">{fmtKg(c.grams)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}

function GroupTable({ title, rows }: { title: string; rows: [string, { grams: number; plates: number; ops: number }][] }) {
  return (
    <Card>
      <CardHeader title={`Material transformado ${title.toLowerCase()}`} />
      {rows.length === 0 ? (
        <p className="p-4 text-sm text-stone-500">Sem dados no período.</p>
      ) : (
        <Table>
          <tbody>
            {rows.map(([k, v]) => (
              <tr key={k}>
                <Td>{k}</Td>
                <Td className="text-right text-stone-500">
                  {v.ops} OP · {fmtInt(v.plates)} placas
                </Td>
                <Td className="text-right font-semibold tabular-nums">{fmtKg(v.grams)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </Card>
  );
}
