import { randomBytes } from "node:crypto";
import { asc, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb, type FlipVaultDb } from "@/lib/db";
import {
  deals,
  ownerChainEntries,
  proofFiles,
  shareLinks,
  tradeLegs,
  trades,
  workspaceSettings,
} from "@/lib/db/schema";
import {
  calculateTotalCost,
  calculateTradeCarryover,
} from "@/lib/domain/calculations";
import {
  assertHttpsUrl,
  formatDealCode,
  hydrateSavedMiddlemen,
  normalizeSavedMiddlemen,
  sanitizeInt,
} from "@/lib/domain/format";
import { DEFAULT_WORKSPACE_SETTINGS } from "@/lib/domain/seed";
import {
  assertValidProofStorageKey,
  validateProofUpload,
} from "@/lib/domain/storage-validation";
import type {
  Deal,
  DealStatus,
  MarkRefundedInput,
  MarkSoldInput,
  OwnerChainEntry,
  PriorDealStatus,
  ProofCategory,
  ProofFileRecord,
  ProofFileUploadInput,
  QuickAddDealInput,
  RecordTradeInput,
  ShareLinkRecord,
  SkinBannerVariant,
  StockViewMode,
  TradeCashDirection,
  TradeRecord,
  UpdateDealInput,
  UpdateRefundInput,
  UpdateSettingsInput,
  WorkspaceSnapshot,
} from "@/lib/domain/types";
import type { PublicProofDbRecord } from "@/lib/proof/public-proof";
import {
  getStorageProvider,
  isS3Configured,
  type StorageProvider,
} from "@/lib/storage/storage-provider";

const DAY_MS = 86_400_000;

function pickBannerVariant(seq: number): SkinBannerVariant {
  const variants: SkinBannerVariant[] = ["skin-1", "skin-2", "skin-3"];
  return variants[seq % variants.length];
}

async function lockOrCreateSettingsInTx(
  tx: Parameters<Parameters<FlipVaultDb["transaction"]>[0]>[0],
  ownerEmail: string
) {
  const normalized = ownerEmail.trim().toLowerCase();
  let rows = await tx
    .select()
    .from(workspaceSettings)
    .where(eq(workspaceSettings.ownerEmail, normalized))
    .for("update");

  if (!rows[0]) {
    await tx
      .insert(workspaceSettings)
      .values({
        ownerEmail: normalized,
        budgetCap: DEFAULT_WORKSPACE_SETTINGS.budgetCap,
        defaultMmFeeBuy: DEFAULT_WORKSPACE_SETTINGS.defaultMmFeeBuy,
        defaultTransferFeeOut: DEFAULT_WORKSPACE_SETTINGS.defaultTransferFeeOut,
        defaultTransferFeeIn: DEFAULT_WORKSPACE_SETTINGS.defaultTransferFeeIn,
        agingWarnDays: DEFAULT_WORKSPACE_SETTINGS.agingWarnDays,
        agingUrgentDays: DEFAULT_WORKSPACE_SETTINGS.agingUrgentDays,
        nextDealSeq: 1,
        stockViewMode: "cards",
        currentOwnerFbUrl: DEFAULT_WORKSPACE_SETTINGS.currentOwnerFbUrl,
        savedMiddlemen: DEFAULT_WORKSPACE_SETTINGS.savedMiddlemen,
      })
      .onConflictDoNothing();

    rows = await tx
      .select()
      .from(workspaceSettings)
      .where(eq(workspaceSettings.ownerEmail, normalized))
      .for("update");
  }

  return rows[0];
}

async function ensureSettingsRow(db: FlipVaultDb, ownerEmail: string) {
  const normalized = ownerEmail.trim().toLowerCase();
  const existing = await db
    .select()
    .from(workspaceSettings)
    .where(eq(workspaceSettings.ownerEmail, normalized))
    .limit(1);

  if (existing[0]) return existing[0];

  const [created] = await db
    .insert(workspaceSettings)
    .values({
      ownerEmail: normalized,
      budgetCap: DEFAULT_WORKSPACE_SETTINGS.budgetCap,
      defaultMmFeeBuy: DEFAULT_WORKSPACE_SETTINGS.defaultMmFeeBuy,
      defaultTransferFeeOut: DEFAULT_WORKSPACE_SETTINGS.defaultTransferFeeOut,
      defaultTransferFeeIn: DEFAULT_WORKSPACE_SETTINGS.defaultTransferFeeIn,
      agingWarnDays: DEFAULT_WORKSPACE_SETTINGS.agingWarnDays,
      agingUrgentDays: DEFAULT_WORKSPACE_SETTINGS.agingUrgentDays,
      nextDealSeq: 1,
      stockViewMode: "cards",
      currentOwnerFbUrl: DEFAULT_WORKSPACE_SETTINGS.currentOwnerFbUrl,
      savedMiddlemen: DEFAULT_WORKSPACE_SETTINGS.savedMiddlemen,
    })
    .returning();

  return created;
}

