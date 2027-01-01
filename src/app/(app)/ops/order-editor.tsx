"use client";

import { Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Alert, Button, Card, CardBody, CardHeader, Field, Input, Select, Textarea } from "@/components/ui";
import { OrderSheets } from "@/components/order-sheets";
import { StockCheck } from "@/components/stock-check";
import { checkDemand, consolidateOrder, maxCapacity } from "@/lib/domain/production";
import type { Availability, RecipeDef } from "@/lib/domain/types";
import { makeLookup } from "@/lib/lookup";
import { toSnapshot } from "@/lib/order-snapshot";
import { toRecipeDef } from "@/lib/recipe-def";
import { createOrderAction, updateOrderAction } from "@/app/actions/orders";
import type { Catalog } from "@/server/catalog";

interface Line {
  key: string;
  recipeId: string;
  qty: string;
}
let n = 0;
const newLine = (p: Partial<Line> = {}): Line => ({ key: `l${++n}`, recipeId: "", qty: "", ...p });

export function OrderEditor({
  catalog,
  available,
  held,
  order,
}: {
  catalog: Catalog;
  available: Record<string, number>;
  held: Record<string, number>;
  order?: { id: number; code: string; client: string | null; notes: string | null; lines: { recipeId: number; qty: number }[] };
}) {
  const router = useRouter();
  const [client, setClient] = useState(order?.client ?? "");
  const [notes, setNotes] = useState(order?.notes ?? "");
  const [lines, setLines] = useState<Line[]>(
    order?.lines.map((l) => newLine({ recipeId: String(l.recipeId), qty: String(l.qty) })) ?? [newLine()],
  );
  const [showDrafts, setShowDrafts] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const L = useMemo(() => makeLookup(catalog), [catalog]);
  const availability = useMemo(() => new Map(Object.entries(available)) as Availability, [available]);
  const defs = useMemo(() => new Map(catalog.recipes.map((r) => [r.id, toRecipeDef(r, catalog)])), [catalog]);

  const parsed = lines
    .map((l) => ({ recipe: defs.get(Number(l.recipeId)), qty: Number(l.qty) }))
    .filter((l): l is { recipe: RecipeDef; qty: number } => !!l.recipe && Number.isInteger(l.qty) && l.qty > 0);
  const consolidated = consolidateOrder(parsed);
  const checks = checkDemand(consolidated.cellTotals, availability);
  const short = checks.some((c) => c.shortfallG > 0);

  const selectable = catalog.recipes.filter(
    (r) => r.status === "active" || (showDrafts && r.status === "draft") || lines.some((l) => l.recipeId === String(r.id)),
  );

  const save = () =>
    startTransition(async () => {
      setError(null);
      const input = { client, notes, lines: parsed.map((l) => ({ recipeId: l.recipe.id, qty: l.qty })) };
      const r = order ? await updateOrderAction(order.id, input) : await createOrderAction(input);
      if (!r.ok) return setError(r.error);
      router.push(`/ops/${order?.id ?? r.data}`);
    });

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader title={order ? `Editar ${order.code}` : "Nova Ordem de Produção"} description="Uma OP pode agrupar várias receitas e quantidades." />
        <CardBody className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Cliente / destino" hint="Opcional — usado nos relatórios ESG">
              <Input value={client} onChange={(e) => setClient(e.target.value)} />
            </Field>
            <Field label="Observações">
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={1} />
            </Field>
          </div>
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-stone-700">Receitas</h3>
              <label className="flex items-center gap-1.5 text-xs text-stone-600">
                <input type="checkbox" checked={showDrafts} onChange={(e) => setShowDrafts(e.target.checked)} />
                mostrar receitas em rascunho
              </label>
            </div>
            {lines.map((l) => {
              const def = defs.get(Number(l.recipeId));
              const cap = def ? maxCapacity(def, availability).maxPlates : null;
              return (
                <div key={l.key} className="flex flex-wrap items-center gap-2">
                  <Select
                    value={l.recipeId}
                    onChange={(e) => setLines(lines.map((x) => (x.key === l.key ? { ...x, recipeId: e.target.value } : x)))}
                    className="min-w-56 flex-1"
                  >
                    <option value="">Selecione a receita…</option>
                    {selectable.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                        {r.status !== "active" ? " (rascunho)" : ""}
                      </option>
                    ))}
                  </Select>
                  <Input
                    value={l.qty}
                    onChange={(e) => setLines(lines.map((x) => (x.key === l.key ? { ...x, qty: e.target.value } : x)))}
                    inputMode="numeric"
                    placeholder="Qtd."
                    className="w-24 text-right"
                  />
                  <span className="w-14 text-sm text-stone-500">placas</span>
                  {cap !== null && <span className="text-xs text-stone-500">máx. isolado: {cap}</span>}
                  <button
                    type="button"
                    onClick={() => setLines(lines.filter((x) => x.key !== l.key))}
                    className="rounded p-1 text-stone-400 hover:bg-stone-100 hover:text-red-600"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              );
            })}
            <div>
              <Button variant="ghost" size="sm" onClick={() => setLines([...lines, newLine()])}>
                <Plus className="size-3.5" /> Adicionar receita
              </Button>
            </div>
          </div>
          {error && <Alert>{error}</Alert>}
          {short && parsed.length > 0 && (
            <Alert tone="amber">
              O estoque atual não cobre esta OP. Você pode salvá-la como rascunho, mas não poderá aprová-la até haver material.
            </Alert>
          )}
          <div className="flex gap-2">
            <Button onClick={save} disabled={pending || parsed.length === 0}>
              {pending ? "Salvando…" : "Salvar rascunho"}
            </Button>
            <Button variant="secondary" onClick={() => router.back()}>
              Cancelar
            </Button>
          </div>
        </CardBody>
      </Card>

      {parsed.length > 0 && (
        <div className="grid gap-6 xl:grid-cols-[1fr_26rem]">
          <Card>
            <CardHeader title="Prévia da lista de separação" description="Bases consolidadas automaticamente." />
            <CardBody>
              <OrderSheets snapshot={toSnapshot(consolidated)} L={L} />
            </CardBody>
          </Card>
          <Card className="self-start">
            <CardHeader title="Verificação de estoque" description="Físico − reservas de OPs aprovadas." />
            <CardBody>
              <StockCheck cells={checks} L={L} held={held} />
            </CardBody>
          </Card>
        </div>
      )}
    </div>
  );
}
