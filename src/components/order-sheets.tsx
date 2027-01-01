import { ColorDot } from "@/components/ui";
import { fmtG, fmtKg } from "@/lib/format";
import type { Lookup } from "@/lib/lookup";
import type { OrderSnapshot } from "@/lib/order-snapshot";

/** Picking list: Etapa 1 (base pre-mix) and Etapa 2 (effect pots). Pure, renders anywhere. */
export function OrderSheets({ snapshot, L }: { snapshot: OrderSnapshot; L: Lookup }) {
  return (
    <div className="flex flex-col gap-6">
      <section>
        <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-stone-500">Etapa 1 · Preparo de base (mistura prévia)</h3>
        {snapshot.premixes.length === 0 ? (
          <p className="text-sm text-stone-500">Nenhuma receita desta OP usa base.</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {snapshot.premixes.map((p) => (
              <div key={p.baseId} className="break-inside-avoid rounded-lg border border-stone-300 p-3">
                <div className="flex items-baseline justify-between">
                  <div className="font-semibold">{p.baseName}</div>
                  <div className="text-lg font-semibold tabular-nums">{fmtG(p.totalG)}</div>
                </div>
                <div className="mb-2 text-xs text-stone-500">
                  Misturar de uma única vez · usada em{" "}
                  {p.usage.map((u) => `${L.recipe(u.recipeId)} (${u.qty} pl. · ${fmtG(u.grams)})`).join(", ")}
                </div>
                <table className="w-full text-sm">
                  <tbody>
                    {p.components.map((c) => (
                      <tr key={`${c.colorId}:${c.granulometryId}`} className="border-t border-stone-100">
                        <td className="py-1.5">
                          <span className="flex items-center gap-1.5">
                            <span className="inline-block size-4 rounded border border-stone-400 print:block" />
                            <ColorDot hex={L.color(c.colorId).hex} />
                            {L.cell(c)}
                          </span>
                        </td>
                        <td className="py-1.5 text-right font-medium tabular-nums">{fmtG(c.grams)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-stone-500">Etapa 2 · Separação das cores de efeito (por receita)</h3>
        <div className="grid gap-3 md:grid-cols-2">
          {snapshot.effects.map((e) => {
            const premix = snapshot.premixes.find((p) => p.usage.some((u) => u.recipeId === e.recipeId));
            const baseUse = premix?.usage.find((u) => u.recipeId === e.recipeId);
            return (
              <div key={e.recipeId} className="break-inside-avoid rounded-lg border border-stone-300 p-3">
                <div className="flex items-baseline justify-between">
                  <div className="font-semibold">{e.recipeName}</div>
                  <div className="text-sm text-stone-600">{e.qty} placas</div>
                </div>
                {baseUse && premix && (
                  <div className="mb-1 text-xs text-stone-500">
                    + {fmtG(baseUse.grams)} de {premix.baseName} (da Etapa 1)
                  </div>
                )}
                <table className="w-full text-sm">
                  <tbody>
                    {e.items.length === 0 && (
                      <tr>
                        <td className="py-1.5 text-stone-500">Sem cores de efeito.</td>
                      </tr>
                    )}
                    {e.items.map((c) => (
                      <tr key={`${c.colorId}:${c.granulometryId}`} className="border-t border-stone-100">
                        <td className="py-1.5">
                          <span className="flex items-center gap-1.5">
                            <span className="inline-block size-4 rounded border border-stone-400" />
                            <ColorDot hex={L.color(c.colorId).hex} />
                            Pote: {L.cell(c)}
                          </span>
                        </td>
                        <td className="py-1.5 text-right font-medium tabular-nums">{fmtG(c.grams)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })}
        </div>
      </section>

      <section className="rounded-lg bg-stone-100 p-3 text-sm">
        <strong>Total:</strong> {snapshot.totalPlates} placas · {fmtKg(snapshot.totalG)} de matéria-prima reciclada
      </section>
    </div>
  );
}
