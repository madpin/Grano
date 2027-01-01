"use client";

import { Plus, X } from "lucide-react";
import { Button, ColorDot, Input, Select } from "@/components/ui";
import { pctToBp } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface CompRow {
  key: string;
  colorId: string;
  granulometryId: string;
  pct: string;
}

export interface Option {
  id: number;
  name: string;
  hex?: string;
}

let counter = 0;
export const newRow = (partial: Partial<CompRow> = {}): CompRow => ({
  key: `r${++counter}`,
  colorId: "",
  granulometryId: "",
  pct: "",
  ...partial,
});

export function rowsToComponents(rows: CompRow[]) {
  return rows
    .filter((r) => r.colorId && r.granulometryId)
    .map((r) => ({ colorId: Number(r.colorId), granulometryId: Number(r.granulometryId), pctBp: pctToBp(r.pct) || 0 }));
}

export function CompositionEditor({
  rows,
  onChange,
  colors,
  granulometries,
  pctLabel = "%",
  renderExtra,
}: {
  rows: CompRow[];
  onChange: (rows: CompRow[]) => void;
  colors: Option[];
  granulometries: Option[];
  pctLabel?: string;
  renderExtra?: (row: CompRow) => React.ReactNode;
}) {
  const update = (key: string, patch: Partial<CompRow>) => onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const dupKeys = new Set<string>();
  const seen = new Set<string>();
  for (const r of rows) {
    const k = `${r.colorId}:${r.granulometryId}`;
    if (r.colorId && r.granulometryId) {
      if (seen.has(k)) dupKeys.add(k);
      seen.add(k);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {rows.map((r) => {
        const color = colors.find((c) => String(c.id) === r.colorId);
        const dup = dupKeys.has(`${r.colorId}:${r.granulometryId}`);
        return (
          <div key={r.key} className="flex flex-wrap items-center gap-2">
            <div className="flex min-w-40 flex-1 items-center gap-2">
              <ColorDot hex={color?.hex ?? "#fff"} />
              <Select value={r.colorId} onChange={(e) => update(r.key, { colorId: e.target.value })} className={cn(dup && "border-red-400")}>
                <option value="">Cor…</option>
                {colors.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <Select
              value={r.granulometryId}
              onChange={(e) => update(r.key, { granulometryId: e.target.value })}
              className={cn("w-32", dup && "border-red-400")}
            >
              <option value="">Gran…</option>
              {granulometries.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </Select>
            <div className="flex items-center gap-1">
              <Input
                value={r.pct}
                onChange={(e) => update(r.key, { pct: e.target.value })}
                inputMode="decimal"
                className="w-20 text-right"
                placeholder="0"
              />
              <span className="text-sm text-stone-500">{pctLabel}</span>
            </div>
            {renderExtra?.(r)}
            <button
              type="button"
              onClick={() => onChange(rows.filter((x) => x.key !== r.key))}
              className="rounded p-1 text-stone-400 hover:bg-stone-100 hover:text-red-600"
              title="Remover"
            >
              <X className="size-4" />
            </button>
          </div>
        );
      })}
      <div>
        <Button variant="ghost" size="sm" onClick={() => onChange([...rows, newRow()])}>
          <Plus className="size-3.5" /> Adicionar cor
        </Button>
      </div>
      {dupKeys.size > 0 && <p className="text-xs text-red-600">Há combinações cor/granulometria repetidas.</p>}
    </div>
  );
}

export function TotalIndicator({ totalBp, label = "Total" }: { totalBp: number; label?: string }) {
  const ok = totalBp === 10000;
  return (
    <div
      className={cn(
        "inline-flex items-center gap-2 rounded-md px-2.5 py-1 text-sm font-medium",
        ok ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800",
      )}
    >
      {label}: {(totalBp / 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%
      {!ok && <span className="font-normal">(deve ser 100%)</span>}
    </div>
  );
}