export async function loadNeonSnapshot(
  ownerEmail: string,
  db: FlipVaultDb = getDb(),
  storageProvider: StorageProvider | null = isS3Configured()
    ? getStorageProvider()
    : null
): Promise<WorkspaceSnapshot> {
  const settingsRow = await ensureSettingsRow(db, ownerEmail);

  const [dealRows, chainRows, proofRows, tradeRows, legRows, linkRows] =
    await Promise.all([
      db.select().from(deals).orderBy(desc(deals.acquiredAt)),
      db
        .select()
        .from(ownerChainEntries)
        .orderBy(asc(ownerChainEntries.position)),
      db.select().from(proofFiles).orderBy(asc(proofFiles.createdAt)),
      db.select().from(trades).orderBy(desc(trades.tradedAt)),
      db.select().from(tradeLegs),
      db.select().from(shareLinks).orderBy(desc(shareLinks.createdAt)),
    ]);

  const inStockDealIds = new Set(
    dealRows.filter((row) => row.status === "in_stock").map((row) => row.id)
  );
  const presignedSkinUrls = new Map<string, string>();
  if (storageProvider) {
    const skinProofsToPresign = proofRows.filter(
      (row) =>
        inStockDealIds.has(row.dealId) &&
        row.category === "skin_image" &&
        Boolean(row.storageKey)
    );
    const resolved = await Promise.all(
      skinProofsToPresign.map(async (row) => {
        const url = await storageProvider
          .createPresignedGetUrl(row.storageKey)
          .catch(() => null);
        return url ? ([row.id, url] as const) : null;
      })
    );
    for (const entry of resolved) {
      if (entry) presignedSkinUrls.set(entry[0], entry[1]);
    }
  }

  const chainByDeal = new Map<string, OwnerChainEntry[]>();
  for (const row of chainRows) {
    const list = chainByDeal.get(row.dealId) ?? [];
    list.push({
      id: row.id,
      position: row.position,
      ownerName: row.ownerName,
      fbProfileUrl: row.fbProfileUrl,
      ...(row.note ? { note: row.note } : {}),
    });
    chainByDeal.set(row.dealId, list);
  }

  const proofsByDeal = new Map<string, ProofFileRecord[]>();
  for (const row of proofRows) {
    const list = proofsByDeal.get(row.dealId) ?? [];
    const previewUrl = presignedSkinUrls.get(row.id);
    list.push({
      id: row.id,
      category: row.category as ProofCategory,
      displayName: row.displayName,
      mimeType: row.mimeType,
      fileSizeBytes: row.fileSizeBytes,
      storageKey: row.storageKey,
      ...(previewUrl ? { previewUrl } : {}),
    });
    proofsByDeal.set(row.dealId, list);
  }

  const codeByDealId = new Map<string, string>(
    dealRows.map((row) => [row.id, row.dealCode])
  );

  const mappedDeals: Deal[] = dealRows.map((row) => ({
    id: row.id,
    dealCode: row.dealCode,
    loginUsername: row.loginUsername,
    boundEmail: row.boundEmail,
    currentRank: row.currentRank,
    peakRank: row.peakRank,
    highlightNote: row.highlightNote,
    bannerVariant: row.bannerVariant as SkinBannerVariant,
    status: row.status as DealStatus,
    priorStatus: (row.priorStatus as PriorDealStatus) ?? null,
    buyPrice: row.buyPrice,
    targetSellPrice: row.targetSellPrice,
    actualSellPrice: row.actualSellPrice,
    mmFeeBuy: row.mmFeeBuy,
    mmFeeSell: row.mmFeeSell,
    transferFeeOut: row.transferFeeOut,
    transferFeeIn: row.transferFeeIn,
    otherFees: row.otherFees,
    refundPaidBack: row.refundPaidBack,
    refundRecovered: row.refundRecovered,
    refundTransferFee: row.refundTransferFee,
    refundNote: row.refundNote,
    tradedFromCode: row.tradedFromCode,
    tradedToCode: row.tradedToCode,
    tradeNote: row.tradeNote,
    realizedTradeSurplus: row.realizedTradeSurplus,
    driveBackupUrl: row.driveBackupUrl,
    acquisitionMmFbUrl: row.acquisitionMmFbUrl ?? "",
    flags: {
      wtr: row.hasWtr,
      receipts: row.hasReceipts,
      cleanPremier: row.cleanPremier,
    },
    ownerChain: chainByDeal.get(row.id) ?? [],
    proofFiles: proofsByDeal.get(row.id) ?? [],
    acquiredAt: row.acquiredAt.toISOString(),
    capitalOriginAt: row.capitalOriginAt.toISOString(),
    closedAt: row.closedAt ? row.closedAt.toISOString() : null,
  }));

  const mappedTrades: TradeRecord[] = tradeRows.map((tradeRow) => ({
    id: tradeRow.id,
    cashDirection: tradeRow.cashDirection as TradeCashDirection,
    cashAmount: tradeRow.cashAmount,
    tradeMmFee: tradeRow.tradeMmFee,
    tradeTransferFee: tradeRow.tradeTransferFee,
    realizedSurplus: tradeRow.realizedSurplus,
    tradedAt: tradeRow.tradedAt.toISOString(),
    legs: legRows
      .filter((leg) => leg.tradeId === tradeRow.id)
      .map((leg) => ({
        id: leg.id,
        tradeId: leg.tradeId,
        dealId: leg.dealId,
        dealCode: codeByDealId.get(leg.dealId) ?? "",
        direction: leg.direction as "out" | "in",
      })),
  }));

  const mappedLinks: ShareLinkRecord[] = linkRows.map((link) => ({
    id: link.id,
    dealId: link.dealId,
    token: link.token,
    createdAt: link.createdAt.toISOString(),
    expiresAt: link.expiresAt.toISOString(),
    revokedAt: link.revokedAt ? link.revokedAt.toISOString() : null,
  }));

  return {
    version: 1,
    settings: {
      budgetCap: settingsRow.budgetCap,
      defaultMmFeeBuy: settingsRow.defaultMmFeeBuy,
      defaultTransferFeeOut: settingsRow.defaultTransferFeeOut,
      defaultTransferFeeIn: settingsRow.defaultTransferFeeIn,
      agingWarnDays: settingsRow.agingWarnDays,
      agingUrgentDays: settingsRow.agingUrgentDays,
      nextDealSeq: settingsRow.nextDealSeq,
      currentOwnerFbUrl: settingsRow.currentOwnerFbUrl ?? "",
      savedMiddlemen: hydrateSavedMiddlemen(settingsRow.savedMiddlemen, []),
    },
    preferences: {
      stockViewMode:
        settingsRow.stockViewMode === "compact" ? "compact" : "cards",
    },
    deals: mappedDeals,
    trades: mappedTrades,
    shareLinks: mappedLinks,
  };
}

