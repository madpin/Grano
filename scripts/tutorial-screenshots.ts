/**
 * Regenerates the tutorial screenshots in src/app/(app)/tutorial/shots/ (imported statically by the page).
 *
 * Runs against a *separate* demo database so real data is never touched:
 *
 *   docker compose exec db psql -U grano -c "create database grano_tutorial"
 *   export DATABASE_URL=postgres://grano:grano@localhost:5433/grano_tutorial
 *   export ADMIN_EMAIL=tutorial@grano.local ADMIN_PASSWORD=<qualquer> ADMIN_NAME="Ana Souza"
 *   pnpm db:migrate && pnpm db:seed --demo
 *   pnpm tutorial:screenshots --prepare          # adds OPs/coleção de exemplo (só em *_tutorial)
 *   pnpm build && BETTER_AUTH_URL=http://localhost:3100 pnpm start -p 3100 &
 *   TUTORIAL_URL=http://localhost:3100 pnpm tutorial:screenshots
 *
 * Login uses ADMIN_EMAIL / ADMIN_PASSWORD from the environment.
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium, type Page } from "playwright";

const OUT = path.resolve("src/app/(app)/tutorial/shots");
const BASE = process.env.TUTORIAL_URL ?? "http://localhost:3100";

async function prepare() {
  const url = process.env.DATABASE_URL ?? "";
  if (!/\/[\w-]*_tutorial(\?|$)/.test(url)) {
    throw new Error("--prepare só roda em um banco cujo nome termina em _tutorial (proteção contra dados reais).");
  }
  const { db, pool } = await import("../src/db");
  const s = await import("../src/db/schema");
  const orders = await import("../src/server/orders");

  if ((await db.select().from(s.productionOrders)).length > 0) {
    console.log("• Cenário do tutorial já preparado");
    await pool.end();
    return;
  }
  const recipes = await db.select().from(s.recipes);
  const R = Object.fromEntries(recipes.map((r) => [r.name, r.id]));
  await db.transaction(async (tx) => {
    // Concluída → alimenta o ESG e mostra a baixa no razão.
    const done = await orders.createOrder(tx, { client: "Ateliê Maré", lines: [{ recipeId: R["Placa Coral"], qty: 2 }] }, null);
    await orders.approveOrder(tx, done);
    await orders.completeOrder(tx, done, null);
    // Aprovada → reserva o estoque; exemplo da visão §4 em escala menor.
    const approved = await orders.createOrder(
      tx,
      {
        client: "Loja Aurora",
        notes: "Lançamento de verão",
        lines: [
          { recipeId: R["Placa Coral"], qty: 6 },
          { recipeId: R["Placa Abismo"], qty: 6 },
        ],
      },
      null,
    );
    await orders.approveOrder(tx, approved);
    // Rascunho.
    await orders.createOrder(tx, { client: "Estúdio Pedra", lines: [{ recipeId: R["Placa Abismo"], qty: 3 }] }, null);
    // Coleção reservada no simulador.
    const col = await orders.saveCollection(
      tx,
      null,
      {
        name: "Coleção Outono",
        description: "Simulação de lançamento",
        items: [
          { recipeId: R["Placa Coral"], qty: 4 },
          { recipeId: R["Placa Abismo"], qty: 4 },
        ],
      },
      null,
    );
    await orders.holdCollection(tx, col);
  });
  console.log("✓ Cenário do tutorial criado (OPs concluída/aprovada/rascunho + coleção reservada)");
  await pool.end();
}

/** Screenshot of <main>, cropped to maxHeight CSS px. */
async function shot(page: Page, name: string, opts: { maxHeight?: number; selector?: string } = {}) {
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  const target = page.locator(opts.selector ?? "main").first();
  const box = await target.boundingBox();
  if (!box) throw new Error(`Elemento não encontrado para ${name}`);
  const pad = opts.selector ? 12 : 0;
  await page.screenshot({
    path: path.join(OUT, `${name}.jpg`),
    type: "jpeg",
    quality: 82,
    fullPage: true,
    clip: {
      x: Math.max(0, box.x - pad),
      y: Math.max(0, box.y - pad),
      width: box.width + pad * 2,
      height: Math.min(box.height + pad * 2, opts.maxHeight ?? 1000),
    },
  });
  console.log(`✓ ${name}.jpg`);
}

async function screenshots() {
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) throw new Error("Defina ADMIN_EMAIL e ADMIN_PASSWORD do banco de tutorial.");
  mkdirSync(OUT, { recursive: true });

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, deviceScaleFactor: 2, locale: "pt-BR" });
  const go = (p: string) => page.goto(`${BASE}${p}`, { waitUntil: "networkidle" });

  await go("/login");
  await page.fill('input[type="email"]', email);
  await page.fill('input[type="password"]', password);
  await Promise.all([page.waitForURL((u) => !u.pathname.startsWith("/login")), page.click('button[type="submit"]')]);

  await go("/");
  await shot(page, "painel", { maxHeight: 820 });

  await go("/config");
  await shot(page, "config", { maxHeight: 760 });

  await go("/entradas");
  await page.selectOption('select[name="supplierId"]', { index: 1 });
  await page.selectOption('select[name="colorId"]', { label: "Vermelho" });
  await page.fill('input[name="weightKg"]', "4,5");
  await page.fill('input[name="lotCode"]', "L-2027-014");
  await shot(page, "entradas", { maxHeight: 720 });

  await go("/moagem");
  const verde = page.locator('select[name="colorId"] option', { hasText: "Verde" });
  await page.selectOption('select[name="colorId"]', (await verde.getAttribute("value"))!);
  await page.fill('input[name="inputKg"]', "2");
  const outs = page.locator('input[name^="out_"]');
  await outs.nth(2).fill("1,2");
  await outs.nth(4).fill("0,7");
  await shot(page, "moagem", { maxHeight: 820 });

  await go("/estoque");
  await shot(page, "estoque", { maxHeight: 760 });

  await go("/bases");
  await page.getByRole("link", { name: "Base Oceano" }).first().click();
  await page.waitForURL(/\/bases\/\d+/);
  await shot(page, "bases", { maxHeight: 820 });

  await go("/receitas");
  await shot(page, "receitas", { maxHeight: 620 });
  await page.getByRole("link", { name: "Placa Coral" }).first().click();
  await page.waitForURL(/\/receitas\/\d+/);
  await shot(page, "receita", { maxHeight: 900 });

  await go("/simulador");
  await page.getByText("Coleção Outono").first().click();
  await page.getByRole("button", { name: /Liberar reserva/ }).waitFor();
  await shot(page, "simulador", { maxHeight: 900 });

  await go("/ops");
  await shot(page, "ops", { maxHeight: 520 });
  await page.getByRole("link", { name: "OP-0002" }).first().click();
  await page.waitForURL(/\/ops\/\d+/);
  await shot(page, "op-aprovada", { maxHeight: 1100 });

  await go("/esg");
  await shot(page, "esg", { maxHeight: 820 });

  await go("/backup");
  await shot(page, "backup", { maxHeight: 820 });

  await browser.close();
}

// Deliberately does NOT load .env.local: everything must point at the tutorial database/server.
(async () => {
  if (process.argv.includes("--prepare")) await prepare();
  else await screenshots();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
