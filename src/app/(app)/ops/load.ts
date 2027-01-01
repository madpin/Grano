import { db } from "@/db";
import { getCatalog } from "@/server/catalog";
import { availableForOrders, getStockSnapshot } from "@/server/stock";

export async function loadOrderEditorData() {
  const [catalog, snap] = await Promise.all([getCatalog(db), getStockSnapshot(db)]);
  return {
    catalog,
    available: Object.fromEntries(availableForOrders(snap)),
    held: Object.fromEntries(snap.heldCollections),
  };
}
