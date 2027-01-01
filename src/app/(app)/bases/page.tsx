import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Plus } from "lucide-react";
import { db } from "@/db";
import { Badge, buttonClass, Card, ColorDot, EmptyState, PageHeader, PageSkeleton, Table, Td, Th } from "@/components/ui";
import { fmtPct } from "@/lib/format";
import { makeLookup } from "@/lib/lookup";
import { requireUser } from "@/lib/session";
import { getCatalog } from "@/server/catalog";

export const metadata: Metadata = { title: "Bases" };

export default function Page() {
  return (
    <>
      <PageHeader
        title="Bases"
        description="Pré-misturas estruturais compartilhadas entre receitas. Na OP, receitas com a mesma base geram uma única ordem de mistura."
        actions={
          <Link href="/bases/nova" className={buttonClass()}>
            <Plus className="size-4" /> Nova base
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
  const catalog = await getCatalog(db);
  const L = makeLookup(catalog);
  if (catalog.bases.length === 0) return <EmptyState>Nenhuma base cadastrada.</EmptyState>;
  return (
    <Card>
      <Table>
        <thead>
          <tr>
            <Th>Base</Th>
            <Th>Composição</Th>
            <Th>Receitas</Th>
            <Th />
          </tr>
        </thead>
        <tbody>
          {catalog.bases.map((b) => {
            const used = catalog.recipes.filter((r) => r.baseId === b.id);
            return (
              <tr key={b.id}>
                <Td>
                  <Link href={`/bases/${b.id}`} className="font-medium hover:underline">
                    {b.name}
                  </Link>
                  {!b.active && (
                    <span className="ml-2">
                      <Badge>Inativa</Badge>
                    </span>
                  )}
                  {b.description && <div className="text-xs text-stone-500">{b.description}</div>}
                </Td>
                <Td>
                  <div className="flex flex-wrap gap-x-3 gap-y-1">
                    {b.components.map((c) => (
                      <span key={`${c.colorId}:${c.granulometryId}`} className="flex items-center gap-1 text-xs">
                        <ColorDot hex={L.color(c.colorId).hex} />
                        {L.cell(c)} <strong>{fmtPct(c.pctBp)}</strong>
                      </span>
                    ))}
                  </div>
                </Td>
                <Td className="text-xs text-stone-600">{used.map((r) => r.name).join(", ") || "—"}</Td>
                <Td className="text-right">
                  <Link href={`/bases/${b.id}`} className={buttonClass("secondary", "sm")}>
                    Editar
                  </Link>
                </Td>
              </tr>
            );
          })}
        </tbody>
      </Table>
    </Card>
  );
}
