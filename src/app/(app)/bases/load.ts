import { db } from "@/db";
import { getCatalog } from "@/server/catalog";
import { availableForSimulation, getStockSnapshot } from "@/server/stock";

export async function loadEditorData() {
  const [catalog, snap] = await Promise.all([getCatalog(db), getStockSnapshot(db)]);
  return {
    catalog,
    available: Object.fromEntries(availableForSimulation(snap)),
    colors: catalog.colors.filter((c) => c.active).map((c) => ({ id: c.id, name: c.name, hex: c.hex })),
    granulometries: catalog.granulometries.filter((g) => g.active).map((g) => ({ id: g.id, name: g.name })),
  };
}
