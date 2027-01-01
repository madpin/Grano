import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Trash2 } from "lucide-react";
import { db } from "@/db";
import { ActionForm } from "@/components/action-form";
import { Alert, Button, Card, CardHeader, ColorDot, EmptyState, Field, Input, PageHeader, PageSkeleton, Select, Table, Td, Th } from "@/components/ui";
import { fmtDate, fmtKg } from "@/lib/format";
import { makeLookup } from "@/lib/lookup";
import { requireUser } from "@/lib/session";
import { createIntake, removeIntake } from "@/app/actions/stock";
import { getCatalog } from "@/server/catalog";
import { listIntakes } from "@/server/queries";

export const metadata: Metadata = { title: "Entradas de resíduos" };

export default function Page() {
  return (
    <>
      <PageHeader
        title="Entradas de resíduos"
        description="Registro do material bruto recebido, por fornecedor e cor (triagem). Alimenta o estoque bruto e os relatórios ESG."
      />
      <Suspense fallback={<PageSkeleton />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  await requireUser();
  const [catalog, intakes] = await Promise.all([getCatalog(db), listIntakes(200)]);
  const L = makeLookup(catalog);
  const activeSuppliers = catalog.suppliers.filter((s) => s.active);
  const activeColors = catalog.colors.filter((c) => c.active);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
      <Card className="self-start">
        <CardHeader title="Nova entrada" />
        {activeSuppliers.length === 0 || activeColors.length === 0 ? (
          <div className="p-4">
            <Alert tone="amber">
              Cadastre pelo menos um fornecedor e uma cor em{" "}
              <Link href="/config" className="underline">
                Configurações
              </Link>
              .
            </Alert>
          </div>
        ) : (
          <ActionForm action={createIntake} resetOnSuccess successMessage="Entrada registrada." className="flex flex-col gap-3 p-4">
            <Field label="Fornecedor">
              <Select name="supplierId" required defaultValue="">
                <option value="" disabled>
                  Selecione…
                </option>
                {activeSuppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Cor (triagem)">
              <Select name="colorId" required defaultValue="">
                <option value="" disabled>
                  Selecione…
                </option>
                {activeColors.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Peso (kg)">
                <Input name="weightKg" inputMode="decimal" placeholder="12,5" required />
              </Field>
              <Field label="Data">
                <Input name="receivedOn" type="date" defaultValue={today} required />
              </Field>
            </div>
            <Field label="Lote / NF" hint="Opcional">
              <Input name="lotCode" />
            </Field>
            <Field label="Observações" hint="Opcional">
              <Input name="notes" />
            </Field>
            <Button type="submit">Registrar entrada</Button>
          </ActionForm>
        )}
      </Card>

      <Card>
        <CardHeader title="Entradas recentes" />
        {intakes.length === 0 ? (
          <div className="p-4">
            <EmptyState>Nenhuma entrada registrada.</EmptyState>
          </div>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Data</Th>
                <Th>Fornecedor</Th>
                <Th>Cor</Th>
                <Th className="text-right">Peso</Th>
                <Th>Lote</Th>
                <Th>Por</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {intakes.map((i) => (
                <tr key={i.id}>
                  <Td>{fmtDate(i.receivedOn)}</Td>
                  <Td>{L.supplier(i.supplierId)}</Td>
                  <Td>
                    <span className="flex items-center gap-1.5">
                      <ColorDot hex={L.color(i.colorId).hex} />
                      {L.color(i.colorId).name}
                    </span>
                  </Td>
                  <Td className="text-right tabular-nums">{fmtKg(i.weightG, 3)}</Td>
                  <Td className="text-stone-500">{i.lotCode ?? ""}</Td>
                  <Td className="text-stone-500">{i.userName ?? "—"}</Td>
                  <Td className="w-10">
                    <ActionForm action={removeIntake} confirm="Excluir esta entrada? O estoque bruto será estornado.">
                      <input type="hidden" name="id" value={i.id} />
                      <button type="submit" className="rounded p-1 text-stone-400 hover:bg-red-50 hover:text-red-600" title="Excluir">
                        <Trash2 className="size-4" />
                      </button>
                    </ActionForm>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