export async function setNeonStockViewMode(
  ownerEmail: string,
  mode: StockViewMode,
  db: FlipVaultDb = getDb()
): Promise<void> {
  const settingsRow = await ensureSettingsRow(db, ownerEmail);
  await db
    .update(workspaceSettings)
    .set({ stockViewMode: mode, updatedAt: new Date() })
    .where(eq(workspaceSettings.id, settingsRow.id));
}

export async function updateNeonSettings(
  ownerEmail: string,
  patch: UpdateSettingsInput,
  db: FlipVaultDb = getDb()
): Promise<void> {
  const settingsRow = await ensureSettingsRow(db, ownerEmail);
  const warnDays =
    patch.agingWarnDays !== undefined
      ? sanitizeInt(patch.agingWarnDays, 1)
      : settingsRow.agingWarnDays;
  const rawUrgent =
    patch.agingUrgentDays !== undefined
      ? sanitizeInt(patch.agingUrgentDays, 1)
      : settingsRow.agingUrgentDays;

  const validatedCurrentOwnerFbUrl =
    patch.currentOwnerFbUrl !== undefined
      ? assertHttpsUrl(patch.currentOwnerFbUrl, "Current Owner FB URL", {
          allowEmpty: true,
        })
      : settingsRow.currentOwnerFbUrl;

  const validatedSavedMiddlemen =
    patch.savedMiddlemen !== undefined
      ? normalizeSavedMiddlemen(patch.savedMiddlemen)
      : hydrateSavedMiddlemen(settingsRow.savedMiddlemen, []);

  await db
    .update(workspaceSettings)
    .set({
      budgetCap:
        patch.budgetCap !== undefined
          ? sanitizeInt(patch.budgetCap)
          : settingsRow.budgetCap,
      defaultMmFeeBuy:
        patch.defaultMmFeeBuy !== undefined
          ? sanitizeInt(patch.defaultMmFeeBuy)
          : settingsRow.defaultMmFeeBuy,
      defaultTransferFeeOut:
        patch.defaultTransferFeeOut !== undefined
          ? sanitizeInt(patch.defaultTransferFeeOut)
          : settingsRow.defaultTransferFeeOut,
      defaultTransferFeeIn:
        patch.defaultTransferFeeIn !== undefined
          ? sanitizeInt(patch.defaultTransferFeeIn)
          : settingsRow.defaultTransferFeeIn,
      agingWarnDays: warnDays,
      agingUrgentDays: Math.max(warnDays, rawUrgent),
      currentOwnerFbUrl: validatedCurrentOwnerFbUrl,
      savedMiddlemen: validatedSavedMiddlemen,
      updatedAt: new Date(),
    })
    .where(eq(workspaceSettings.id, settingsRow.id));
}

