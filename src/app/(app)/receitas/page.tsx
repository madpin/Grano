import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Plus } from "lucide-react";
import { db } from "@/db";
import { AutoRefresh } from "@/components/auto-refresh";
import { Badge, buttonClass, Card, ColorDot, EmptyState, PageHeader, PageSkeleton, Table, Td, Th } from "@/components/ui";
import { maxCapacity } from "@/lib/domain/production";
import { fmtInt, fmtPct } from "@/lib/format";
import { recipeStatusLabel, recipeStatusTone } from "@/lib/labels";
import { makeLookup } from "@/lib/lookup";
import { requireUser } from "@/lib/session";
import { getCatalog, toRecipeDef } from "@/server/catalog";
import { availableForSimulation, getStockSnapshot } from "@/server/stock";

export const metadata: Metadata = { title: "Receitas" };

export default function Page() {
  return (
    <>
      <PageHeader
        title="Receitas"
        description="Fichas técnicas das placas: Base + Cores de Efeito. A capacidade considera o estoque livre agora."
        actions={
          <Link href="/receitas/nova" className={buttonClass()}>
            <Plus className="size-4" /> Nova receita
          </Link>
        }
      />
      <Suspense fallback={<PageSkeleton />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  await requireUser();
  const [catalog, snap] = await Promise.all([getCatalog(db), getStockSnapshot(db)]);
  const L = makeLookup(catalog);
  const available = availableForSimulation(snap);
  if (catalog.recipes.length === 0) return <EmptyState>Nenhuma receita cadastrada.</EmptyState>;
  const order = { active: 0, draft: 1, archived: 2 };
  const recipes = [...catalog.recipes].sort((a, b) => order[a.status] - order[b.status] || a.name.localeCompare(b.name));

  return (
    <Card>
      <AutoRefresh />
      <Table>
        <thead>
          <tr>
            <Th>Receita</Th>
            <Th>Formato</Th>
            <Th>Base</Th>
            <Th>Cores de efeito</Th>
            <Th className="text-right">Capacidade</Th>
            <Th>Gargalo</Th>
          </tr>
        </thead>
        <tbody>
          {recipes.map((r) => {
            const def = toRecipeDef(r, catalog);
            const cap = maxCapacity(def, available);
            const format = catalog.formats.find((f) => f.id === r.plateFormatId);
            return (
              <tr key={r.id} className={r.status === "archived" ? "opacity-60" : undefined}>
                <Td>
                  <Link href={`/receitas/${r.id}`} className="font-medium hover:underline">
                    {r.name}
                  </Link>{" "}
                  <Badge tone={recipeStatusTone[r.status]}>{recipeStatusLabel[r.status]}</Badge>
                </Td>
                <Td className="text-xs text-stone-600">
                  {format?.name} ({format?.weightG} g)
                </Td>
                <Td className="text-sm">{r.baseId ? `${L.base(r.baseId)} · ${fmtPct(r.basePctBp)}` : "—"}</Td>
                <Td>
                  <div className="flex flex-wrap gap-x-3 gap-y-1">
                    {r.effects.map((e) => (
                      <span key={`${e.colorId}:${e.granulometryId}`} className="flex items-center gap-1 text-xs">
                        <ColorDot hex={L.color(e.colorId).hex} />
                        {L.cell(e)} <strong>{fmtPct(e.pctBp)}</strong>
                      </span>
                    ))}
                  </div>
                </Td>
                <Td className="text-right font-semibold tabular-nums">{cap.maxPlates === null ? "—" : `${fmtInt(cap.maxPlates)} pl.`}</Td>
                <Td className="text-xs text-amber-800">{cap.bottlenecks.map((b) => L.cell(b)).join(", ")}</Td>
              </tr>
            );
          })}
        </tbody>
      </Table>
    </Card>
  );
}
