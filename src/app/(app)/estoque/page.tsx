import type { Metadata } from "next";
import { Suspense } from "react";
import { db } from "@/db";
import { ActionForm } from "@/components/action-form";
import { AutoRefresh } from "@/components/auto-refresh";
import {
  Button,
  Card,
  CardHeader,
  ColorDot,
  Field,
  Input,
  PageHeader,
  PageSkeleton,
  Select,
  Table,
  Td,
  Th,
} from "@/components/ui";
import { cellKey } from "@/lib/domain/types";
import { fmtDateTime, fmtKg, fmtMass } from "@/lib/format";
import { movementKindLabel } from "@/lib/labels";
import { makeLookup } from "@/lib/lookup";
import { requireUser } from "@/lib/session";
import { cn } from "@/lib/utils";
import { createAdjustment } from "@/app/actions/stock";
import { getCatalog } from "@/server/catalog";
import { listMovements } from "@/server/queries";
import { getStockSnapshot } from "@/server/stock";

export const metadata: Metadata = { title: "Estoque" };

export default function Page() {
  return (
    <>
      <PageHeader
        title="Estoque"
        description="Matriz Cor × Granulometria em tempo real. Disponível = físico − reservado por OPs aprovadas − reservas de coleções."
      />
      <Suspense fallback={<PageSkeleton />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  await requireUser();
  const [catalog, snap, movements] = await Promise.all([getCatalog(db), getStockSnapshot(db), listMovements(60)]);
  const L = makeLookup(catalog);
  const grans = catalog.granulometries.filter(
    (g) => g.active || catalog.colors.some((c) => (snap.physical.get(cellKey({ colorId: c.id, granulometryId: g.id })) ?? 0) !== 0),
  );
  const rows = catalog.colors.filter(
    (c) =>
      c.active ||
      (snap.raw.get(c.id) ?? 0) !== 0 ||
      grans.some((g) => (snap.physical.get(cellKey({ colorId: c.id, granulometryId: g.id })) ?? 0) !== 0),
  );
  const maxAvail = Math.max(1, ...[...snap.physical.values()]);

  const cellPhys = (colorId: number, granulometryId: number) => snap.physical.get(cellKey({ colorId, granulometryId })) ?? 0;
  const colTotals = new Map(grans.map((g) => [g.id, rows.reduce((a, c) => a + cellPhys(c.id, g.id), 0)]));
  const grandRaw = rows.reduce((a, c) => a + (snap.raw.get(c.id) ?? 0), 0);

  return (
    <div className="space-y-6">
      <AutoRefresh />
      <Card>
        <CardHeader
          title="Matriz de estoque moído"
          description="Valor principal = disponível para uso. Abaixo: físico · reservado OPs · reservado coleções."
        />
        <Table className="[&_td]:text-right [&_th]:text-right">
          <thead>
            <tr>
              <Th className="!text-left">Cor</Th>
              {grans.map((g) => (
                <Th key={g.id}>
                  {g.name}
                  {g.sieve && <div className="font-normal normal-case text-stone-400">{g.sieve}</div>}
                </Th>
              ))}
              <Th>Total moído</Th>
              <Th className="bg-amber-50">Bruto (não moído)</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => {
              const rowTotal = grans.reduce((a, g) => a + cellPhys(c.id, g.id), 0);
              const raw = snap.raw.get(c.id) ?? 0;
              return (
                <tr key={c.id}>
                  <Td className="!text-left">
                    <span className="flex items-center gap-2 font-medium">
                      <ColorDot hex={c.hex} />
                      {c.name}
                    </span>
                  </Td>
                  {grans.map((g) => {
                    const k = cellKey({ colorId: c.id, granulometryId: g.id });
                    const phys = snap.physical.get(k) ?? 0;
                    const resOp = snap.reservedOp.get(k) ?? 0;
                    const held = snap.heldCollections.get(k) ?? 0;
                    const avail = phys - resOp - held;
                    const intensity = phys > 0 ? 0.08 + 0.5 * (Math.max(avail, 0) / maxAvail) : 0;
                    return (
                      <Td key={g.id} className="tabular-nums" style={{ backgroundColor: phys ? `rgba(16,185,129,${intensity})` : undefined }}>
                        {phys === 0 && resOp === 0 && held === 0 ? (
                          <span className="text-stone-300">—</span>
                        ) : (
                          <>
                            <div className={cn("font-semibold", avail < 0 ? "text-red-600" : "text-stone-900")}>{fmtMass(avail)}</div>
                            {(resOp > 0 || held > 0) && (
                              <div className="text-[11px] text-stone-500">
                                {fmtMass(phys)}
                                {resOp > 0 && <span className="text-sky-700"> · −{fmtMass(resOp)}</span>}
                                {held > 0 && <span className="text-violet-700"> · −{fmtMass(held)}</span>}
                              </div>
                            )}
                          </>
                        )}
                      </Td>
                    );
                  })}
                  <Td className="font-medium tabular-nums">{fmtKg(rowTotal)}</Td>
                  <Td className="bg-amber-50/60 tabular-nums">{raw ? fmtKg(raw) : <span className="text-stone-300">—</span>}</Td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="font-semibold">
              <Td className="!text-left">Total</Td>
              {grans.map((g) => (
                <Td key={g.id} className="tabular-nums">
                  {fmtKg(colTotals.get(g.id) ?? 0)}
                </Td>
              ))}
              <Td className="tabular-nums">{fmtKg([...colTotals.values()].reduce((a, b) => a + b, 0))}</Td>
              <Td className="bg-amber-50 tabular-nums">{fmtKg(grandRaw)}</Td>
            </tr>
          </tfoot>
        </Table>
        <div className="flex flex-wrap gap-4 px-4 py-2 text-xs text-stone-500">
          <span>
            <span className="text-sky-700">−azul</span>: reservado por OPs aprovadas
          </span>
          <span>
            <span className="text-violet-700">−violeta</span>: reserva de coleções (simulador)
          </span>
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
        <Card>
          <CardHeader title="Ajuste manual" description="Correções de inventário (perdas, contagem). Fica registrado no histórico." />
          <ActionForm action={createAdjustment} resetOnSuccess successMessage="Ajuste registrado." className="flex flex-col gap-3 p-4">
            <Field label="Cor">
              <Select name="colorId" required defaultValue="">
                <option value="" disabled>
                  Selecione…
                </option>
                {catalog.colors.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Granulometria">
              <Select name="granulometryId" required defaultValue="">
                <option value="" disabled>
                  Selecione…
                </option>
                <option value="raw">Bruto (não moído)</option>
                {catalog.granulometries.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Tipo">
                <Select name="direction" defaultValue="out">
                  <option value="out">Saída (−)</option>
                  <option value="in">Entrada (+)</option>
                </Select>
              </Field>
              <Field label="Quantidade (kg)">
                <Input name="amountKg" inputMode="decimal" placeholder="0,250" required />
              </Field>
            </div>
            <Field label="Motivo">
              <Input name="note" placeholder="ex.: contagem de inventário" required />
            </Field>
            <Button type="submit">Registrar ajuste</Button>
          </ActionForm>
        </Card>

        <Card>
          <CardHeader title="Histórico de movimentações" description="Últimos 60 lançamentos no razão de estoque." />
          <Table>
            <thead>
              <tr>
                <Th>Quando</Th>
                <Th>Tipo</Th>
                <Th>Material</Th>
                <Th className="text-right">Qtd.</Th>
                <Th>Obs.</Th>
                <Th>Por</Th>
              </tr>
            </thead>
            <tbody>
              {movements.map((m) => (
                <tr key={m.id}>
                  <Td className="whitespace-nowrap text-stone-500">{fmtDateTime(m.createdAt)}</Td>
                  <Td className="whitespace-nowrap">{movementKindLabel[m.kind]}</Td>
                  <Td>
                    <span className="flex items-center gap-1.5">
                      <ColorDot hex={L.color(m.colorId).hex} />
                      {L.color(m.colorId).name} {m.granulometryId ? L.gran(m.granulometryId) : "(bruto)"}
                    </span>
                  </Td>
                  <Td className={cn("text-right tabular-nums", m.deltaG < 0 ? "text-red-700" : "text-emerald-700")}>
                    {m.deltaG > 0 ? "+" : ""}
                    {fmtMass(m.deltaG)}
                  </Td>
                  <Td className="text-stone-500">
                    {m.note ?? (m.refType === "production_order" ? `OP-${String(m.refId).padStart(4, "0")}` : "")}
                  </Td>
                  <Td className="text-stone-500">{m.userName ?? "—"}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      </div>
    </div>
  );
}
