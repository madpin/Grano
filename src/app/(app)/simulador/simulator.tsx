"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { FlaskConical, Layers3, Lock, Plus, Unlock, X } from "lucide-react";
import { RecipeBuilder } from "@/components/recipe-builder";
import { StockCheck } from "@/components/stock-check";
import { Alert, Badge, Button, Card, CardBody, CardHeader, EmptyState, Field, Input, Select } from "@/components/ui";
import { checkCollection, maxCapacity, type CellCheck } from "@/lib/domain/production";
import type { Availability, RecipeDef } from "@/lib/domain/types";
import { fmtInt, fmtKg } from "@/lib/format";
import { collectionStatusLabel, collectionStatusTone } from "@/lib/labels";
import { makeLookup } from "@/lib/lookup";
import { toRecipeDef } from "@/lib/recipe-def";
import { cn } from "@/lib/utils";
import {
  archiveCollectionAction,
  convertCollectionAction,
  holdCollectionAction,
  releaseCollectionAction,
  saveCollectionAction,
} from "@/app/actions/collections";
import type { ActionResult } from "@/server/action";
import type { Catalog } from "@/server/catalog";

interface CollectionRow {
  id: number;
  name: string;
  description: string | null;
  status: "draft" | "held" | "converted" | "archived";
  items: { recipeId: number; qty: number }[];
}

export function Simulator({
  catalog,
  available,
  holds,
  collections,
}: {
  catalog: Catalog;
  available: Record<string, number>;
  holds: Record<number, Record<string, number>>;
  collections: CollectionRow[];
}) {
  const [tab, setTab] = useState<"recipe" | "collection">("collection");
  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-1 rounded-lg bg-stone-200/60 p-1 self-start">
        {(
          [
            ["collection", "Simulação de coleção", Layers3],
            ["recipe", "Nova receita", FlaskConical],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={cn(
              "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium",
              tab === key ? "bg-white shadow-sm" : "text-stone-600 hover:text-stone-900",
            )}
          >
            <Icon className="size-4" /> {label}
          </button>
        ))}
      </div>
      {tab === "recipe" ? (
        <RecipeBuilder catalog={catalog} available={available} mode="simulate" />
      ) : (
        <CollectionPlanner catalog={catalog} available={available} holds={holds} collections={collections} />
      )}
    </div>
  );
}

interface Item {
  key: string;
  recipeId: string;
  qty: string;
}
let n = 0;
const newItem = (p: Partial<Item> = {}): Item => ({ key: `i${++n}`, recipeId: "", qty: "", ...p });

