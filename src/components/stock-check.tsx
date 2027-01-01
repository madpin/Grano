import { ColorDot } from "@/components/ui";
import type { CellCheck } from "@/lib/domain/production";
import { cellKey } from "@/lib/domain/types";
import { fmtG } from "@/lib/format";
import type { Lookup } from "@/lib/lookup";
import { cn } from "@/lib/utils";

/** Demand vs available per cell. `held` flags use of stock soft-held by collections. */
export function StockCheck({ cells, L, held }: { cells: CellCheck[]; L: Lookup; held?: Record<string, number> }) {
  const sorted = [...cells].sort((a, b) => b.shortfallG - a.shortfallG || L.cell(a).localeCompare(L.cell(b)));
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-left text-xs uppercase text-stone-500">
          <th className="py-1">Material</th>
          <th className="py-1 text-right">Necessário</th>
          <th className="py-1 text-right">Disponível</th>
          <th className="py-1 text-right">Situação</th>
        </tr>
      </thead>
      <tbody>
        {sorted.map((c) => {
          const h = held?.[cellKey(c)] ?? 0;
          const eatsHeld = c.shortfallG === 0 && h > 0 && c.demandG > c.availableG - h;
          return (
            <tr key={cellKey(c)} className={cn("border-t border-stone-100", c.shortfallG > 0 && "bg-red-50")}>
              <td className="py-1.5">
                <span className="flex items-center gap-1.5">
                  <ColorDot hex={L.color(c.colorId).hex} />
                  {L.cell(c)}
                </span>
              </td>
              <td className="py-1.5 text-right tabular-nums">{fmtG(c.demandG)}</td>
              <td className="py-1.5 text-right tabular-nums">{fmtG(c.availableG)}</td>
              <td className="py-1.5 text-right text-xs">
                {c.shortfallG > 0 ? (
                  <span className="font-semibold text-red-700">Falta {fmtG(c.shortfallG)}</span>
                ) : eatsHeld ? (
                  <span className="text-violet-700" title="Usa material reservado por uma coleção no simulador">
                    OK · usa reserva de coleção
                  </span>
                ) : (
                  <span className="text-emerald-700">OK</span>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
