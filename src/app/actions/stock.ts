"use server";

import { db } from "@/db";
import { kgToG } from "@/lib/format";
import { int, runAction, str } from "@/server/action";
import { adjustStock, deleteIntake, DomainError, recordGrinding, recordIntake } from "@/server/stock";

const today = () => new Date().toISOString().slice(0, 10);

export async function createIntake(fd: FormData) {
  return runAction(async (user) => {
    const weightG = kgToG(str(fd, "weightKg"));
    if (!Number.isInteger(weightG) || weightG <= 0) throw new DomainError("Informe o peso em kg.");
    const supplierId = int(fd, "supplierId");
    const colorId = int(fd, "colorId");
    if (!supplierId || !colorId) throw new DomainError("Selecione fornecedor e cor.");
    await db.transaction((tx) =>
      recordIntake(
        tx,
        {
          supplierId,
          colorId,
          weightG,
          receivedOn: str(fd, "receivedOn") || today(),
          lotCode: str(fd, "lotCode") || null,
          notes: str(fd, "notes") || null,
        },
        user.id,
      ),
    );
  });
}

export async function removeIntake(fd: FormData) {
  return runAction(async () => {
    await db.transaction((tx) => deleteIntake(tx, int(fd, "id")));
  });
}

export async function createGrinding(fd: FormData) {
  return runAction(async (user) => {
    const colorId = int(fd, "colorId");
    if (!colorId) throw new DomainError("Selecione a cor.");
    const inputG = kgToG(str(fd, "inputKg"));
    if (!Number.isInteger(inputG) || inputG <= 0) throw new DomainError("Informe o peso de entrada em kg.");
    const outputs: { granulometryId: number; weightG: number }[] = [];
    for (const [k, v] of fd.entries()) {
      if (!k.startsWith("out_") || typeof v !== "string" || !v.trim()) continue;
      const weightG = kgToG(v);
      if (!Number.isInteger(weightG) || weightG < 0) throw new DomainError("Peso de saída inválido.");
      outputs.push({ granulometryId: Number(k.slice(4)), weightG });
    }
    await db.transaction((tx) =>
      recordGrinding(
        tx,
        { colorId, inputG, performedOn: str(fd, "performedOn") || today(), notes: str(fd, "notes") || null, outputs },
        user.id,
      ),
    );
  });
}

export async function createAdjustment(fd: FormData) {
  return runAction(async (user) => {
    const colorId = int(fd, "colorId");
    const granRaw = str(fd, "granulometryId");
    const granulometryId = granRaw === "raw" ? null : Number(granRaw);
    const sign = str(fd, "direction") === "out" ? -1 : 1;
    const deltaG = sign * kgToG(str(fd, "amountKg"));
    if (!colorId || (granulometryId !== null && !Number.isInteger(granulometryId))) {
      throw new DomainError("Selecione cor e granulometria.");
    }
    if (!Number.isInteger(deltaG)) throw new DomainError("Quantidade inválida.");
    await db.transaction((tx) => adjustStock(tx, { colorId, granulometryId, deltaG, note: str(fd, "note") }, user.id));
  });
}
