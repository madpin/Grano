import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui";
import { RecipeBuilder } from "@/components/recipe-builder";
import { requireUser } from "@/lib/session";
import { loadEditorData } from "../../bases/load";

export default function Page({ params }: PageProps<"/receitas/[id]">) {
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
  const recipe = d.catalog.recipes.find((r) => r.id === Number(id));
  if (!recipe) notFound();
  return <RecipeBuilder key={recipe.id + recipe.updatedAt.toISOString()} recipe={recipe} catalog={d.catalog} available={d.available} />;
}
