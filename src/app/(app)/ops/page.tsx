import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Plus } from "lucide-react";
import { db } from "@/db";
import { Badge, buttonClass, Card, EmptyState, PageHeader, PageSkeleton, Table, Td, Th } from "@/components/ui";
import { fmtDate, fmtKg } from "@/lib/format";
import { opStatusLabel, opStatusTone } from "@/lib/labels";
import { makeLookup } from "@/lib/lookup";
import { requireUser } from "@/lib/session";
import { getCatalog } from "@/server/catalog";
import { listOrders } from "@/server/queries";

export const metadata: Metadata = { title: "Ordens de Produção" };

export default function Page() {
  return (
    <>
      <PageHeader
        title="Ordens de Produção"
        description="Rascunho → Aprovada (reserva o estoque) → Concluída (baixa definitiva). Cancelar libera a reserva."
        actions={
          <Link href="/ops/nova" className={buttonClass()}>
            <Plus className="size-4" /> Nova OP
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
  const [orders, catalog] = await Promise.all([listOrders(), getCatalog(db)]);
  const L = makeLookup(catalog);
  if (orders.length === 0) return <EmptyState>Nenhuma OP criada ainda.</EmptyState>;
  return (
    <Card>
      <Table>
        <thead>
          <tr>
            <Th>OP</Th>
            <Th>Status</Th>
            <Th>Receitas</Th>
            <Th>Cliente</Th>
            <Th className="text-right">Placas</Th>
            <Th className="text-right">Material</Th>
            <Th>Criada</Th>
          </tr>
        </thead>
        <tbody>
          {orders.map((o) => {
            const plates = o.totalPlates ?? o.lines.reduce((a, l) => a + l.qty, 0);
            return (
              <tr key={o.id} className={o.status === "cancelled" ? "opacity-60" : undefined}>
                <Td>
                  <Link href={`/ops/${o.id}`} className="font-mono font-medium hover:underline">
                    {o.code}
                  </Link>
                </Td>
                <Td>
                  <Badge tone={opStatusTone[o.status]}>{opStatusLabel[o.status]}</Badge>
                </Td>
                <Td className="text-xs text-stone-600">{o.lines.map((l) => `${L.recipe(l.recipeId)} ×${l.qty}`).join(", ")}</Td>
                <Td className="text-sm">{o.client ?? "—"}</Td>
                <Td className="text-right tabular-nums">{plates}</Td>
                <Td className="text-right tabular-nums">{o.totalG ? fmtKg(o.totalG) : "—"}</Td>
                <Td className="text-stone-500">{fmtDate(o.createdAt)}</Td>
              </tr>
            );
          })}
        </tbody>
      </Table>
    </Card>
  );
}
