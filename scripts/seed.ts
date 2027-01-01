/**
 * Seeds base configuration and the first admin account.
 *   pnpm db:seed          → catalogs (7 granulometries, 230×230/500g) + admin
 *   pnpm db:seed --demo   → also demo colors, supplier, stock, Base Oceano and
 *                           the Coral/Abismo recipes from visao.md §4
 */
import { config } from "dotenv";
config({ path: ".env.local" });
config();

async function main() {
  const { db, pool } = await import("../src/db");
  const schema = await import("../src/db/schema");
  const { auth } = await import("../src/lib/auth");
  const { eq } = await import("drizzle-orm");
  const demo = process.argv.includes("--demo");

  // Granulometries
  if ((await db.select().from(schema.granulometries)).length === 0) {
    await db.insert(schema.granulometries).values(
      Array.from({ length: 7 }, (_, i) => ({ name: `Tam. ${i + 1}`, sortOrder: i + 1 })),
    );
    console.log("✓ 7 granulometrias criadas");
  }

  // Plate format
  if ((await db.select().from(schema.plateFormats)).length === 0) {
    await db.insert(schema.plateFormats).values({
      name: "Padrão 230×230",
      widthMm: 230,
      heightMm: 230,
      weightG: 500,
      isDefault: true,
    });
    console.log("✓ Formato de placa 230×230 mm / 500 g criado");
  }

  // Admin
  const email = process.env.ADMIN_EMAIL?.toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (email && password) {
    const existing = await db.select().from(schema.user).where(eq(schema.user.email, email));
    if (existing.length === 0) {
      await auth.api.createUser({
        body: { email, password, name: process.env.ADMIN_NAME || "Administrador", role: "admin" },
      });
      console.log(`✓ Administrador ${email} criado`);
    } else {
      console.log(`• Administrador ${email} já existe`);
    }
  } else {
    console.log("• ADMIN_EMAIL/ADMIN_PASSWORD não definidos — nenhum usuário criado");
  }

  if (demo) await seedDemo();

  await pool.end();
}

async function seedDemo() {
  const { db } = await import("../src/db");
  const s = await import("../src/db/schema");
  const { recordIntake, recordGrinding } = await import("../src/server/stock");
  const { saveBase, saveRecipe } = await import("../src/server/catalog");

  if ((await db.select().from(s.colors)).length > 0) {
    console.log("• Cores já existem — dados de demonstração ignorados");
    return;
  }

  const colorDefs: [string, string][] = [
    ["Cristal", "#e8eef2"],
    ["Azul", "#1f5fa8"],
    ["Laranja", "#f28c28"],
    ["Branco", "#fafafa"],
    ["Preto", "#1a1a1a"],
    ["Dourado", "#c9a227"],
    ["Verde", "#2e8b57"],
    ["Vermelho", "#c0392b"],
  ];
  const colorRows = await db
    .insert(s.colors)
    .values(colorDefs.map(([name, hex]) => ({ name, hex })))
    .returning();
  const C = Object.fromEntries(colorRows.map((c) => [c.name, c.id]));
  const grans = await db.select().from(s.granulometries);
  const T = Object.fromEntries(grans.map((g) => [g.name, g.id]));
  const [format] = await db.select().from(s.plateFormats);

  const [sup1, sup2] = await db
    .insert(s.suppliers)
    .values([{ name: "Indústria Ótica Alfa" }, { name: "Fábrica de Botões Beta" }])
    .returning();

  const today = new Date().toISOString().slice(0, 10);
  await db.transaction(async (tx) => {
    const intake = async (supplierId: number, color: string, kg: number) =>
      recordIntake(tx, { supplierId, colorId: C[color], weightG: kg * 1000, receivedOn: today }, null);
    await intake(sup1.id, "Cristal", 20);
    await intake(sup1.id, "Azul", 8);
    await intake(sup2.id, "Laranja", 3);
    await intake(sup2.id, "Branco", 2);
    await intake(sup1.id, "Preto", 3);
    await intake(sup2.id, "Dourado", 1);
    await intake(sup2.id, "Verde", 2);

    const grind = async (color: string, inKg: number, outs: [string, number][]) =>
      recordGrinding(
        tx,
        {
          colorId: C[color],
          inputG: inKg * 1000,
          performedOn: today,
          outputs: outs.map(([g, grams]) => ({ granulometryId: T[g], weightG: grams })),
        },
        null,
      );
    await grind("Cristal", 18, [["Tam. 4", 14000], ["Tam. 2", 3500]]);
    await grind("Azul", 7, [["Tam. 4", 6000], ["Tam. 6", 800]]);
    await grind("Laranja", 2, [["Tam. 3", 1800]]);
    await grind("Branco", 2, [["Tam. 1", 1900]]);
    await grind("Preto", 3, [["Tam. 5", 2000], ["Tam. 7", 900]]);
    await grind("Dourado", 1, [["Tam. 2", 450], ["Tam. 1", 500]]);

    const baseId = await saveBase(tx, null, {
      name: "Base Oceano",
      description: "Cristal + Azul (ex. visão §4)",
      components: [
        { colorId: C.Cristal, granulometryId: T["Tam. 4"], pctBp: 7000 },
        { colorId: C.Azul, granulometryId: T["Tam. 4"], pctBp: 3000 },
      ],
    });
    await saveRecipe(
      tx,
      null,
      {
        name: "Placa Coral",
        plateFormatId: format.id,
        baseId,
        basePctBp: 8000,
        status: "active",
        effects: [
          { colorId: C.Laranja, granulometryId: T["Tam. 3"], pctBp: 1200 },
          { colorId: C.Branco, granulometryId: T["Tam. 1"], pctBp: 800 },
        ],
      },
      null,
    );
    await saveRecipe(
      tx,
      null,
      {
        name: "Placa Abismo",
        plateFormatId: format.id,
        baseId,
        basePctBp: 8000,
        status: "active",
        effects: [
          { colorId: C.Preto, granulometryId: T["Tam. 5"], pctBp: 1600 },
          { colorId: C.Dourado, granulometryId: T["Tam. 2"], pctBp: 400 },
        ],
      },
      null,
    );
  });
  console.log("✓ Dados de demonstração criados (Base Oceano, Placa Coral, Placa Abismo, estoque)");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
