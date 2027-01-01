import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { BaseEditor } from "../base-editor";
import { loadEditorData } from "../load";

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
  return <BaseEditor colors={d.colors} granulometries={d.granulometries} available={d.available} usedBy={[]} />;
}