export async function quickAddNeonDeal(
  ownerEmail: string,
  input: QuickAddDealInput,
  db: FlipVaultDb = getDb()
): Promise<string> {
  const username = input.loginUsername.trim();
  if (!username) throw new Error("Riot login username is required.");
  if (input.initialSkinProof) {
    const check = validateProofUpload(input.initialSkinProof);
    if (!check.ok) throw new Error(check.error);
    assertValidProofStorageKey(input.initialSkinProof.storageKey);
  }

  return db.transaction(async (tx) => {
    const [activeDup] = await tx
      .select({ dealCode: deals.dealCode })
      .from(deals)
      .where(
        sql`lower(${deals.loginUsername}) = ${username.toLowerCase()} AND ${deals.status} = 'in_stock'`
      )
      .limit(1);

    if (activeDup) {
      throw new Error(
        `${username} is already in stock as ${activeDup.dealCode}.`
      );
    }

    const settingsRow = await lockOrCreateSettingsInTx(tx, ownerEmail);
    const seq = settingsRow.nextDealSeq;
    const dealCode = formatDealCode(seq);
    const now = new Date();

    const [created] = await tx
      .insert(deals)
      .values({
        dealCode,
        loginUsername: username,
        boundEmail: "",
        currentRank: input.currentRank || "Unranked",
        peakRank: input.peakRank || input.currentRank || "Unranked",
        highlightNote: input.highlightNote.trim(),
        bannerVariant: input.bannerVariant ?? pickBannerVariant(seq),
        status: "in_stock",
        buyPrice: sanitizeInt(input.buyPrice),
        targetSellPrice: sanitizeInt(input.targetSellPrice),
        mmFeeBuy: sanitizeInt(input.mmFeeBuy),
        transferFeeOut: sanitizeInt(input.transferFeeOut),
        transferFeeIn: sanitizeInt(input.transferFeeIn),
        hasWtr: input.flags.wtr,
        hasReceipts: input.flags.receipts,
        cleanPremier: input.flags.cleanPremier,
        acquiredAt: now,
        capitalOriginAt: now,
      })
      .returning({ id: deals.id });

    await tx
      .update(workspaceSettings)
      .set({ nextDealSeq: seq + 1, updatedAt: now })
      .where(eq(workspaceSettings.id, settingsRow.id));

    if (input.initialSkinProof?.storageKey) {
      await tx.insert(proofFiles).values({
        dealId: created.id,
        category: "skin_image",
        storageKey: input.initialSkinProof.storageKey,
        displayName: input.initialSkinProof.displayName,
        mimeType: input.initialSkinProof.mimeType,
        fileSizeBytes: sanitizeInt(input.initialSkinProof.fileSizeBytes, 1),
      });
    }

    return created.id;
  });
}

