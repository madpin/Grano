"use server";

import { db } from "@/db";
import { runAction, type ActionResult } from "@/server/action";
import {
  approveOrder,
  cancelOrder,
  completeOrder,
  createOrder,
  deleteDraftOrder,
  updateDraftOrder,
  type LineInput,
} from "@/server/orders";

interface OrderInput {
  client?: string | null;
  notes?: string | null;
  lines: LineInput[];
}

export async function createOrderAction(input: OrderInput) {
  return runAction((user) => db.transaction((tx) => createOrder(tx, input, user.id)));
}

export async function updateOrderAction(id: number, input: OrderInput) {
  return runAction(() => db.transaction((tx) => updateDraftOrder(tx, id, input)));
}

export async function approveOrderAction(id: number): Promise<ActionResult> {
  const r = await runAction(() => db.transaction((tx) => approveOrder(tx, id)));
  if (r.ok && r.data && !r.data.ok) {
    return { ok: false, error: "Estoque insuficiente para aprovar esta OP.", shortages: r.data.shortages };
  }
  return r;
}

export async function completeOrderAction(id: number) {
  return runAction((user) => db.transaction((tx) => completeOrder(tx, id, user.id)));
}

export async function cancelOrderAction(id: number) {
  return runAction(() => db.transaction((tx) => cancelOrder(tx, id)));
}

export async function deleteOrderAction(id: number) {
  return runAction(() => db.transaction((tx) => deleteDraftOrder(tx, id)));
}
