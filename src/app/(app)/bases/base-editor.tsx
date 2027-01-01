"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Alert, Button, Card, CardBody, CardHeader, Field, Input, Textarea } from "@/components/ui";
import { CompositionEditor, newRow, rowsToComponents, TotalIndicator, type Option } from "@/components/composition-editor";
import { validateBase } from "@/lib/domain/production";
import { cellKey } from "@/lib/domain/types";
import { bpToPctInput, fmtG, fmtKg } from "@/lib/format";
import { saveBaseAction } from "@/app/actions/recipes";
import type { BaseWithComponents } from "@/server/catalog";

export function BaseEditor({
  base,
  colors,
  granulometries,
  available,
  usedBy,
}: {
  base?: BaseWithComponents;
  colors: Option[];
  granulometries: Option[];
  available: Record<string, number>;
  usedBy: string[];
}) {
  const router = useRouter();
  const [name, setName] = useState(base?.name ?? "");
  const [description, setDescription] = useState(base?.description ?? "");
  const [rows, setRows] = useState(
    base?.components.map((c) =>
      newRow({ colorId: String(c.colorId), granulometryId: String(c.granulometryId), pct: bpToPctInput(c.pctBp) }),
    ) ?? [newRow(), newRow()],
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const components = rowsToComponents(rows);
  const totalBp = components.reduce((a, c) => a + c.pctBp, 0);
  const errors = validateBase(components);
  const colorName = (id: number) => colors.find((c) => c.id === id)?.name ?? "";
  const granName = (id: number) => granulometries.find((g) => g.id === id)?.name ?? "";

  // Max kg of this base mix that free stock allows.
  const maxBaseG =
    components.length && errors.length === 0
      ? Math.min(...components.map((c) => ((available[cellKey(c)] ?? 0) * 10000) / c.pctBp))
      : null;

  const save = () =>
    startTransition(async () => {
      setError(null);
      const r = await saveBaseAction(base?.id ?? null, { name, description, components });
      if (!r.ok) return setError(r.error);
      router.push("/bases");
    });

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <Card>
        <CardHeader title={base ? `Editar ${base.name}` : "Nova base"} description="Pré-mistura de cores/granulometrias compartilhada entre receitas." />
        <CardBody className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nome">
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="ex.: Base Oceano" />
            </Field>
            <Field label="Descrição">
              <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={1} />
            </Field>
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-stone-700">Composição da base</h3>
              <TotalIndicator totalBp={totalBp} />
            </div>
            <CompositionEditor rows={rows} onChange={setRows} colors={colors} granulometries={granulometries} pctLabel="% da base" />
          </div>
          {usedBy.length > 0 && (
            <Alert tone="blue">
              Usada por: {usedBy.join(", ")}. Alterações afetam essas receitas (OPs já aprovadas não mudam).
            </Alert>
          )}
          {error && <Alert>{error}</Alert>}
          <div className="flex gap-2">
            <Button onClick={save} disabled={pending || errors.length > 0 || !name.trim()}>
              {pending ? "Salvando…" : "Salvar base"}
            </Button>
            <Button variant="secondary" onClick={() => router.push("/bases")}>
              Cancelar
            </Button>
          </div>
        </CardBody>
      </Card>

      <Card className="self-start">
        <CardHeader title="Prévia" description="Para cada 1 kg de base:" />
        <CardBody className="flex flex-col gap-2 text-sm">
          {components.map((c) => (
            <div key={cellKey(c)} className="flex justify-between">
              <span>
                {colorName(c.colorId)} {granName(c.granulometryId)}
              </span>
              <span className="tabular-nums">{fmtG((1000 * c.pctBp) / 10000)}</span>
            </div>
          ))}
          {errors.length > 0 && <p className="text-xs text-amber-700">{errors[0]}</p>}
          {maxBaseG !== null && (
            <div className="mt-2 rounded-md bg-stone-50 p-2 text-stone-700">
              Estoque livre permite preparar até <strong>{fmtKg(Math.floor(maxBaseG))}</strong> desta base.
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