export async function updateNeonDeal(
  dealId: string,
  patch: UpdateDealInput,
  db: FlipVaultDb = getDb()
): Promise<void> {
  const [existing] = await txSelectDealStatus(db, dealId);
  if (!existing) {
    throw new Error(`Deal not found: ${dealId}`);
  }

  const updateSet: Record<string, unknown> = {};
  if (patch.loginUsername !== undefined) {
    const nextUsername = patch.loginUsername.trim();
    if (!nextUsername) {
      throw new Error("Riot login username cannot be empty.");
    }
    if (existing.status === "in_stock") {
      const [activeDup] = await db
        .select({ dealCode: deals.dealCode })
        .from(deals)
        .where(
          sql`lower(${deals.loginUsername}) = ${nextUsername.toLowerCase()} AND ${deals.status} = 'in_stock' AND ${deals.id} <> ${dealId}`
        )
        .limit(1);
      if (activeDup) {
        throw new Error(
          `${nextUsername} is already in stock as ${activeDup.dealCode}.`
        );
      }
    }
    updateSet.loginUsername = nextUsername;
  }
  if (patch.boundEmail !== undefined) {
    updateSet.boundEmail = patch.boundEmail.trim();
  }
  if (patch.currentRank !== undefined) {
    updateSet.currentRank = patch.currentRank;
  }
  if (patch.peakRank !== undefined) {
    updateSet.peakRank = patch.peakRank;
  }
  if (patch.highlightNote !== undefined) {
    updateSet.highlightNote = patch.highlightNote.trim();
  }
  if (patch.buyPrice !== undefined) {
    updateSet.buyPrice = sanitizeInt(patch.buyPrice);
  }
  if (patch.mmFeeBuy !== undefined) {
    updateSet.mmFeeBuy = sanitizeInt(patch.mmFeeBuy);
  }
  if (patch.transferFeeOut !== undefined) {
    updateSet.transferFeeOut = sanitizeInt(patch.transferFeeOut);
  }
  if (patch.transferFeeIn !== undefined) {
    updateSet.transferFeeIn = sanitizeInt(patch.transferFeeIn);
  }
  if (patch.targetSellPrice !== undefined) {
    updateSet.targetSellPrice = sanitizeInt(patch.targetSellPrice);
  }
  if (existing.status === "sold" && patch.actualSellPrice !== undefined) {
    updateSet.actualSellPrice = sanitizeInt(patch.actualSellPrice);
  }
  if (existing.status === "sold" && patch.mmFeeSell !== undefined) {
    updateSet.mmFeeSell = sanitizeInt(patch.mmFeeSell);
  }
  if (patch.otherFees !== undefined) {
    updateSet.otherFees = sanitizeInt(patch.otherFees);
  }
  if (patch.driveBackupUrl !== undefined) {
    updateSet.driveBackupUrl = assertHttpsUrl(
      patch.driveBackupUrl,
      "Drive backup URL",
      { allowEmpty: true }
    );
  }
  if (patch.acquisitionMmFbUrl !== undefined) {
    updateSet.acquisitionMmFbUrl = assertHttpsUrl(
      patch.acquisitionMmFbUrl,
      "Acquisition Middleman FB URL",
      { allowEmpty: true }
    );
  }
  if (patch.flags !== undefined) {
    updateSet.hasWtr = patch.flags.wtr;
    updateSet.hasReceipts = patch.flags.receipts;
    updateSet.cleanPremier = patch.flags.cleanPremier;
  }

  if (Object.keys(updateSet).length > 0) {
    await db.update(deals).set(updateSet).where(eq(deals.id, dealId));
  }
}

export async function updateNeonOwnerChain(
  dealId: string,
  entries: OwnerChainEntry[],
  db: FlipVaultDb = getDb()
): Promise<void> {
  const cleaned = entries
    .filter((entry) => entry.fbProfileUrl.trim().length > 0)
    .map((entry, idx) => ({
      dealId,
      position: idx + 1,
      ownerName: entry.ownerName.trim(),
      fbProfileUrl: assertHttpsUrl(entry.fbProfileUrl, "FB profile URL"),
      note: entry.note?.trim() || null,
    }));

  await db.transaction(async (tx) => {
    await tx
      .delete(ownerChainEntries)
      .where(eq(ownerChainEntries.dealId, dealId));
    if (cleaned.length > 0) {
      await tx.insert(ownerChainEntries).values(cleaned);
    }
  });
}

