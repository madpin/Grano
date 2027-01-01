import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { getOrder } from "@/server/queries";
import { OrderEditor } from "../../order-editor";
import { loadOrderEditorData } from "../../load";

export default function Page({ params }: PageProps<"/ops/[id]/editar">) {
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
  if (order.status !== "draft") redirect(`/ops/${order.id}`);
  const d = await loadOrderEditorData();
  return <OrderEditor catalog={d.catalog} available={d.available} held={d.held} order={order} />;
}
