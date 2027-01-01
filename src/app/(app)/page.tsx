import Link from "next/link";
import { Suspense } from "react";
import { GraduationCap } from "lucide-react";
import { db } from "@/db";
import { AutoRefresh } from "@/components/auto-refresh";
import { Badge, buttonClass, Card, CardHeader, EmptyState, PageHeader, PageSkeleton, Stat, Table, Td, Th } from "@/components/ui";
import { maxCapacity } from "@/lib/domain/production";
import { fmtInt, fmtKg } from "@/lib/format";
import { opStatusLabel, opStatusTone } from "@/lib/labels";
import { makeLookup } from "@/lib/lookup";
import { requireUser } from "@/lib/session";
import { getCatalog, toRecipeDef } from "@/server/catalog";
import { esgReport, listOrders } from "@/server/queries";
import { availableForSimulation, getStockSnapshot } from "@/server/stock";

export default function Page() {
  return (
    <>
      <PageHeader
        title="Painel"
        description="Visão geral do estoque, produção e impacto."
        actions={
          <Link href="/tutorial" className={buttonClass("secondary")}>
            <GraduationCap className="size-4" /> Tutorial: como usar o Grano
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
  const [catalog, snap, orders, esg] = await Promise.all([getCatalog(db), getStockSnapshot(db), listOrders(), esgReport({})]);
  const L = makeLookup(catalog);
  const sum = (m: Map<unknown, number>) => [...m.values()].reduce((a, b) => a + b, 0);
  const ground = sum(snap.physical);
  const raw = sum(snap.raw);
  const reserved = sum(snap.reservedOp);
  const held = sum(snap.heldCollections);
  const consumed = esg.consumption.reduce((a, c) => a + c.grams, 0);
  const plates = esg.consumption.reduce((a, c) => a + (c.plates ?? 0), 0);
  const available = availableForSimulation(snap);
  const active = catalog.recipes
    .filter((r) => r.status === "active")
    .map((r) => ({ r, cap: maxCapacity(toRecipeDef(r, catalog), available) }))
    .sort((a, b) => (a.cap.maxPlates ?? 0) - (b.cap.maxPlates ?? 0));
  const open = orders.filter((o) => o.status === "draft" || o.status === "approved");

  return (
    <div className="flex flex-col gap-6">
      <AutoRefresh intervalMs={30000} />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Estoque moído" value={fmtKg(ground)} hint={`${fmtKg(reserved)} reservado em OPs · ${fmtKg(held)} em coleções`} />
        <Stat label="Estoque bruto" value={fmtKg(raw)} hint="aguardando moagem" />
        <Stat label="OPs abertas" value={open.length} hint={`${open.filter((o) => o.status === "approved").length} aprovadas em produção`} />
        <Stat label="Resíduo transformado" value={fmtKg(consumed)} hint={`${fmtInt(plates)} placas produzidas (total)`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Capacidade das receitas ativas" description="Placas possíveis com o estoque livre agora, do menor para o maior." />
          {active.length === 0 ? (
            <div className="p-4">
              <EmptyState>Nenhuma receita ativa.</EmptyState>
            </div>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Receita</Th>
                  <Th className="text-right">Placas</Th>
                  <Th>Gargalo</Th>
                </tr>
              </thead>
              <tbody>
                {active.map(({ r, cap }) => (
                  <tr key={r.id}>
                    <Td>
                      <Link href={`/receitas/${r.id}`} className="hover:underline">
                        {r.name}
                      </Link>
                    </Td>
                    <Td className="text-right font-semibold tabular-nums">{fmtInt(cap.maxPlates ?? 0)}</Td>
                    <Td className="text-xs text-amber-800">{cap.bottlenecks.map((b) => L.cell(b)).join(", ")}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>

        <Card>
          <CardHeader title="Ordens de produção abertas" />
          {open.length === 0 ? (
            <div className="p-4">
              <EmptyState>Nenhuma OP aberta.</EmptyState>
            </div>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>OP</Th>
                  <Th>Status</Th>
                  <Th>Receitas</Th>
                </tr>
              </thead>
              <tbody>
                {open.map((o) => (
                  <tr key={o.id}>
                    <Td>
                      <Link href={`/ops/${o.id}`} className="font-mono hover:underline">
                        {o.code}
                      </Link>
                    </Td>
                    <Td>
                      <Badge tone={opStatusTone[o.status]}>{opStatusLabel[o.status]}</Badge>
                    </Td>
                    <Td className="text-xs text-stone-600">{o.lines.map((l) => `${L.recipe(l.recipeId)} ×${l.qty}`).join(", ")}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      </div>
    </div>
  );
}