export async function addNeonProofFile(
  dealId: string,
  input: ProofFileUploadInput,
  db: FlipVaultDb = getDb()
): Promise<string> {
  const check = validateProofUpload(input);
  if (!check.ok) throw new Error(check.error);
  const storageKey = assertValidProofStorageKey(input.storageKey);

  const [created] = await db
    .insert(proofFiles)
    .values({
      dealId,
      category: input.category,
      storageKey,
      displayName: input.displayName.trim() || "proof",
      mimeType: input.mimeType.trim().toLowerCase(),
      fileSizeBytes: sanitizeInt(input.fileSizeBytes, 1),
    })
    .returning({ id: proofFiles.id });

  return created.id;
}

export async function removeNeonProofFile(
  dealId: string,
  proofId: string,
  storageProvider: StorageProvider,
  db: FlipVaultDb = getDb()
): Promise<void> {
  const [row] = await db
    .select({ id: proofFiles.id, storageKey: proofFiles.storageKey })
    .from(proofFiles)
    .where(sql`${proofFiles.id} = ${proofId} AND ${proofFiles.dealId} = ${dealId}`)
    .limit(1);

  if (!row) return;
  await storageProvider.deleteObject(row.storageKey);
  await db.delete(proofFiles).where(eq(proofFiles.id, row.id));
}

export async function deleteNeonDeal(
  dealId: string,
  storageProvider: StorageProvider,
  db: FlipVaultDb = getDb()
): Promise<void> {
  const rows = await db
    .select({ storageKey: proofFiles.storageKey })
    .from(proofFiles)
    .where(eq(proofFiles.dealId, dealId));

  for (const row of rows) {
    await storageProvider.deleteObject(row.storageKey);
  }
  await db.delete(deals).where(eq(deals.id, dealId));
}

export async function markNeonDealSold(
  dealId: string,
  input: MarkSoldInput,
  db: FlipVaultDb = getDb()
): Promise<void> {
  const [current] = await txSelectDealStatus(db, dealId);
  if (!current || current.status !== "in_stock") {
    throw new Error("Deal is not in stock.");
  }
  await db
    .update(deals)
    .set({
      status: "sold",
      priorStatus: "in_stock",
      actualSellPrice: sanitizeInt(input.actualSellPrice),
      mmFeeSell: sanitizeInt(input.mmFeeSell),
      transferFeeIn: sanitizeInt(input.transferFeeIn),
      closedAt: new Date(),
    })
    .where(eq(deals.id, dealId));
}

async function txSelectDealStatus(db: FlipVaultDb, dealId: string) {
  return db
    .select({ id: deals.id, status: deals.status })
    .from(deals)
    .where(eq(deals.id, dealId))
    .limit(1);
}