function CollectionPlanner({
  catalog,
  available,
  holds,
  collections,
}: {
  catalog: Catalog;
  available: Record<string, number>;
  holds: Record<number, Record<string, number>>;
  collections: CollectionRow[];
}) {
  const router = useRouter();
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [items, setItems] = useState<Item[]>([newItem(), newItem()]);
  const [error, setError] = useState<string | null>(null);
  const [shortages, setShortages] = useState<CellCheck[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const L = useMemo(() => makeLookup(catalog), [catalog]);
  const defs = useMemo(() => new Map(catalog.recipes.map((r) => [r.id, toRecipeDef(r, catalog)])), [catalog]);
  const editing = collections.find((c) => c.id === editingId) ?? null;

  // Availability for this simulation: free stock, plus this collection's own hold (if any).
  const availability = useMemo(() => {
    const m = new Map(Object.entries(available)) as Availability;
    const own = editingId ? holds[editingId] : undefined;
    if (own) for (const [k, g] of Object.entries(own)) m.set(k as `${number}:${number}`, (m.get(k as `${number}:${number}`) ?? 0) + g);
    return m;
  }, [available, holds, editingId]);

  const lines = items
    .map((i) => ({ recipe: defs.get(Number(i.recipeId)), qty: Number(i.qty) }))
    .filter((l): l is { recipe: RecipeDef; qty: number } => !!l.recipe && Number.isInteger(l.qty) && l.qty > 0);
  const check = checkCollection(lines, availability);
  const selectable = catalog.recipes.filter((r) => r.status !== "archived" || items.some((i) => i.recipeId === String(r.id)));

  const load = (c: CollectionRow | null) => {
    setEditingId(c?.id ?? null);
    setName(c?.name ?? "");
    setItems(c ? c.items.map((i) => newItem({ recipeId: String(i.recipeId), qty: String(i.qty) })) : [newItem(), newItem()]);
    setError(null);
    setShortages(null);
    setMessage(null);
  };

  const run = (fn: () => Promise<ActionResult>, onOk?: (r: Extract<ActionResult, { ok: true }>) => void, confirmMsg?: string) => {
    if (confirmMsg && !window.confirm(confirmMsg)) return;
    startTransition(async () => {
      setError(null);
      setShortages(null);
      setMessage(null);
      const r = await fn();
      if (!r.ok) {
        setError(r.error);
        if (r.shortages) setShortages(r.shortages);
        return;
      }
      onOk?.(r);
    });
  };

  const payload = () => ({ name, items: lines.map((l) => ({ recipeId: l.recipe.id, qty: l.qty })) });
  const readOnly = editing !== null && editing.status !== "draft";

  const save = (andHold: boolean) =>
    run(async () => {
      const r = await saveCollectionAction(editingId, payload());
      if (!r.ok || !andHold) return r;
      setEditingId(r.data as number);
      return holdCollectionAction(r.data as number);
    }, (r) => {
      if (typeof r.data === "number") setEditingId(r.data);
      setMessage(andHold ? "Coleção salva e estoque reservado para ela." : "Coleção salva.");
    });

  // Suggested balanced quantities when the collection doesn't fit entirely.
  const scale = Number.isFinite(check.scale) ? check.scale : null;

  return (
    <div className="grid gap-6 xl:grid-cols-[18rem_1fr]">
      <Card className="self-start">
        <CardHeader
          title="Coleções"
          actions={
            <Button size="sm" variant="secondary" onClick={() => load(null)}>
              <Plus className="size-3.5" /> Nova
            </Button>
          }
        />
        <div className="flex flex-col">
          {collections.filter((c) => c.status !== "archived").length === 0 && (
            <p className="p-4 text-sm text-stone-500">Nenhuma coleção salva.</p>
          )}
          {collections
            .filter((c) => c.status !== "archived")
            .map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => load(c)}
                className={cn(
                  "flex flex-col items-start gap-1 border-b border-stone-100 px-4 py-2.5 text-left hover:bg-stone-50",
                  editingId === c.id && "bg-stone-100",
                )}
              >
                <span className="flex w-full items-center justify-between gap-2">
                  <span className="truncate font-medium">{c.name}</span>
                  <Badge tone={collectionStatusTone[c.status]}>{collectionStatusLabel[c.status]}</Badge>
                </span>
                <span className="text-xs text-stone-500">
                  {c.items.length} receitas · {c.items.reduce((a, i) => a + i.qty, 0)} placas
                </span>
              </button>
            ))}
        </div>
      </Card>

      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader
            title={editing ? editing.name : "Nova coleção"}
            description="Simule um lançamento inteiro: as receitas disputam o mesmo estoque, então o sistema verifica a demanda combinada."
            actions={editing && <Badge tone={collectionStatusTone[editing.status]}>{collectionStatusLabel[editing.status]}</Badge>}
          />
          <CardBody className="flex flex-col gap-4">
            <Field label="Nome da coleção">
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="ex.: Verão 2027" disabled={readOnly} />
            </Field>
            <div className="flex flex-col gap-2">
              <div className="grid grid-cols-[1fr_6rem_7rem_2rem] gap-2 text-xs font-semibold uppercase text-stone-500">
                <span>Receita</span>
                <span className="text-right">Placas</span>
                <span className="text-right">Máx. isolada</span>
                <span />
              </div>
              {items.map((i) => {
                const def = defs.get(Number(i.recipeId));
                const cap = def ? maxCapacity(def, availability) : null;
                return (
                  <div key={i.key} className="grid grid-cols-[1fr_6rem_7rem_2rem] items-center gap-2">
                    <Select
                      value={i.recipeId}
                      disabled={readOnly}
                      onChange={(e) => setItems(items.map((x) => (x.key === i.key ? { ...x, recipeId: e.target.value } : x)))}
                    >
                      <option value="">Selecione…</option>
                      {selectable.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                          {r.status === "draft" ? " (rascunho)" : ""}
                        </option>
                      ))}
                    </Select>
                    <Input
                      value={i.qty}
                      disabled={readOnly}
                      inputMode="numeric"
                      className="text-right"
                      onChange={(e) => setItems(items.map((x) => (x.key === i.key ? { ...x, qty: e.target.value } : x)))}
                    />
                    <span className="text-right text-sm tabular-nums text-stone-600" title={cap?.bottlenecks.map((b) => L.cell(b)).join(", ")}>
                      {cap?.maxPlates != null ? fmtInt(cap.maxPlates) : "—"}
                    </span>
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => setItems(items.filter((x) => x.key !== i.key))}
                        className="rounded p-1 text-stone-400 hover:bg-stone-100 hover:text-red-600"
                      >
                        <X className="size-4" />
                      </button>
                    )}
                  </div>
                );
              })}
              {!readOnly && (
                <div>
                  <Button variant="ghost" size="sm" onClick={() => setItems([...items, newItem()])}>
                    <Plus className="size-3.5" /> Adicionar receita
                  </Button>
                </div>
              )}
            </div>

            {lines.length > 0 && (
              <div
                className={cn(
                  "rounded-lg p-4",
                  check.feasible ? "bg-emerald-50 text-emerald-900" : "bg-red-50 text-red-900",
                )}
              >
                <div className="text-lg font-semibold">
                  {check.feasible ? "✓ A coleção cabe no estoque livre" : "✗ Estoque insuficiente para a coleção completa"}
                </div>
                <div className="mt-1 text-sm">
                  {check.order.totalPlates} placas · {fmtKg(check.order.totalG)} de material
                  {scale !== null && (
                    <>
                      {" "}
                      · o estoque cobre <strong>{Math.floor(scale * 100).toLocaleString("pt-BR")}%</strong> da coleção
                    </>
                  )}
                </div>
                {!check.feasible && scale !== null && scale > 0 && (
                  <div className="mt-2 text-sm">
                    Sugestão proporcional:{" "}
                    {lines.map((l) => `${l.recipe.name} ×${Math.floor(l.qty * scale)}`).join(", ")}
                  </div>
                )}
              </div>
            )}

            {error && <Alert>{error}</Alert>}
            {message && <Alert tone="green">{message}</Alert>}
            {shortages && <StockCheck cells={shortages} L={L} />}

            <div className="flex flex-wrap gap-2">
              {!readOnly && (
                <>
                  <Button disabled={pending || !name.trim() || lines.length === 0} onClick={() => save(false)}>
                    Salvar coleção
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={pending || !name.trim() || lines.length === 0 || !check.feasible}
                    onClick={() => save(true)}
                    title="Reserva virtual: outras simulações passam a ver este material como reservado"
                  >
                    <Lock className="size-4" /> Salvar e reservar
                  </Button>
                </>
              )}
              {editing?.status === "held" && (
                <Button variant="secondary" disabled={pending} onClick={() => run(() => releaseCollectionAction(editing.id), () => setMessage("Reserva liberada."))}>
                  <Unlock className="size-4" /> Liberar reserva (editar)
                </Button>
              )}
              {editing && (editing.status === "draft" || editing.status === "held") && (
                <>
                  <Button
                    variant="success"
                    disabled={pending}
                    onClick={() =>
                      run(
                        () => convertCollectionAction(editing.id),
                        (r) => router.push(`/ops/${r.data}`),
                        "Gerar uma OP em rascunho com esta coleção? A reserva da coleção será liberada.",
                      )
                    }
                  >
                    Converter em OP
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={pending}
                    onClick={() => run(() => archiveCollectionAction(editing.id), () => load(null), "Arquivar esta coleção?")}
                  >
                    Arquivar
                  </Button>
                </>
              )}
            </div>
          </CardBody>
        </Card>

        {lines.length > 0 && (
          <Card>
            <CardHeader
              title="Demanda combinada × estoque livre"
              description="Livre = físico − OPs aprovadas − reservas de outras coleções."
            />
            <CardBody>
              {check.cells.length ? <StockCheck cells={check.cells} L={L} /> : <EmptyState>Sem demanda.</EmptyState>}
            </CardBody>
          </Card>
        )}
      </div>
    </div>
  );
}
