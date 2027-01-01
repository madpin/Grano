import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { BaseEditor } from "../base-editor";
import { loadEditorData } from "../load";

export default function Page({ params }: PageProps<"/bases/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const { id } = await params;
  const d = await loadEditorData();
  const base = d.catalog.bases.find((b) => b.id === Number(id));
  if (!base) notFound();
  // Keep inactive colors/grans visible if the base already uses them.
  const colors = d.catalog.colors
    .filter((c) => c.active || base.components.some((x) => x.colorId === c.id))
    .map((c) => ({ id: c.id, name: c.name, hex: c.hex }));
  const grans = d.catalog.granulometries
    .filter((g) => g.active || base.components.some((x) => x.granulometryId === g.id))
    .map((g) => ({ id: g.id, name: g.name }));
  return (
    <BaseEditor
      base={base}
      colors={colors}
      granulometries={grans}
      available={d.available}
      usedBy={d.catalog.recipes.filter((r) => r.baseId === base.id).map((r) => r.name)}
    />
  );
}