export async function recordNeonTrade(
  ownerEmail: string,
  outgoingDealId: string,
  input: RecordTradeInput,
  db: FlipVaultDb = getDb()
): Promise<string> {
  const incomingUsername = input.incomingUsername.trim();
  if (!incomingUsername) {
    throw new Error("Incoming Riot login username is required.");
  }
  if (input.incomingSkinProof) {
    const check = validateProofUpload(input.incomingSkinProof);
    if (!check.ok) throw new Error(check.error);
    assertValidProofStorageKey(input.incomingSkinProof.storageKey);
  }

  return db.transaction(async (tx) => {
    const [outgoing] = await tx
      .select()
      .from(deals)
      .where(eq(deals.id, outgoingDealId))
      .limit(1);

    if (!outgoing || outgoing.status !== "in_stock") {
      throw new Error("Outgoing deal is not in stock.");
    }

    const [dup] = await tx
      .select({ dealCode: deals.dealCode })
      .from(deals)
      .where(
        sql`lower(${deals.loginUsername}) = ${incomingUsername.toLowerCase()} AND ${deals.status} = 'in_stock'`
      )
      .limit(1);
    if (dup) {
      throw new Error(
        `${incomingUsername} is already in stock as ${dup.dealCode}.`
      );
    }

    const settingsRow = await lockOrCreateSettingsInTx(tx, ownerEmail);

    const seq = settingsRow.nextDealSeq;
    const incomingCode = formatDealCode(seq);
    const now = new Date();

    const outgoingTotalCost = calculateTotalCost(outgoing);
    const cashAmount =
      input.cashDirection === "straight" ? 0 : sanitizeInt(input.cashAmount);
    const tradeMmFee = sanitizeInt(input.tradeMmFee);
    const tradeTransferFee = sanitizeInt(input.tradeTransferFee);
    const { incomingBuyPrice, realizedTradeSurplus } = calculateTradeCarryover(
      outgoingTotalCost,
      input.cashDirection,
      cashAmount,
      tradeMmFee,
      tradeTransferFee
    );

    const cashLabel =
      input.cashDirection === "you_added"
        ? `+₱${cashAmount} added`
        : input.cashDirection === "they_added"
          ? `-₱${cashAmount} received`
          : "Straight trade";
    const tradeNote = `Traded into ${incomingCode} (${cashLabel}, ₱${tradeMmFee} MM, ₱${tradeTransferFee} transfer)`;

    await tx
      .update(deals)
      .set({
        status: "traded",
        priorStatus: "in_stock",
        tradedToCode: incomingCode,
        tradeNote,
        realizedTradeSurplus,
        closedAt: now,
      })
      .where(eq(deals.id, outgoing.id));

    const [incoming] = await tx
      .insert(deals)
      .values({
        dealCode: incomingCode,
        loginUsername: incomingUsername,
        boundEmail: "",
        currentRank: input.incomingCurrentRank || "Unranked",
        peakRank:
          input.incomingPeakRank || input.incomingCurrentRank || "Unranked",
        highlightNote: input.incomingHighlightNote.trim(),
        bannerVariant: input.incomingBannerVariant ?? pickBannerVariant(seq),
        status: "in_stock",
        buyPrice: incomingBuyPrice,
        targetSellPrice: sanitizeInt(input.incomingTargetSellPrice),
        mmFeeBuy: 0,
        transferFeeOut: 0,
        transferFeeIn: settingsRow?.defaultTransferFeeIn ?? 10,
        tradedFromCode: outgoing.dealCode,
        hasWtr: input.incomingFlags.wtr,
        hasReceipts: input.incomingFlags.receipts,
        cleanPremier: input.incomingFlags.cleanPremier,
        acquiredAt: now,
        capitalOriginAt: outgoing.capitalOriginAt,
      })
      .returning({ id: deals.id });

    const [tradeRow] = await tx
      .insert(trades)
      .values({
        cashDirection: input.cashDirection,
        cashAmount,
        tradeMmFee,
        tradeTransferFee,
        realizedSurplus: realizedTradeSurplus,
        tradedAt: now,
      })
      .returning({ id: trades.id });

    await tx.insert(tradeLegs).values([
      { tradeId: tradeRow.id, dealId: outgoing.id, direction: "out" },
      { tradeId: tradeRow.id, dealId: incoming.id, direction: "in" },
    ]);

    if (input.incomingSkinProof?.storageKey) {
      await tx.insert(proofFiles).values({
        dealId: incoming.id,
        category: "skin_image",
        storageKey: input.incomingSkinProof.storageKey,
        displayName: input.incomingSkinProof.displayName,
        mimeType: input.incomingSkinProof.mimeType,
        fileSizeBytes: sanitizeInt(input.incomingSkinProof.fileSizeBytes, 1),
      });
    }

    await tx
      .update(workspaceSettings)
      .set({ nextDealSeq: seq + 1, updatedAt: now })
      .where(eq(workspaceSettings.id, settingsRow.id));

    return incoming.id;
  });
}

export async function markNeonDealRefunded(
  dealId: string,
  input: MarkRefundedInput,
  db: FlipVaultDb = getDb()
): Promise<void> {
  const [current] = await db
    .select({
      status: deals.status,
      priorStatus: deals.priorStatus,
      closedAt: deals.closedAt,
    })
    .from(deals)
    .where(eq(deals.id, dealId))
    .limit(1);

  if (!current) throw new Error("Deal not found.");
  const priorStatus =
    current.status === "refunded" ? current.priorStatus : current.status;

  await db
    .update(deals)
    .set({
      status: "refunded",
      priorStatus,
      refundPaidBack: sanitizeInt(input.refundPaidBack),
      refundRecovered: sanitizeInt(input.refundRecovered),
      refundTransferFee: sanitizeInt(input.refundTransferFee),
      refundNote: input.refundNote.trim() || "Refund settled",
      closedAt: current.closedAt ?? new Date(),
    })
    .where(eq(deals.id, dealId));
}

