"use client";

import { AlertTriangle } from "lucide-react";
import { ColorDot } from "@/components/ui";
import { maxCapacity } from "@/lib/domain/production";
import { cellKey, type Availability, type RecipeDef } from "@/lib/domain/types";
import { fmtGFine, fmtInt, fmtMass } from "@/lib/format";
import type { Lookup } from "@/lib/lookup";
import { cn } from "@/lib/utils";

/** Live "how many plates can I make" panel with bottleneck highlighting. */
export function CapacityPanel({ recipe, available, L }: { recipe: RecipeDef; available: Availability; L: Lookup }) {
  const cap = maxCapacity(recipe, available);
  const bottleneckKeys = new Set(cap.bottlenecks.map(cellKey));

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-lg bg-stone-900 p-4 text-white">
        <div className="text-xs uppercase tracking-wide text-stone-400">Capacidade máxima com o estoque livre</div>
        <div className="mt-1 text-4xl font-semibold tabular-nums">
          {cap.maxPlates === null ? "—" : fmtInt(cap.maxPlates)}
          <span className="ml-2 text-base font-normal text-stone-300">placas</span>
        </div>
        {cap.bottlenecks.length > 0 && (
          <div className="mt-2 flex items-center gap-1.5 text-sm text-amber-300">
            <AlertTriangle className="size-4" />
            Gargalo: {cap.bottlenecks.map((b) => L.cell(b)).join(", ")}
          </div>
        )}
      </div>
      {cap.cells.length > 0 && (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase text-stone-500">
              <th className="py-1">Material</th>
              <th className="py-1 text-right">g/placa</th>
              <th className="py-1 text-right">Livre</th>
              <th className="py-1 text-right">Placas</th>
            </tr>
          </thead>
          <tbody>
            {cap.cells.map((c) => {
              const bn = bottleneckKeys.has(cellKey(c));
              return (
                <tr key={cellKey(c)} className={cn("border-t border-stone-100", bn && "bg-amber-50 font-medium")}>
                  <td className="py-1.5">
                    <span className="flex items-center gap-1.5">
                      <ColorDot hex={L.color(c.colorId).hex} />
                      {L.cell(c)}
                    </span>
                  </td>
                  <td className="py-1.5 text-right tabular-nums">{fmtGFine(c.perPlateG)}</td>
                  <td className="py-1.5 text-right tabular-nums">{fmtMass(c.availableG)}</td>
                  <td className={cn("py-1.5 text-right tabular-nums", bn && "text-amber-800")}>{fmtInt(c.maxPlates)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
