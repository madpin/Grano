import type { Metadata } from "next";
import { Suspense } from "react";
import { db } from "@/db";
import { Card, CardHeader, ColorDot, EmptyState, PageHeader, PageSkeleton, Table, Td, Th } from "@/components/ui";
import { fmtDate, fmtKg } from "@/lib/format";
import { makeLookup } from "@/lib/lookup";
import { requireUser } from "@/lib/session";
import { createGrinding } from "@/app/actions/stock";
import { getCatalog } from "@/server/catalog";
import { listGrindingRuns } from "@/server/queries";
import { getStockSnapshot } from "@/server/stock";
import { GrindingForm } from "./grinding-form";

export const metadata: Metadata = { title: "Moagem e peneiramento" };

export default function Page() {
  return (
    <>
      <PageHeader
        title="Moagem e peneiramento"
        description="Transforma o estoque bruto de uma cor em granulometrias utilizáveis. A diferença entre entrada e saída é registrada como perda."
      />
      <Suspense fallback={<PageSkeleton />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  await requireUser();
  const [catalog, snap, runs] = await Promise.all([getCatalog(db), getStockSnapshot(db), listGrindingRuns(100)]);
  const L = makeLookup(catalog);
  const colors = catalog.colors
    .filter((c) => c.active || (snap.raw.get(c.id) ?? 0) > 0)
    .map((c) => ({ id: c.id, name: c.name, rawG: snap.raw.get(c.id) ?? 0 }));
  const grans = catalog.granulometries.filter((g) => g.active);

  return (
    <div className="grid gap-6 lg:grid-cols-[24rem_1fr]">
      <Card className="self-start">
        <CardHeader title="Nova moagem" />
        <GrindingForm action={createGrinding} colors={colors} granulometries={grans} />
      </Card>
      <Card>
        <CardHeader title="Moagens recentes" />
        {runs.length === 0 ? (
          <div className="p-4">
            <EmptyState>Nenhuma moagem registrada.</EmptyState>
          </div>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Data</Th>
                <Th>Cor</Th>
                <Th className="text-right">Entrada</Th>
                <Th>Saídas</Th>
                <Th className="text-right">Perda</Th>
                <Th>Por</Th>
              </tr>
            </thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.id}>
                  <Td>{fmtDate(r.performedOn)}</Td>
                  <Td>
                    <span className="flex items-center gap-1.5">
                      <ColorDot hex={L.color(r.colorId).hex} />
                      {L.color(r.colorId).name}
                    </span>
                  </Td>
                  <Td className="text-right tabular-nums">{fmtKg(r.inputG, 3)}</Td>
                  <Td className="text-xs text-stone-600">
                    {r.outputs.map((o) => `${L.gran(o.granulometryId)}: ${fmtKg(o.weightG, 3)}`).join(" · ")}
                  </Td>
                  <Td className="text-right tabular-nums text-stone-600">
                    {fmtKg(r.lossG, 3)}{" "}
                    <span className="text-xs text-stone-400">({((r.lossG / r.inputG) * 100).toFixed(1)}%)</span>
                  </Td>
                  <Td className="text-stone-500">{r.userName ?? "—"}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
