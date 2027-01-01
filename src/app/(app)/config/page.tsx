import type { Metadata } from "next";
import { Suspense } from "react";
import { asc } from "drizzle-orm";
import { db } from "@/db";
import { user as userTable } from "@/db/schema";
import { Badge, Card, CardHeader, Input, PageHeader, PageSkeleton, Select, Table, Th } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { SaveButton } from "@/components/save-button";
import { getCatalog } from "@/server/catalog";
import { requireUser } from "@/lib/session";
import { createUser, saveColor, saveFormat, saveGranulometry, saveSupplier, updateUser } from "@/app/actions/config";

export const metadata: Metadata = { title: "Configurações" };

export default function Page() {
  return (
    <>
      <PageHeader
        title="Configurações"
        description="Parâmetros configuráveis: catálogo de cores, peneiras, formatos de placa, fornecedores e usuários."
      />
      <Suspense fallback={<PageSkeleton />}>
        <Content />
      </Suspense>
    </>
  );
}

const check = "size-4 accent-stone-900";

async function Content() {
  const me = await requireUser();
  const catalog = await getCatalog(db);
  const users = me.role === "admin" ? await db.select().from(userTable).orderBy(asc(userTable.name)) : [];

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Card>
        <CardHeader title="Cores" description="Adicione novas tonalidades conforme chegam lotes de novos fornecedores." />
        <Table>
          <thead>
            <tr>
              <Th>Nome</Th>
              <Th className="w-20">Cor</Th>
              <Th className="w-16">Ativa</Th>
              <Th className="w-20" />
            </tr>
          </thead>
          <tbody>
            {catalog.colors.map((c) => (
              <tr key={c.id}>
                <td colSpan={4} className="!p-0">
                  <ActionForm action={saveColor} className="flex flex-wrap items-center gap-2 border-b border-stone-100 px-3 py-2">
                    <input type="hidden" name="id" value={c.id} />
                    <Input name="name" defaultValue={c.name} className="flex-1" required />
                    <input type="color" name="hex" defaultValue={c.hex} className="h-9 w-16 rounded border border-stone-300" />
                    <input type="checkbox" name="active" defaultChecked={c.active} className={`${check} mx-4`} />
                    <SaveButton />
                  </ActionForm>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
        <ActionForm action={saveColor} resetOnSuccess className="flex flex-wrap items-center gap-2 bg-stone-50 px-3 py-3">
          <Input name="name" placeholder="Nova cor (ex.: Verde Musgo)" className="flex-1" required />
          <input type="color" name="hex" defaultValue="#888888" className="h-9 w-16 rounded border border-stone-300" />
          <SaveButton label="Adicionar" />
        </ActionForm>
      </Card>

      <Card>
        <CardHeader title="Granulometrias (peneiras)" description="Tamanhos gerados pela moagem. A ordem define a exibição na matriz." />
        <Table>
          <thead>
            <tr>
              <Th className="w-16">Ordem</Th>
              <Th>Nome</Th>
              <Th>Peneira</Th>
              <Th className="w-16">Ativa</Th>
              <Th className="w-20" />
            </tr>
          </thead>
          <tbody>
            {catalog.granulometries.map((g) => (
              <tr key={g.id}>
                <td colSpan={5} className="!p-0">
                  <ActionForm action={saveGranulometry} className="flex flex-wrap items-center gap-2 border-b border-stone-100 px-3 py-2">
                    <input type="hidden" name="id" value={g.id} />
                    <Input name="sortOrder" type="number" defaultValue={g.sortOrder} className="w-16" />
                    <Input name="name" defaultValue={g.name} className="flex-1" required />
                    <Input name="sieve" defaultValue={g.sieve ?? ""} placeholder="ex.: 2–4 mm" className="flex-1" />
                    <input type="checkbox" name="active" defaultChecked={g.active} className={`${check} mx-4`} />
                    <SaveButton />
                  </ActionForm>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
        <ActionForm action={saveGranulometry} resetOnSuccess className="flex flex-wrap items-center gap-2 bg-stone-50 px-3 py-3">
          <Input name="sortOrder" type="number" defaultValue={catalog.granulometries.length + 1} className="w-16" />
          <Input name="name" placeholder="Nova granulometria" className="flex-1" required />
          <Input name="sieve" placeholder="Peneira" className="flex-1" />
          <SaveButton label="Adicionar" />
        </ActionForm>
      </Card>

      <Card>
        <CardHeader title="Formatos de placa" description="Dimensões e peso de matéria-prima por placa. O peso alimenta todos os cálculos." />
        <div className="grid grid-cols-[1fr_5rem_5rem_5rem_auto_auto_auto] gap-x-2 px-3 pt-2 text-xs font-semibold uppercase text-stone-500">
          <span>Nome</span>
          <span>Larg. mm</span>
          <span>Alt. mm</span>
          <span>Peso g</span>
          <span>Padrão</span>
          <span>Ativo</span>
          <span />
        </div>
        {catalog.formats.map((f) => (
          <ActionForm
            key={f.id}
            action={saveFormat}
            className="grid grid-cols-[1fr_5rem_5rem_5rem_auto_auto_auto] items-center gap-x-2 border-b border-stone-100 px-3 py-2"
          >
            <input type="hidden" name="id" value={f.id} />
            <Input name="name" defaultValue={f.name} required />
            <Input name="widthMm" type="number" defaultValue={f.widthMm} required />
            <Input name="heightMm" type="number" defaultValue={f.heightMm} required />
            <Input name="weightG" type="number" defaultValue={f.weightG} required />
            <input type="checkbox" name="isDefault" defaultChecked={f.isDefault} className={`${check} mx-3`} />
            <input type="checkbox" name="active" defaultChecked={f.active} className={`${check} mx-3`} />
            <SaveButton />
          </ActionForm>
        ))}
        <ActionForm
          action={saveFormat}
          resetOnSuccess
          className="grid grid-cols-[1fr_5rem_5rem_5rem_auto_auto] items-center gap-x-2 bg-stone-50 px-3 py-3"
        >
          <Input name="name" placeholder="Novo formato" required />
          <Input name="widthMm" type="number" placeholder="230" required />
          <Input name="heightMm" type="number" placeholder="230" required />
          <Input name="weightG" type="number" placeholder="500" required />
          <input type="checkbox" name="isDefault" className={`${check} mx-3`} title="Padrão" />
          <SaveButton label="Adicionar" />
        </ActionForm>
        <p className="px-3 py-2 text-xs text-stone-500">
          Alterar o peso afeta os cálculos de receitas que usam este formato (OPs aprovadas mantêm os valores congelados).
        </p>
      </Card>

      <Card>
        <CardHeader title="Fornecedores" description="Indústrias que fornecem resíduos — base para a rastreabilidade ESG." />
        {catalog.suppliers.map((s) => (
          <ActionForm key={s.id} action={saveSupplier} className="flex flex-wrap items-center gap-2 border-b border-stone-100 px-3 py-2">
            <input type="hidden" name="id" value={s.id} />
            <Input name="name" defaultValue={s.name} className="min-w-40 flex-1" required />
            <Input name="contact" defaultValue={s.contact ?? ""} placeholder="Contato" className="min-w-32 flex-1" />
            <input type="checkbox" name="active" defaultChecked={s.active} className={`${check} mx-2`} title="Ativo" />
            <SaveButton />
          </ActionForm>
        ))}
        <ActionForm action={saveSupplier} resetOnSuccess className="flex flex-wrap items-center gap-2 bg-stone-50 px-3 py-3">
          <Input name="name" placeholder="Novo fornecedor" className="min-w-40 flex-1" required />
          <Input name="contact" placeholder="Contato" className="min-w-32 flex-1" />
          <SaveButton label="Adicionar" />
        </ActionForm>
      </Card>

      {me.role === "admin" && (
        <Card className="xl:col-span-2">
          <CardHeader title="Usuários" description="Somente administradores criam contas. Operadores usam todo o sistema, exceto esta seção." />
          <div className="grid grid-cols-[1fr_1fr_9rem_12rem_auto_auto] gap-x-2 px-3 pt-2 text-xs font-semibold uppercase text-stone-500">
            <span>Nome</span>
            <span>E-mail</span>
            <span>Perfil</span>
            <span>Nova senha</span>
            <span>Ativo</span>
            <span />
          </div>
          {users.map((u) => (
            <ActionForm
              key={u.id}
              action={updateUser}
              className="grid grid-cols-[1fr_1fr_9rem_12rem_auto_auto] items-center gap-x-2 border-b border-stone-100 px-3 py-2"
            >
              <input type="hidden" name="userId" value={u.id} />
              <span className="text-sm">
                {u.name} {u.id === me.id && <Badge tone="blue">você</Badge>}
              </span>
              <span className="truncate text-sm text-stone-600">{u.email}</span>
              <Select name="role" defaultValue={u.role === "admin" ? "admin" : "user"}>
                <option value="user">Operador</option>
                <option value="admin">Administrador</option>
              </Select>
              <Input name="password" type="password" placeholder="(manter)" autoComplete="new-password" />
              <input type="checkbox" name="active" defaultChecked={!u.banned} className={`${check} mx-3`} />
              <SaveButton />
            </ActionForm>
          ))}
          <ActionForm
            action={createUser}
            resetOnSuccess
            successMessage="Usuário criado."
            className="grid grid-cols-[1fr_1fr_9rem_12rem_auto] items-center gap-x-2 bg-stone-50 px-3 py-3"
          >
            <Input name="name" placeholder="Nome" required />
            <Input name="email" type="email" placeholder="email@empresa.com" required />
            <Select name="role" defaultValue="user">
              <option value="user">Operador</option>
              <option value="admin">Administrador</option>
            </Select>
            <Input name="password" type="password" placeholder="Senha (mín. 8)" autoComplete="new-password" required />
            <SaveButton label="Criar" />
          </ActionForm>
        </Card>
      )}
    </div>
  );
}
