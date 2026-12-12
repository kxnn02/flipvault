import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { SavedMiddleman } from "@/lib/domain/types";

export const workspaceSettings = pgTable("workspace_settings", {
  id: uuid("id").defaultRandom().primaryKey(),
  ownerEmail: text("owner_email").notNull().unique(),
  budgetCap: integer("budget_cap").notNull().default(5000),
  defaultMmFeeBuy: integer("default_mm_fee_buy").notNull().default(50),
  defaultTransferFeeOut: integer("default_transfer_fee_out").notNull().default(10),
  defaultTransferFeeIn: integer("default_transfer_fee_in").notNull().default(10),
  agingWarnDays: integer("aging_warn_days").notNull().default(3),
  agingUrgentDays: integer("aging_urgent_days").notNull().default(5),
  nextDealSeq: integer("next_deal_seq").notNull().default(1),
  stockViewMode: text("stock_view_mode").notNull().default("cards"),
  currentOwnerFbUrl: text("current_owner_fb_url").notNull().default(""),
  savedMiddlemen: jsonb("saved_middlemen")
    .$type<SavedMiddleman[]>()
    .notNull()
    .default(sql`'[]'::jsonb`),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const deals = pgTable(
  "deals",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    dealCode: text("deal_code").notNull().unique(),
    loginUsername: text("login_username").notNull(),
    boundEmail: text("bound_email").notNull().default(""),
    currentRank: text("current_rank").notNull().default("Unranked"),
    peakRank: text("peak_rank").notNull().default("Unranked"),
    highlightNote: text("highlight_note").notNull().default(""),
    bannerVariant: text("banner_variant").notNull().default("skin-1"),
    status: text("status").notNull().default("in_stock"),
    priorStatus: text("prior_status"),
    buyPrice: integer("buy_price").notNull().default(0),
    targetSellPrice: integer("target_sell_price").notNull().default(0),
    actualSellPrice: integer("actual_sell_price"),
    mmFeeBuy: integer("mm_fee_buy").notNull().default(0),
    mmFeeSell: integer("mm_fee_sell").notNull().default(0),
    transferFeeOut: integer("transfer_fee_out").notNull().default(0),
    transferFeeIn: integer("transfer_fee_in").notNull().default(0),
    otherFees: integer("other_fees").notNull().default(0),
    refundPaidBack: integer("refund_paid_back").notNull().default(0),
    refundRecovered: integer("refund_recovered").notNull().default(0),
    refundTransferFee: integer("refund_transfer_fee").notNull().default(0),
    refundNote: text("refund_note"),
    tradedFromCode: text("traded_from_code"),
    tradedToCode: text("traded_to_code"),
    tradeNote: text("trade_note"),
    realizedTradeSurplus: integer("realized_trade_surplus").notNull().default(0),
    driveBackupUrl: text("drive_backup_url").notNull().default(""),
    acquisitionMmFbUrl: text("acquisition_mm_fb_url").notNull().default(""),
    hasWtr: boolean("has_wtr").notNull().default(false),
    hasReceipts: boolean("has_receipts").notNull().default(false),
    cleanPremier: boolean("clean_premier").notNull().default(false),
    acquiredAt: timestamp("acquired_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    capitalOriginAt: timestamp("capital_origin_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    closedAt: timestamp("closed_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("deals_active_login_username_uidx")
      .on(sql`lower(${table.loginUsername})`)
      .where(sql`${table.status} = 'in_stock'`),
  ]
);

export const trades = pgTable("trades", {
  id: uuid("id").defaultRandom().primaryKey(),
  cashDirection: text("cash_direction").notNull(),
  cashAmount: integer("cash_amount").notNull().default(0),
  tradeMmFee: integer("trade_mm_fee").notNull().default(0),
  tradeTransferFee: integer("trade_transfer_fee").notNull().default(0),
  realizedSurplus: integer("realized_surplus").notNull().default(0),
  tradedAt: timestamp("traded_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const tradeLegs = pgTable(
  "trade_legs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tradeId: uuid("trade_id")
      .notNull()
      .references(() => trades.id, { onDelete: "cascade" }),
    dealId: uuid("deal_id")
      .notNull()
      .references(() => deals.id, { onDelete: "cascade" }),
    direction: text("direction").notNull(),
  },
  (table) => [
    index("trade_legs_trade_id_idx").on(table.tradeId),
    index("trade_legs_deal_id_idx").on(table.dealId),
  ]
);

export const ownerChainEntries = pgTable(
  "owner_chain_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    dealId: uuid("deal_id")
      .notNull()
      .references(() => deals.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    ownerName: text("owner_name").notNull().default(""),
    fbProfileUrl: text("fb_profile_url").notNull(),
    note: text("note"),
  },
  (table) => [index("owner_chain_entries_deal_id_idx").on(table.dealId)]
);

export const proofFiles = pgTable(
  "proof_files",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    dealId: uuid("deal_id")
      .notNull()
      .references(() => deals.id, { onDelete: "cascade" }),
    category: text("category").notNull(),
    storageKey: text("storage_key").notNull(),
    displayName: text("display_name").notNull(),
    mimeType: text("mime_type").notNull(),
    fileSizeBytes: integer("file_size_bytes").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("proof_files_deal_id_idx").on(table.dealId)]
);

export const shareLinks = pgTable(
  "share_links",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    dealId: uuid("deal_id")
      .notNull()
      .references(() => deals.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (table) => [index("share_links_deal_id_idx").on(table.dealId)]
);
