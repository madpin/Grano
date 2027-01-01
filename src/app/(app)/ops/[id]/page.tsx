import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { db } from "@/db";
import { AutoRefresh } from "@/components/auto-refresh";
import { OrderSheets } from "@/components/order-sheets";
import { StockCheck } from "@/components/stock-check";
import { Alert, Badge, Card, CardBody, CardHeader, PageSkeleton } from "@/components/ui";
import { checkDemand } from "@/lib/domain/production";
import { fmtDateTime } from "@/lib/format";
import { opStatusLabel, opStatusTone } from "@/lib/labels";
import { makeLookup } from "@/lib/lookup";
import { requireUser } from "@/lib/session";
import { getCatalog } from "@/server/catalog";
import { computeOrder, toSnapshot, type OrderSnapshot } from "@/server/orders";
import { getOrder } from "@/server/queries";
import { availableForOrders, getStockSnapshot } from "@/server/stock";
import { OrderActions } from "./order-actions";

export default function Page({ params }: PageProps<"/ops/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const { id } = await params;
  const order = await getOrder(Number(id));
  if (!order) notFound();
  const [catalog, snap] = await Promise.all([getCatalog(db), getStockSnapshot(db)]);
  const names = {
    colors: catalog.colors.map(({ id, name, hex }) => ({ id, name, hex })),
    granulometries: catalog.granulometries.map(({ id, name }) => ({ id, name })),
    recipes: catalog.recipes.map(({ id, name }) => ({ id, name })),
    bases: catalog.bases.map(({ id, name }) => ({ id, name })),
  };
  const L = makeLookup(names);

  const isDraft = order.status === "draft";
  let sheet: OrderSnapshot | null = null;
  let checks = null;
  if (isDraft) {
    const consolidated = await computeOrder(db, order.lines);
    sheet = toSnapshot(consolidated);
    checks = checkDemand(consolidated.cellTotals, availableForOrders(snap));
  } else {
    sheet = order.snapshot as OrderSnapshot | null;
  }
  const canApprove = !!checks && checks.every((c) => c.shortfallG === 0);

  return (
    <div className="flex flex-col gap-6">
      <AutoRefresh intervalMs={30000} />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="no-print mb-1 text-sm">
            <Link href="/ops" className="text-stone-500 hover:underline">
              ← Ordens de Produção
            </Link>
          </div>
          <h1 className="flex items-center gap-3 text-2xl font-semibold">
            <span className="font-mono">{order.code}</span>
            <Badge tone={opStatusTone[order.status]}>{opStatusLabel[order.status]}</Badge>
          </h1>
          <div className="mt-1 space-x-3 text-sm text-stone-500">
            {order.client && <span>Cliente: {order.client}</span>}
            {order.collectionName && <span>Coleção: {order.collectionName}</span>}
            <span>Criada {fmtDateTime(order.createdAt)}</span>
            {order.createdByName && <span>por {order.createdByName}</span>}
            {order.approvedAt && <span>· Aprovada {fmtDateTime(order.approvedAt)}</span>}
            {order.completedAt && <span>· Concluída {fmtDateTime(order.completedAt)}</span>}
            {order.cancelledAt && <span>· Cancelada {fmtDateTime(order.cancelledAt)}</span>}
          </div>
          {order.notes && <p className="mt-1 text-sm text-stone-700">{order.notes}</p>}
        </div>
        <OrderActions id={order.id} status={order.status} canApprove={canApprove} names={names} />
      </div>

      {isDraft && (
        <Alert tone="blue">
          Rascunho: os valores abaixo são calculados com as receitas atuais. Ao aprovar, o material é reservado e a lista fica congelada.
        </Alert>
      )}

      <div className={isDraft ? "grid gap-6 xl:grid-cols-[1fr_26rem]" : ""}>
        <Card>
          <CardHeader title="Lista de separação (picking)" description="Roteiro para pesagem e mistura." />
          <CardBody>{sheet ? <OrderSheets snapshot={sheet} L={L} /> : <p>Sem dados.</p>}</CardBody>
        </Card>
        {isDraft && checks && (
          <Card className="no-print self-start">
            <CardHeader title="Verificação de estoque" description="Físico − reservas de OPs aprovadas." />
            <CardBody>
              <StockCheck cells={checks} L={L} held={Object.fromEntries(snap.heldCollections)} />
            </CardBody>
          </Card>
        )}
      </div>

      {!isDraft && sheet && (
        <Card className="no-print">
          <CardHeader
            title={order.status === "completed" ? "Etapa 3 · Baixa de estoque realizada" : order.status === "approved" ? "Etapa 3 · Reserva de estoque" : "Reserva liberada"}
          />
          <CardBody className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
            {sheet.cells.map((c) => (
              <span key={`${c.colorId}:${c.granulometryId}`}>
                {L.cell(c)}: <strong className="tabular-nums">{c.grams.toLocaleString("pt-BR")} g</strong>
              </span>
            ))}
          </CardBody>
        </Card>
      )}
    </div>
  );
}
