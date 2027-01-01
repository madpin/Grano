import type { ConsolidatedOrder } from "./domain/production";
import { parseCellKey } from "./domain/types";

/** Serializable form of a consolidated order (Maps → arrays). */
export interface OrderSnapshot {
  premixes: ConsolidatedOrder["premixes"];
  effects: ConsolidatedOrder["effects"];
  cells: { colorId: number; granulometryId: number; grams: number }[];
  totalG: number;
  totalPlates: number;
}

export function toSnapshot(o: ConsolidatedOrder): OrderSnapshot {
  return {
    premixes: o.premixes,
    effects: o.effects,
    cells: [...o.cellTotals].map(([k, grams]) => ({ ...parseCellKey(k), grams })),
    totalG: o.totalG,
    totalPlates: o.totalPlates,
  };
}
