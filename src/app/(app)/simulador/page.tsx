import type { Metadata } from "next";
import { Suspense } from "react";
import { db } from "@/db";
import { AutoRefresh } from "@/components/auto-refresh";
import { PageHeader, PageSkeleton } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { getCatalog } from "@/server/catalog";
import { listCollections } from "@/server/queries";
import { availableForSimulation, getCollectionHolds, getStockSnapshot } from "@/server/stock";
import { Simulator } from "./simulator";

export const metadata: Metadata = { title: "Simulador" };

export default function Page() {
  return (
    <>
      <PageHeader
        title="Simulador em tempo real"
        description="Marketing e P&D: crie receitas e coleções orientadas à escassez, com base no estoque real (atualiza automaticamente)."
      />
      <Suspense fallback={<PageSkeleton />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  await requireUser();
  const [catalog, snap, holds, collections] = await Promise.all([
    getCatalog(db),
    getStockSnapshot(db),
    getCollectionHolds(db),
    listCollections(),
  ]);
  return (
    <>
      <AutoRefresh intervalMs={15000} />
      <Simulator
        catalog={catalog}
        available={Object.fromEntries(availableForSimulation(snap))}
        holds={holds}
        collections={collections.map((c) => ({ id: c.id, name: c.name, description: c.description, status: c.status, items: c.items }))}
      />
    </>
  );
}
