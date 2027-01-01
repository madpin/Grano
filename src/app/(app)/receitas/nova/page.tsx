import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui";
import { RecipeBuilder } from "@/components/recipe-builder";
import { requireUser } from "@/lib/session";
import { loadEditorData } from "../../bases/load";

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  await requireUser();
  const d = await loadEditorData();
  return <RecipeBuilder catalog={d.catalog} available={d.available} />;
}
