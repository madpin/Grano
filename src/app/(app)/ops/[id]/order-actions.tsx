"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Check, Pencil, Printer, Trash2, X } from "lucide-react";
import { Alert, Button, buttonClass } from "@/components/ui";
import { StockCheck } from "@/components/stock-check";
import type { CellCheck } from "@/lib/domain/production";
import { makeLookup } from "@/lib/lookup";
import { approveOrderAction, cancelOrderAction, completeOrderAction, deleteOrderAction } from "@/app/actions/orders";
import type { ActionResult } from "@/server/action";

export function OrderActions({
  id,
  status,
  canApprove,
  names,
}: {
  id: number;
  status: "draft" | "approved" | "completed" | "cancelled";
  canApprove: boolean;
  names: Parameters<typeof makeLookup>[0];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [shortages, setShortages] = useState<CellCheck[] | null>(null);

  const run = (fn: () => Promise<ActionResult>, confirmMsg?: string, after?: () => void) => {
    if (confirmMsg && !window.confirm(confirmMsg)) return;
    startTransition(async () => {
      setError(null);
      setShortages(null);
      const r = await fn();
      if (!r.ok) {
        setError(r.error);
        if (r.shortages) setShortages(r.shortages);
        return;
      }
      after?.();
    });
  };

  return (
    <div className="no-print flex flex-col items-end gap-2">
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => window.print()}>
          <Printer className="size-4" /> Imprimir
        </Button>
        {status === "draft" && (
          <>
            <Link href={`/ops/${id}/editar`} className={buttonClass("secondary")}>
              <Pencil className="size-4" /> Editar
            </Link>
            <Button variant="ghost" disabled={pending} onClick={() => run(() => deleteOrderAction(id), "Excluir este rascunho?", () => router.push("/ops"))}>
              <Trash2 className="size-4" /> Excluir
            </Button>
            <Button
              variant="primary"
              disabled={pending || !canApprove}
              title={canApprove ? undefined : "Estoque insuficiente"}
              onClick={() =>
                run(() => approveOrderAction(id), "Aprovar a OP? O material será reservado imediatamente no estoque.")
              }
            >
              <Check className="size-4" /> Aprovar e reservar
            </Button>
          </>
        )}
        {status === "approved" && (
          <>
            <Button variant="danger" disabled={pending} onClick={() => run(() => cancelOrderAction(id), "Cancelar a OP e liberar as reservas?")}>
              <X className="size-4" /> Cancelar OP
            </Button>
            <Button
              variant="success"
              disabled={pending}
              onClick={() => run(() => completeOrderAction(id), "Concluir a OP? As reservas viram baixa definitiva no estoque.")}
            >
              <Check className="size-4" /> Concluir produção
            </Button>
          </>
        )}
      </div>
      {error && <Alert>{error}</Alert>}
      {shortages && (
        <div className="w-full max-w-lg rounded-md border border-red-200 bg-white p-3">
          <StockCheck cells={shortages} L={makeLookup(names)} />
        </div>
      )}
    </div>
  );
}
