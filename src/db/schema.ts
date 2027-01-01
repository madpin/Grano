import { relations, sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());
const id = () => integer("id").primaryKey().generatedAlwaysAsIdentity();

// ---------------------------------------------------------------------------
// Auth (better-auth core + admin plugin). Column names follow better-auth.
// ---------------------------------------------------------------------------

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  role: text("role"),
  banned: boolean("banned").default(false),
  banReason: text("ban_reason"),
  banExpires: timestamp("ban_expires", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    impersonatedBy: text("impersonated_by"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("session_user_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("account_user_idx").on(t.userId)],
);

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// ---------------------------------------------------------------------------
// Configuration catalogs
// ---------------------------------------------------------------------------

export const colors = pgTable("colors", {
  id: id(),
  name: text("name").notNull().unique(),
  hex: text("hex").notNull().default("#cccccc"),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

export const granulometries = pgTable("granulometries", {
  id: id(),
  name: text("name").notNull().unique(),
  /** Free-text sieve description, e.g. "2–4 mm". */
  sieve: text("sieve"),
  sortOrder: integer("sort_order").notNull().default(0),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

export const plateFormats = pgTable(
  "plate_formats",
  {
    id: id(),
    name: text("name").notNull().unique(),
    widthMm: integer("width_mm").notNull(),
    heightMm: integer("height_mm").notNull(),
    weightG: integer("weight_g").notNull(),
    isDefault: boolean("is_default").notNull().default(false),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [check("plate_weight_positive", sql`${t.weightG} > 0`)],
);

export const suppliers = pgTable("suppliers", {
  id: id(),
  name: text("name").notNull().unique(),
  contact: text("contact"),
  notes: text("notes"),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

// ---------------------------------------------------------------------------
// Intake & grinding
// ---------------------------------------------------------------------------

export const rawIntakes = pgTable(
  "raw_intakes",
  {
    id: id(),
    supplierId: integer("supplier_id")
      .notNull()
      .references(() => suppliers.id),
    colorId: integer("color_id")
      .notNull()
      .references(() => colors.id),
    weightG: integer("weight_g").notNull(),
    receivedOn: date("received_on").notNull(),
    lotCode: text("lot_code"),
    notes: text("notes"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [check("intake_weight_positive", sql`${t.weightG} > 0`)],
);

export const grindingRuns = pgTable(
  "grinding_runs",
  {
    id: id(),
    colorId: integer("color_id")
      .notNull()
      .references(() => colors.id),
    inputG: integer("input_g").notNull(),
    performedOn: date("performed_on").notNull(),
    notes: text("notes"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [check("grinding_input_positive", sql`${t.inputG} > 0`)],
);

export const grindingOutputs = pgTable("grinding_outputs", {
  id: id(),
  runId: integer("run_id")
    .notNull()
    .references(() => grindingRuns.id, { onDelete: "cascade" }),
  granulometryId: integer("granulometry_id")
    .notNull()
    .references(() => granulometries.id),
  weightG: integer("weight_g").notNull(),
});

// ---------------------------------------------------------------------------
// Stock ledger & reservations
// ---------------------------------------------------------------------------

export const movementKind = pgEnum("movement_kind", [
  "raw_intake", // + raw (unground) stock of a color
  "grind_raw_out", // − raw stock consumed by grinding
  "grind_output", // + ground stock per granulometry
  "adjustment", // ± manual correction
  "op_consume", // − consumed by a completed production order
]);

export const stockMovements = pgTable(
  "stock_movements",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    kind: movementKind("kind").notNull(),
    colorId: integer("color_id")
      .notNull()
      .references(() => colors.id),
    /** NULL = raw (unground) material. */
    granulometryId: integer("granulometry_id").references(() => granulometries.id),
    deltaG: integer("delta_g").notNull(),
    refType: text("ref_type"),
    refId: integer("ref_id"),
    note: text("note"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [
    index("movements_cell_idx").on(t.colorId, t.granulometryId),
    index("movements_ref_idx").on(t.refType, t.refId),
  ],
);

export const reservationSource = pgEnum("reservation_source", ["op", "collection"]);

export const stockReservations = pgTable(
  "stock_reservations",
  {
    id: id(),
    sourceType: reservationSource("source_type").notNull(),
    sourceId: integer("source_id").notNull(),
    colorId: integer("color_id")
      .notNull()
      .references(() => colors.id),
    granulometryId: integer("granulometry_id")
      .notNull()
      .references(() => granulometries.id),
    grams: integer("grams").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("reservations_source_idx").on(t.sourceType, t.sourceId)],
);

// ---------------------------------------------------------------------------
// Product engineering
// ---------------------------------------------------------------------------

export const bases = pgTable("bases", {
  id: id(),
  name: text("name").notNull().unique(),
  description: text("description"),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const baseComponents = pgTable(
  "base_components",
  {
    id: id(),
    baseId: integer("base_id")
      .notNull()
      .references(() => bases.id, { onDelete: "cascade" }),
    colorId: integer("color_id")
      .notNull()
      .references(() => colors.id),
    granulometryId: integer("granulometry_id")
      .notNull()
      .references(() => granulometries.id),
    pctBp: integer("pct_bp").notNull(),
  },
  (t) => [uniqueIndex("base_component_cell_uq").on(t.baseId, t.colorId, t.granulometryId)],
);

export const recipeStatus = pgEnum("recipe_status", ["draft", "active", "archived"]);

export const recipes = pgTable("recipes", {
  id: id(),
  name: text("name").notNull().unique(),
  description: text("description"),
  plateFormatId: integer("plate_format_id")
    .notNull()
    .references(() => plateFormats.id),
  baseId: integer("base_id").references(() => bases.id),
  basePctBp: integer("base_pct_bp").notNull().default(0),
  status: recipeStatus("status").notNull().default("draft"),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const recipeEffects = pgTable(
  "recipe_effects",
  {
    id: id(),
    recipeId: integer("recipe_id")
      .notNull()
      .references(() => recipes.id, { onDelete: "cascade" }),
    colorId: integer("color_id")
      .notNull()
      .references(() => colors.id),
    granulometryId: integer("granulometry_id")
      .notNull()
      .references(() => granulometries.id),
    pctBp: integer("pct_bp").notNull(),
  },
  (t) => [uniqueIndex("recipe_effect_cell_uq").on(t.recipeId, t.colorId, t.granulometryId)],
);

// ---------------------------------------------------------------------------
// Collections (Marketing simulations) & production orders
// ---------------------------------------------------------------------------

export const collectionStatus = pgEnum("collection_status", ["draft", "held", "converted", "archived"]);

export const collections = pgTable("collections", {
  id: id(),
  name: text("name").notNull(),
  description: text("description"),
  status: collectionStatus("status").notNull().default("draft"),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const collectionItems = pgTable("collection_items", {
  id: id(),
  collectionId: integer("collection_id")
    .notNull()
    .references(() => collections.id, { onDelete: "cascade" }),
  recipeId: integer("recipe_id")
    .notNull()
    .references(() => recipes.id),
  qty: integer("qty").notNull(),
});

export const opStatus = pgEnum("op_status", ["draft", "approved", "completed", "cancelled"]);

export const productionOrders = pgTable("production_orders", {
  id: id(),
  code: text("code").notNull().unique(),
  client: text("client"),
  notes: text("notes"),
  status: opStatus("status").notNull().default("draft"),
  collectionId: integer("collection_id").references(() => collections.id, { onDelete: "set null" }),
  /** Frozen consolidated order (premixes, picking, names) set on approval. */
  snapshot: jsonb("snapshot"),
  totalG: integer("total_g"),
  totalPlates: integer("total_plates"),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
});

export const opLines = pgTable("op_lines", {
  id: id(),
  opId: integer("op_id")
    .notNull()
    .references(() => productionOrders.id, { onDelete: "cascade" }),
  recipeId: integer("recipe_id")
    .notNull()
    .references(() => recipes.id),
  qty: integer("qty").notNull(),
});

// ---------------------------------------------------------------------------
// Relations (for the relational query API)
// ---------------------------------------------------------------------------

export const basesRelations = relations(bases, ({ many }) => ({ components: many(baseComponents) }));
export const baseComponentsRelations = relations(baseComponents, ({ one }) => ({
  base: one(bases, { fields: [baseComponents.baseId], references: [bases.id] }),
}));
export const recipesRelations = relations(recipes, ({ one, many }) => ({
  base: one(bases, { fields: [recipes.baseId], references: [bases.id] }),
  format: one(plateFormats, { fields: [recipes.plateFormatId], references: [plateFormats.id] }),
  effects: many(recipeEffects),
}));
export const recipeEffectsRelations = relations(recipeEffects, ({ one }) => ({
  recipe: one(recipes, { fields: [recipeEffects.recipeId], references: [recipes.id] }),
}));
export const grindingRunsRelations = relations(grindingRuns, ({ many }) => ({ outputs: many(grindingOutputs) }));
export const grindingOutputsRelations = relations(grindingOutputs, ({ one }) => ({
  run: one(grindingRuns, { fields: [grindingOutputs.runId], references: [grindingRuns.id] }),
}));
export const productionOrdersRelations = relations(productionOrders, ({ many }) => ({ lines: many(opLines) }));
export const opLinesRelations = relations(opLines, ({ one }) => ({
  op: one(productionOrders, { fields: [opLines.opId], references: [productionOrders.id] }),
  recipe: one(recipes, { fields: [opLines.recipeId], references: [recipes.id] }),
}));
export const collectionsRelations = relations(collections, ({ many }) => ({ items: many(collectionItems) }));
export const collectionItemsRelations = relations(collectionItems, ({ one }) => ({
  collection: one(collections, { fields: [collectionItems.collectionId], references: [collections.id] }),
  recipe: one(recipes, { fields: [collectionItems.recipeId], references: [recipes.id] }),
}));
