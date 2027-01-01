import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { OrderEditor } from "../order-editor";
import { loadOrderEditorData } from "../load";

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  await requireUser();
  const d = await loadOrderEditorData();
  return <OrderEditor catalog={d.catalog} available={d.available} held={d.held} />;
}