export async function updateNeonRefundRecovery(
  dealId: string,
  input: UpdateRefundInput,
  db: FlipVaultDb = getDb()
): Promise<void> {
  await db
    .update(deals)
    .set({
      refundPaidBack: sanitizeInt(input.refundPaidBack),
      refundRecovered: sanitizeInt(input.refundRecovered),
      refundTransferFee: sanitizeInt(input.refundTransferFee),
      refundNote: input.refundNote.trim() || "Refund settled",
    })
    .where(sql`${deals.id} = ${dealId} AND ${deals.status} = 'refunded'`);
}

export async function createNeonShareLink(
  dealId: string,
  db: FlipVaultDb = getDb()
): Promise<ShareLinkRecord> {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + DAY_MS);
  const token = randomBytes(24).toString("base64url");

  const [created] = await db
    .insert(shareLinks)
    .values({
      dealId,
      token,
      createdAt: now,
      expiresAt,
      revokedAt: null,
    })
    .returning();

  return {
    id: created.id,
    dealId: created.dealId,
    token: created.token,
    createdAt: created.createdAt.toISOString(),
    expiresAt: created.expiresAt.toISOString(),
    revokedAt: null,
  };
}

export async function revokeNeonShareLink(
  linkId: string,
  db: FlipVaultDb = getDb()
): Promise<void> {
  await db
    .update(shareLinks)
    .set({ revokedAt: new Date() })
    .where(eq(shareLinks.id, linkId));
}

/**
 * Strictly projects only public-safe columns for /p/[token].
 * Never selects loginUsername, boundEmail, buyPrice, targetSellPrice, actualSellPrice, fees, refund fields, or driveBackupUrl.
 */
export async function findPublicProofRecordByToken(
  token: string,
  db: FlipVaultDb = getDb()
): Promise<PublicProofDbRecord | null> {
  const [linkRow] = await db
    .select({
      dealId: shareLinks.dealId,
      expiresAt: shareLinks.expiresAt,
      revokedAt: shareLinks.revokedAt,
      dealCode: deals.dealCode,
      currentRank: deals.currentRank,
      peakRank: deals.peakRank,
      highlightNote: deals.highlightNote,
      bannerVariant: deals.bannerVariant,
      hasWtr: deals.hasWtr,
      hasReceipts: deals.hasReceipts,
      cleanPremier: deals.cleanPremier,
    })
    .from(shareLinks)
    .innerJoin(deals, eq(shareLinks.dealId, deals.id))
    .where(eq(shareLinks.token, token))
    .limit(1);

  if (!linkRow) return null;

  const [chainRows, fileRows] = await Promise.all([
    db
      .select({
        id: ownerChainEntries.id,
        position: ownerChainEntries.position,
        ownerName: ownerChainEntries.ownerName,
        fbProfileUrl: ownerChainEntries.fbProfileUrl,
        note: ownerChainEntries.note,
      })
      .from(ownerChainEntries)
      .where(eq(ownerChainEntries.dealId, linkRow.dealId))
      .orderBy(asc(ownerChainEntries.position)),
    db
      .select({
        id: proofFiles.id,
        category: proofFiles.category,
        displayName: proofFiles.displayName,
        mimeType: proofFiles.mimeType,
        fileSizeBytes: proofFiles.fileSizeBytes,
        storageKey: proofFiles.storageKey,
      })
      .from(proofFiles)
      .where(
        inArray(proofFiles.dealId, [linkRow.dealId])
      )
      .orderBy(asc(proofFiles.createdAt)),
  ]);

  return {
    dealCode: linkRow.dealCode,
    currentRank: linkRow.currentRank,
    peakRank: linkRow.peakRank,
    highlightNote: linkRow.highlightNote,
    bannerVariant: linkRow.bannerVariant as SkinBannerVariant,
    flags: {
      wtr: linkRow.hasWtr,
      receipts: linkRow.hasReceipts,
      cleanPremier: linkRow.cleanPremier,
    },
    ownerChain: chainRows.map((row) => ({
      id: row.id,
      position: row.position,
      ownerName: row.ownerName,
      fbProfileUrl: row.fbProfileUrl,
      ...(row.note ? { note: row.note } : {}),
    })),
    proofFiles: fileRows.map((row) => ({
      id: row.id,
      category: row.category as ProofCategory,
      displayName: row.displayName,
      mimeType: row.mimeType,
      fileSizeBytes: row.fileSizeBytes,
      storageKey: row.storageKey,
    })),
    expiresAt: linkRow.expiresAt.toISOString(),
    revokedAt: linkRow.revokedAt ? linkRow.revokedAt.toISOString() : null,
  };
}
