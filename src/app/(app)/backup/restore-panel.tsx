"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { FileArchive, TriangleAlert, Upload } from "lucide-react";
import { Alert, Button, Card, CardBody, CardHeader, Input } from "@/components/ui";
import {
  BACKUP_TABLES,
  BACKUP_TABLE_LABELS,
  BackupFormatError,
  parseBackup,
  type Backup,
  type BackupTable,
} from "@/lib/backup-format";
import { fmtDateTime, fmtInt } from "@/lib/format";
import { cn } from "@/lib/utils";

const CONFIRM_WORD = "RESTAURAR";

async function readFileText(file: File): Promise<string> {
  const head = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  if (head[0] === 0x1f && head[1] === 0x8b) {
    return new Response(file.stream().pipeThrough(new DecompressionStream("gzip"))).text();
  }
  return file.text();
}

async function gzip(text: string): Promise<Blob> {
  return new Response(new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"))).blob();
}

export function RestorePanel({ current }: { current: Record<BackupTable, number> }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ name: string; text: string; backup: Backup } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [confirm, setConfirm] = useState("");
  const [pending, startTransition] = useTransition();
  const [dragging, setDragging] = useState(false);

  async function pick(f: File | undefined) {
    setError(null);
    setDone(null);
    setFile(null);
    setConfirm("");
    if (!f) {
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    try {
      const text = await readFileText(f);
      setFile({ name: f.name, text, backup: parseBackup(JSON.parse(text)) });
    } catch (e) {
      setError(e instanceof BackupFormatError ? e.message : "Não foi possível ler o arquivo. Use o .json ou .json.gz exportado pelo Grano.");
    }
  }

  function restore() {
    if (!file) return;
    startTransition(async () => {
      setError(null);
      try {
        const res = await fetch("/api/backup", {
          method: "POST",
          headers: { "content-type": "application/gzip", "x-grano-confirm": CONFIRM_WORD },
          body: await gzip(file.text),
        });
        const body = (await res.json().catch(() => ({}))) as { error?: string; unlinkedAuthors?: number };
        if (!res.ok) {
          setError(body.error ?? `Falha ao restaurar (HTTP ${res.status}).`);
          return;
        }
        void pick(undefined);
        setDone(
          `Backup de ${fmtDateTime(file.backup.exportedAt)} restaurado com sucesso.` +
            (body.unlinkedAuthors
              ? ` ${fmtInt(body.unlinkedAuthors)} registro(s) tinham autores que não existem neste sistema e ficaram sem autor.`
              : ""),
        );
        router.refresh();
      } catch {
        setError("Falha de conexão durante a restauração. Verifique os dados antes de tentar de novo.");
      }
    });
  }

  const b = file?.backup;

  return (
    <Card>
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            <Upload className="size-4 text-amber-600" /> Restaurar backup
          </span>
        }
        description="Substitui todos os dados atuais pelos do arquivo. A operação é atômica: se algo falhar, nada é alterado."
      />
      <CardBody className="flex flex-col gap-4">
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            void pick(e.dataTransfer.files[0]);
          }}
          className={cn(
            "flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed p-6 text-center text-sm transition-colors",
            dragging ? "border-emerald-500 bg-emerald-50" : "border-stone-300 hover:border-stone-400 hover:bg-stone-50",
          )}
        >
          <FileArchive className="size-8 text-stone-400" />
          <span className="font-medium text-stone-700">{file ? file.name : "Arraste o arquivo aqui ou clique para escolher"}</span>
          <span className="text-xs text-stone-500">.json.gz ou .json exportado pelo Grano</span>
          <input
            ref={inputRef}
            type="file"
            accept=".json,.gz,application/json,application/gzip"
            className="sr-only"
            onChange={(e) => void pick(e.target.files?.[0])}
          />
        </label>

        {error && <Alert>{error}</Alert>}
        {done && <Alert tone="green">{done}</Alert>}

        {b && (
          <>
            <dl className="grid grid-cols-2 gap-3 rounded-md bg-stone-50 p-3 text-xs sm:grid-cols-4">
              <div>
                <dt className="text-stone-500">Exportado em</dt>
                <dd className="font-semibold">{fmtDateTime(b.exportedAt)}</dd>
              </div>
              <div>
                <dt className="text-stone-500">Por</dt>
                <dd className="font-semibold">{b.exportedBy ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-stone-500">Formato / banco</dt>
                <dd className="font-semibold">
                  v{b.formatVersion} · <span className="font-mono">{b.schema}</span>
                </dd>
              </div>
              <div>
                <dt className="text-stone-500">Sistema</dt>
                <dd className="font-semibold">
                  {b.app.name} {b.app.version}
                </dd>
              </div>
            </dl>

            <div className="overflow-hidden rounded-md border border-stone-200">
              <table className="w-full text-sm">
                <thead className="bg-stone-50 text-xs text-stone-500 uppercase">
                  <tr>
                    <th className="px-3 py-1.5 text-left font-semibold">Tabela</th>
                    <th className="px-3 py-1.5 text-right font-semibold">Atual</th>
                    <th className="px-3 py-1.5 text-right font-semibold">No backup</th>
                  </tr>
                </thead>
                <tbody>
                  {BACKUP_TABLES.map((t) => {
                    const diff = b.counts[t] !== current[t];
                    return (
                      <tr key={t} className="border-t border-stone-100">
                        <td className="px-3 py-1 text-stone-600">{BACKUP_TABLE_LABELS[t]}</td>
                        <td className="px-3 py-1 text-right text-stone-500 tabular-nums">{fmtInt(current[t])}</td>
                        <td className={cn("px-3 py-1 text-right tabular-nums", diff && "font-semibold text-amber-700")}>
                          {fmtInt(b.counts[t])}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" />
              <div className="flex flex-col gap-2">
                <p>
                  <strong>Todos os dados atuais serão substituídos</strong> pelos do backup (estoque, OPs, receitas, catálogos…).
                  Recomendamos baixar um backup atual antes de continuar.
                </p>
                <label className="flex flex-wrap items-center gap-2">
                  Digite <code className="rounded bg-white px-1.5 py-0.5 font-bold">{CONFIRM_WORD}</code> para confirmar:
                  <Input value={confirm} onChange={(e) => setConfirm(e.target.value)} className="w-40" autoComplete="off" />
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="secondary" disabled={pending} onClick={() => void pick(undefined)}>
                Cancelar
              </Button>
              <Button variant="danger" disabled={pending || confirm.trim().toUpperCase() !== CONFIRM_WORD} onClick={restore}>
                <Upload className="size-4" /> {pending ? "Restaurando…" : "Restaurar backup"}
              </Button>
            </div>
          </>
        )}
      </CardBody>
    </Card>
  );
}
