"use client";

import { useState } from "react";
import { ActionForm } from "@/components/action-form";
import { Button, Field, Input, Select } from "@/components/ui";
import { fmtKg, kgToG } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ActionResult } from "@/server/action";

export function GrindingForm({
  action,
  colors,
  granulometries,
}: {
  action: (fd: FormData) => Promise<ActionResult>;
  colors: { id: number; name: string; rawG: number }[];
  granulometries: { id: number; name: string; sieve: string | null }[];
}) {
  const [colorId, setColorId] = useState("");
  const [input, setInput] = useState("");
  const [outs, setOuts] = useState<Record<number, string>>({});
  const today = new Date().toISOString().slice(0, 10);

  const rawG = colors.find((c) => String(c.id) === colorId)?.rawG ?? 0;
  const inputG = kgToG(input);
  const outG = Object.values(outs).reduce((a, v) => a + (Number.isFinite(kgToG(v)) ? kgToG(v) : 0), 0);
  const lossG = Number.isFinite(inputG) ? inputG - outG : NaN;

  return (
    <ActionForm
      action={action}
      successMessage="Moagem registrada."
      onSuccess={() => {
        setInput("");
        setOuts({});
      }}
      className="flex flex-col gap-3 p-4"
    >
      <Field label="Cor" hint={colorId ? `Estoque bruto disponível: ${fmtKg(rawG, 3)}` : undefined}>
        <Select name="colorId" required value={colorId} onChange={(e) => setColorId(e.target.value)}>
          <option value="" disabled>
            Selecione…
          </option>
          {colors.map((c) => (
            <option key={c.id} value={c.id} disabled={c.rawG <= 0}>
              {c.name} — {fmtKg(c.rawG)}
            </option>
          ))}
        </Select>
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Entrada no moinho (kg)">
          <Input name="inputKg" inputMode="decimal" required value={input} onChange={(e) => setInput(e.target.value)} />
        </Field>
        <Field label="Data">
          <Input name="performedOn" type="date" defaultValue={today} required />
        </Field>
      </div>
      {colorId && Number.isFinite(inputG) && inputG > rawG && (
        <p className="text-xs text-red-600">Entrada maior que o estoque bruto disponível.</p>
      )}

      <div className="rounded-md border border-stone-200">
        <div className="border-b border-stone-100 bg-stone-50 px-3 py-1.5 text-xs font-semibold uppercase text-stone-500">
          Produção por peneira (kg)
        </div>
        <div className="grid grid-cols-2 gap-2 p-3">
          {granulometries.map((g) => (
            <label key={g.id} className="flex items-center gap-2 text-sm">
              <span className="w-16 shrink-0 text-stone-700" title={g.sieve ?? undefined}>
                {g.name}
              </span>
              <Input
                name={`out_${g.id}`}
                inputMode="decimal"
                value={outs[g.id] ?? ""}
                onChange={(e) => setOuts((o) => ({ ...o, [g.id]: e.target.value }))}
                placeholder="0"
              />
            </label>
          ))}
        </div>
        <div className="flex justify-between border-t border-stone-100 px-3 py-2 text-sm">
          <span>
            Produzido: <strong className="tabular-nums">{fmtKg(outG, 3)}</strong>
          </span>
          <span className={cn(lossG < 0 ? "text-red-600" : "text-stone-600")}>
            Perda:{" "}
            <strong className="tabular-nums">
              {Number.isFinite(lossG) ? `${fmtKg(lossG, 3)}${inputG > 0 ? ` (${((lossG / inputG) * 100).toFixed(1)}%)` : ""}` : "—"}
            </strong>
          </span>
        </div>
      </div>
      <Field label="Observações" hint="Opcional">
        <Input name="notes" />
      </Field>
      <Button type="submit">Registrar moagem</Button>
    </ActionForm>
  );
}
