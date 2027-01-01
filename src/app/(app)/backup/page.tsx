import type { Metadata } from "next";
import { Suspense } from "react";
import { DatabaseBackup, Download, FileJson, ShieldCheck } from "lucide-react";
import { db } from "@/db";
import { Card, CardBody, CardHeader, EmptyState, PageHeader, PageSkeleton, buttonClass } from "@/components/ui";
import { BACKUP_FORMAT_VERSION, BACKUP_SCHEMA, BACKUP_TABLES, BACKUP_TABLE_LABELS } from "@/lib/backup-format";
import { fmtInt } from "@/lib/format";
import { requireUser } from "@/lib/session";
import { currentCounts } from "@/server/backup";
import pkg from "../../../../package.json";
import { RestorePanel } from "./restore-panel";

export const metadata: Metadata = { title: "Backup" };

export default function Page() {
  return (
    <>
      <PageHeader
        title="Backup"
        description="Exporte uma cópia completa dos dados do sistema e restaure-a quando precisar (migração, auditoria ou recuperação)."
      />
      <Suspense fallback={<PageSkeleton />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  const me = await requireUser();
  if (me.role !== "admin") {
    return <EmptyState>Apenas administradores podem exportar ou restaurar backups.</EmptyState>;
  }
  const counts = await currentCounts(db);

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Card>
        <CardHeader
          title={
            <span className="flex items-center gap-2">
              <Download className="size-4 text-emerald-600" /> Exportar backup
            </span>
          }
          description="Gera um arquivo com todos os dados do sistema neste instante."
        />
        <CardBody className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-2">
            {/* Plain <a>: a file download, not a page navigation. */}
            <a href="/api/backup" className={buttonClass("success")} download>
              <DatabaseBackup className="size-4" /> Baixar backup (.json.gz)
            </a>
            <a href="/api/backup?format=json" className={buttonClass("secondary")} download>
              <FileJson className="size-4" /> JSON legível
            </a>
          </div>
          <dl className="grid grid-cols-3 gap-3 rounded-md bg-stone-50 p-3 text-xs">
            <div>
              <dt className="text-stone-500">Formato</dt>
              <dd className="font-semibold">v{BACKUP_FORMAT_VERSION}</dd>
            </div>
            <div>
              <dt className="text-stone-500">Versão do banco</dt>
              <dd className="font-mono font-semibold">{BACKUP_SCHEMA}</dd>
            </div>
            <div>
              <dt className="text-stone-500">Sistema</dt>
              <dd className="font-semibold">Grano {pkg.version}</dd>
            </div>
          </dl>
          <div className="flex gap-2 rounded-md border border-sky-200 bg-sky-50 p-3 text-xs text-sky-900">
            <ShieldCheck className="size-4 shrink-0" />
            <p>
              O backup inclui catálogos, bases, receitas, coleções, OPs, entradas, moagens e todo o razão de estoque.{" "}
              <strong>Usuários e senhas não são incluídos</strong> — restaurar nunca desconecta ninguém nem altera acessos.
            </p>
          </div>
        </CardBody>
        <div className="border-t border-stone-100 px-4 py-3">
          <h3 className="mb-2 text-xs font-semibold tracking-wide text-stone-500 uppercase">Dados atuais</h3>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
            {BACKUP_TABLES.map((t) => (
              <div key={t} className="flex justify-between gap-2 border-b border-dotted border-stone-200 py-0.5">
                <dt className="truncate text-stone-600">{BACKUP_TABLE_LABELS[t]}</dt>
                <dd className="font-medium tabular-nums">{fmtInt(counts[t])}</dd>
              </div>
            ))}
          </dl>
        </div>
      </Card>

      <RestorePanel current={counts} />
    </div>
  );
}
