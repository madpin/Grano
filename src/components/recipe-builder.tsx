"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Alert, Button, Card, CardBody, CardHeader, Field, Input, Select, Textarea } from "@/components/ui";
import { CompositionEditor, newRow, rowsToComponents, TotalIndicator } from "@/components/composition-editor";
import { CapacityPanel } from "@/components/capacity-panel";
import { validateRecipe } from "@/lib/domain/production";
import type { Availability, RecipeDef } from "@/lib/domain/types";
import { bpToPctInput, fmtGFine, pctToBp } from "@/lib/format";
import { makeLookup } from "@/lib/lookup";
import { saveRecipeAction } from "@/app/actions/recipes";
import type { BaseWithComponents, PlateFormat, RecipeRow } from "@/server/catalog";

export interface BuilderCatalog {
  colors: { id: number; name: string; hex: string; active: boolean }[];
  granulometries: { id: number; name: string; active: boolean }[];
  formats: PlateFormat[];
  bases: BaseWithComponents[];
}

export function RecipeBuilder({
  recipe,
  catalog,
  available,
  mode = "edit",
}: {
  recipe?: RecipeRow;
  catalog: BuilderCatalog;
  available: Record<string, number>;
  /** "simulate" = Marketing/R&D scratchpad; saving creates a draft recipe. */
  mode?: "edit" | "simulate";
}) {
  const router = useRouter();
  const defaultFormat = catalog.formats.find((f) => f.isDefault) ?? catalog.formats[0];
  const [name, setName] = useState(recipe?.name ?? "");
  const [description, setDescription] = useState(recipe?.description ?? "");
  const [formatId, setFormatId] = useState(String(recipe?.plateFormatId ?? defaultFormat?.id ?? ""));
  const [status, setStatus] = useState<RecipeRow["status"]>(recipe?.status ?? "draft");
  const [baseId, setBaseId] = useState(recipe?.baseId ? String(recipe.baseId) : "");
  const [basePct, setBasePct] = useState(recipe ? bpToPctInput(recipe.basePctBp) : "80");
  const [rows, setRows] = useState(
    recipe?.effects.map((e) =>
      newRow({ colorId: String(e.colorId), granulometryId: String(e.granulometryId), pct: bpToPctInput(e.pctBp) }),
    ) ?? [newRow()],
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const L = useMemo(() => makeLookup(catalog), [catalog]);
  const availability = useMemo(() => new Map(Object.entries(available)) as Availability, [available]);

  const format = catalog.formats.find((f) => String(f.id) === formatId);
  const base = catalog.bases.find((b) => String(b.id) === baseId) ?? null;
  const effects = rowsToComponents(rows);
  const basePctBp = base ? pctToBp(basePct) || 0 : 0;
  const def: RecipeDef = {
    id: recipe?.id ?? -1,
    name: name || "Nova receita",
    plateWeightG: format?.weightG ?? 0,
    base: base ? { id: base.id, name: base.name, components: base.components } : null,
    basePctBp,
    effects,
  };
  const errors = validateRecipe(def);
  const totalBp = basePctBp + effects.reduce((a, e) => a + e.pctBp, 0);
  const plateG = format?.weightG ?? 0;

  const colors = catalog.colors.filter((c) => c.active || effects.some((e) => e.colorId === c.id));
  const grans = catalog.granulometries.filter((g) => g.active || effects.some((e) => e.granulometryId === g.id));

  const save = () =>
    startTransition(async () => {
      setError(null);
      const r = await saveRecipeAction(recipe?.id ?? null, {
        name,
        description,
        plateFormatId: Number(formatId),
        baseId: base?.id ?? null,
        basePctBp,
        status: mode === "simulate" ? "draft" : status,
        effects,
      });
      if (!r.ok) return setError(r.error);
      router.push(mode === "simulate" ? `/receitas/${r.data}` : "/receitas");
    });

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_24rem]">
      <Card>
        <CardHeader
          title={mode === "simulate" ? "Nova receita (simulação)" : recipe ? `Editar ${recipe.name}` : "Nova receita"}
          description={
            mode === "simulate"
              ? "Monte Base + Cores de Efeito e veja na hora quantas placas o estoque real permite."
              : "Ficha técnica: base + cores de efeito, em % do peso da placa."
          }
        />
        <CardBody className="flex flex-col gap-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nome">
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="ex.: Placa Coral" />
            </Field>
            <Field label="Formato da placa">
              <Select value={formatId} onChange={(e) => setFormatId(e.target.value)}>
                {catalog.formats
                  .filter((f) => f.active || String(f.id) === formatId)
                  .map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} — {f.widthMm}×{f.heightMm} mm, {f.weightG} g
                    </option>
                  ))}
              </Select>
            </Field>
            <Field label="Descrição" className="sm:col-span-2">
              <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={1} />
            </Field>
            {mode === "edit" && (
              <Field label="Status" hint="Somente receitas ativas aparecem por padrão nas OPs.">
                <Select value={status} onChange={(e) => setStatus(e.target.value as RecipeRow["status"])}>
                  <option value="draft">Rascunho</option>
                  <option value="active">Ativa</option>
                  <option value="archived">Arquivada</option>
                </Select>
              </Field>
            )}
          </div>

          <section className="rounded-md border border-stone-200 p-3">
            <h3 className="mb-2 text-sm font-semibold text-stone-700">1. Base</h3>
            <div className="flex flex-wrap items-end gap-3">
              <Field label="Base" className="min-w-52 flex-1">
                <Select
                  value={baseId}
                  onChange={(e) => {
                    setBaseId(e.target.value);
                    if (!e.target.value) setBasePct("0");
                    else if (basePct === "0") setBasePct("80");
                  }}
                >
                  <option value="">Sem base</option>
                  {catalog.bases
                    .filter((b) => b.active || String(b.id) === baseId)
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                </Select>
              </Field>
              {base && (
                <Field label="% da placa">
                  <Input value={basePct} onChange={(e) => setBasePct(e.target.value)} inputMode="decimal" className="w-24 text-right" />
                </Field>
              )}
              {base && (
                <div className="pb-2 text-sm text-stone-600">= {fmtGFine((plateG * basePctBp) / 10000)} por placa</div>
              )}
            </div>
            {base && (
              <div className="mt-2 flex flex-wrap gap-x-3 text-xs text-stone-500">
                {base.components.map((c) => (
                  <span key={`${c.colorId}:${c.granulometryId}`}>
                    {L.cell(c)} {(c.pctBp / 100).toLocaleString("pt-BR")}%
                  </span>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-md border border-stone-200 p-3">
            <h3 className="mb-2 text-sm font-semibold text-stone-700">2. Cores de efeito</h3>
            <CompositionEditor
              rows={rows}
              onChange={setRows}
              colors={colors}
              granulometries={grans}
              pctLabel="%"
              renderExtra={(r) => (
                <span className="w-20 text-right text-xs tabular-nums text-stone-500">
                  {fmtGFine((plateG * (pctToBp(r.pct) || 0)) / 10000)}
                </span>
              )}
            />
          </section>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <TotalIndicator totalBp={totalBp} label="Base + efeitos" />
            {errors.length > 0 && totalBp === 10000 && <span className="text-xs text-amber-700">{errors[0]}</span>}
          </div>
          {error && <Alert>{error}</Alert>}
          <div className="flex gap-2">
            <Button onClick={save} disabled={pending || errors.length > 0 || !name.trim()}>
              {pending ? "Salvando…" : mode === "simulate" ? "Salvar como receita (rascunho)" : "Salvar receita"}
            </Button>
            {mode === "edit" && (
              <Button variant="secondary" onClick={() => router.push("/receitas")}>
                Cancelar
              </Button>
            )}
          </div>
        </CardBody>
      </Card>

      <Card className="self-start lg:sticky lg:top-6">
        <CardHeader title="Simulação em tempo real" description="Estoque livre = físico − OPs aprovadas − coleções reservadas." />
        <CardBody>
          <CapacityPanel recipe={def} available={availability} L={L} />
        </CardBody>
      </Card>
    </div>
  );
}
