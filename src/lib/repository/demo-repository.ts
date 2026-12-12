import {
  calculateOverviewMetrics,
  calculateTotalCost,
  calculateTradeCarryover,
  checkUsernameHistory,
  isClosedDeal,
  summarizeDeal,
} from "@/lib/domain/calculations";
import {
  assertHttpsUrl,
  formatDealCode,
  hydrateSavedMiddlemen,
  normalizeSavedMiddlemen,
  sanitizeInt,
} from "@/lib/domain/format";
import {
  createDemoSeedSnapshot,
  DEMO_DEFAULT_CURRENT_OWNER_FB_URL,
  DEMO_DEFAULT_SAVED_MIDDLEMEN,
} from "@/lib/domain/seed";
import { validateProofUpload } from "@/lib/domain/storage-validation";
import type {
  ClosedDeal,
  Deal,
  DealSummary,
  MarkRefundedInput,
  MarkSoldInput,
  OverviewMetrics,
  OwnerChainEntry,
  ProofFileRecord,
  ProofFileUploadInput,
  QuickAddDealInput,
  RecordTradeInput,
  ShareLinkRecord,
  SkinBannerVariant,
  StockViewMode,
  TradeRecord,
  UpdateDealInput,
  UpdateRefundInput,
  UpdateSettingsInput,
  WorkspaceSnapshot,
} from "@/lib/domain/types";
import type { StorageProvider } from "@/lib/storage/storage-provider";
import {
  getBrowserLocalStorage,
  type KeyValueStorage,
} from "./storage-adapter";

export const DEMO_WORKSPACE_STORAGE_KEY = "flipvault:demo:workspace:v1";
export const DEMO_WALKTHROUGH_DISMISSED_STORAGE_KEY =
  "flipvault:demo:walkthrough-dismissed:v1";
const DAY_MS = 86_400_000;

export interface DemoWorkspaceRepositoryOptions {
  storage?: KeyValueStorage;
  storageProvider?: StorageProvider;
  now?: () => Date;
}

export interface DemoWorkspaceRepository {
  loadSnapshot(): WorkspaceSnapshot;
  listInStockSummaries(at?: Date): DealSummary[];
  listClosedDeals(): ClosedDeal[];
  getDealById(dealId: string): Deal | undefined;
  getOverviewMetrics(at?: Date): OverviewMetrics;
  setStockViewMode(mode: StockViewMode): WorkspaceSnapshot;
  quickAddDeal(input: QuickAddDealInput, at?: Date): Deal;
  updateDeal(dealId: string, patch: UpdateDealInput): Deal;
  deleteDeal(dealId: string): Promise<void>;
  updateOwnerChain(dealId: string, entries: OwnerChainEntry[]): Deal;
  addProofFile(dealId: string, proof: ProofFileUploadInput): ProofFileRecord;
  removeProofFile(dealId: string, proofId: string): Promise<void>;
  markSold(dealId: string, input: MarkSoldInput, at?: Date): Deal;
  recordTrade(
    outgoingDealId: string,
    input: RecordTradeInput,
    at?: Date
  ): { outgoingDeal: Deal; incomingDeal: Deal; trade: TradeRecord };
  markRefunded(dealId: string, input: MarkRefundedInput, at?: Date): Deal;
  updateRefundRecovery(dealId: string, input: UpdateRefundInput): Deal;
  updateSettings(patch: UpdateSettingsInput): WorkspaceSnapshot;
  createShareLink(dealId: string, at?: Date): ShareLinkRecord;
  revokeShareLink(linkId: string, at?: Date): ShareLinkRecord;
  getShareLinksForDeal(dealId: string): ShareLinkRecord[];
  resetDemo(): WorkspaceSnapshot;
}

function isValidSnapshot(value: unknown): value is WorkspaceSnapshot {
  if (!value || typeof value !== "object") {
    return false;
  }
  const candidate = value as Partial<WorkspaceSnapshot>;
  return (
    candidate.version === 1 &&
    Array.isArray(candidate.deals) &&
    typeof candidate.settings === "object" &&
    candidate.settings !== null &&
    typeof candidate.preferences === "object" &&
    candidate.preferences !== null
  );
}

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function pickBannerVariant(seq: number): SkinBannerVariant {
  const variants: SkinBannerVariant[] = ["skin-1", "skin-2", "skin-3"];
  return variants[seq % variants.length];
}

export function createDemoWorkspaceRepository(
  options: DemoWorkspaceRepositoryOptions = {}
): DemoWorkspaceRepository {
  const storage = options.storage ?? getBrowserLocalStorage();
  const storageProvider = options.storageProvider;
  const now = options.now ?? (() => new Date());

  function saveSnapshot(snapshot: WorkspaceSnapshot): WorkspaceSnapshot {
    storage.setItem(DEMO_WORKSPACE_STORAGE_KEY, JSON.stringify(snapshot));
    return snapshot;
  }

  function loadSnapshot(): WorkspaceSnapshot {
    const raw = storage.getItem(DEMO_WORKSPACE_STORAGE_KEY);
    if (raw) {
      try {
        const parsed: unknown = JSON.parse(raw);
        if (isValidSnapshot(parsed)) {
          return {
            ...parsed,
            settings: {
              ...parsed.settings,
              currentOwnerFbUrl:
                typeof parsed.settings.currentOwnerFbUrl === "string"
                  ? parsed.settings.currentOwnerFbUrl
                  : DEMO_DEFAULT_CURRENT_OWNER_FB_URL,
              savedMiddlemen: hydrateSavedMiddlemen(
                parsed.settings.savedMiddlemen,
                DEMO_DEFAULT_SAVED_MIDDLEMEN
              ),
            },
            deals: parsed.deals.map((deal) => {
              let safeMmUrl = "";
              if (typeof deal.acquisitionMmFbUrl === "string") {
                try {
                  safeMmUrl = assertHttpsUrl(
                    deal.acquisitionMmFbUrl,
                    "Acquisition Middleman FB URL",
                    { allowEmpty: true }
                  );
                } catch {
                  safeMmUrl = "";
                }
              }
              return {
                ...deal,
                acquisitionMmFbUrl: safeMmUrl,
              };
            }),
            trades: parsed.trades ?? [],
            shareLinks: parsed.shareLinks ?? [],
          };
        }
      } catch {
        // Fall through and re-seed cleanly on corrupt storage
      }
    }

    const seeded = createDemoSeedSnapshot(now());
    return saveSnapshot(seeded);
  }

  function mutateDeal(
    snapshot: WorkspaceSnapshot,
    dealId: string,
    updater: (deal: Deal) => Deal
  ): { snapshot: WorkspaceSnapshot; deal: Deal } {
    const idx = snapshot.deals.findIndex((d) => d.id === dealId);
    if (idx === -1) {
      throw new Error(`Deal not found: ${dealId}`);
    }
    const updatedDeal = updater(snapshot.deals[idx]);
    const deals = [...snapshot.deals];
    deals[idx] = updatedDeal;
    return {
      snapshot: { ...snapshot, deals },
      deal: updatedDeal,
    };
  }

  function listInStockSummaries(at: Date = now()): DealSummary[] {
    const snapshot = loadSnapshot();
    return snapshot.deals
      .filter((deal) => deal.status === "in_stock")
      .map((deal) => summarizeDeal(deal, at, snapshot.settings));
  }

  function listClosedDeals(): ClosedDeal[] {
    return loadSnapshot().deals.filter(isClosedDeal);
  }

  function getDealById(dealId: string): Deal | undefined {
    return loadSnapshot().deals.find((deal) => deal.id === dealId);
  }

  function getOverviewMetrics(at: Date = now()): OverviewMetrics {
    const snapshot = loadSnapshot();
    const summaries = snapshot.deals
      .filter((deal) => deal.status === "in_stock")
      .map((deal) => summarizeDeal(deal, at, snapshot.settings));
    return calculateOverviewMetrics(summaries, snapshot.settings, snapshot.deals, at);
  }

  function setStockViewMode(mode: StockViewMode): WorkspaceSnapshot {
    const snapshot = loadSnapshot();
    return saveSnapshot({
      ...snapshot,
      preferences: {
        ...snapshot.preferences,
        stockViewMode: mode,
      },
    });
  }

  function quickAddDeal(input: QuickAddDealInput, at: Date = now()): Deal {
    const snapshot = loadSnapshot();
    const username = input.loginUsername.trim();
    if (!username) {
      throw new Error("Riot login username is required.");
    }

    const history = checkUsernameHistory(snapshot.deals, username);
    if (history.status === "duplicate_active") {
      throw new Error(
        `${username} is already in stock as ${history.dealCode}.`
      );
    }

    if (input.initialSkinProof) {
      const check = validateProofUpload(input.initialSkinProof);
      if (!check.ok) throw new Error(check.error);
    }

    const seq = snapshot.settings.nextDealSeq;
    const dealCode = formatDealCode(seq);
    const isoNow = at.toISOString();
    const newDeal: Deal = {
      id: dealCode.toLowerCase(),
      dealCode,
      loginUsername: username,
      boundEmail: "",
      currentRank: input.currentRank || "Unranked",
      peakRank: input.peakRank || input.currentRank || "Unranked",
      highlightNote: input.highlightNote.trim(),
      bannerVariant: input.bannerVariant ?? pickBannerVariant(seq),
      status: "in_stock",
      priorStatus: null,
      buyPrice: sanitizeInt(input.buyPrice),
      targetSellPrice: sanitizeInt(input.targetSellPrice),
      actualSellPrice: null,
      mmFeeBuy: sanitizeInt(input.mmFeeBuy),
      mmFeeSell: 0,
      transferFeeOut: sanitizeInt(input.transferFeeOut),
      transferFeeIn: sanitizeInt(input.transferFeeIn),
      otherFees: 0,
      refundPaidBack: 0,
      refundRecovered: 0,
      refundTransferFee: 0,
      refundNote: null,
      tradedFromCode: null,
      tradedToCode: null,
      tradeNote: null,
      realizedTradeSurplus: 0,
      driveBackupUrl: "",
      acquisitionMmFbUrl: "",
      flags: { ...input.flags },
      ownerChain: [],
      proofFiles: input.initialSkinProof
        ? [
            {
              id: makeId("pf"),
              category: "skin_image",
              displayName: input.initialSkinProof.displayName,
              mimeType: input.initialSkinProof.mimeType,
              fileSizeBytes: input.initialSkinProof.fileSizeBytes,
              storageKey: input.initialSkinProof.storageKey,
              dataUrl: input.initialSkinProof.dataUrl,
            },
          ]
        : [],
      acquiredAt: isoNow,
      capitalOriginAt: isoNow,
      closedAt: null,
    };

    saveSnapshot({
      ...snapshot,
      settings: {
        ...snapshot.settings,
        nextDealSeq: seq + 1,
      },
      deals: [newDeal, ...snapshot.deals],
    });

    return newDeal;
  }

  function updateDeal(dealId: string, patch: UpdateDealInput): Deal {
    const snapshot = loadSnapshot();
    if (patch.loginUsername !== undefined) {
      const nextUsername = patch.loginUsername.trim();
      if (!nextUsername) {
        throw new Error("Riot login username cannot be empty.");
      }
      const existing = snapshot.deals.find((d) => d.id === dealId);
      if (existing?.status === "in_stock") {
        const check = checkUsernameHistory(snapshot.deals, nextUsername, dealId);
        if (check.status === "duplicate_active") {
          throw new Error(
            `${nextUsername} is already in stock as ${check.dealCode}.`
          );
        }
      }
    }

    const { snapshot: next, deal } = mutateDeal(snapshot, dealId, (current) => ({
      ...current,
      loginUsername:
        patch.loginUsername !== undefined
          ? patch.loginUsername.trim()
          : current.loginUsername,
      boundEmail:
        patch.boundEmail !== undefined
          ? patch.boundEmail.trim()
          : current.boundEmail,
      currentRank: patch.currentRank ?? current.currentRank,
      peakRank: patch.peakRank ?? current.peakRank,
      highlightNote:
        patch.highlightNote !== undefined
          ? patch.highlightNote.trim()
          : current.highlightNote,
      buyPrice:
        patch.buyPrice !== undefined
          ? sanitizeInt(patch.buyPrice)
          : current.buyPrice,
      mmFeeBuy:
        patch.mmFeeBuy !== undefined
          ? sanitizeInt(patch.mmFeeBuy)
          : current.mmFeeBuy,
      transferFeeOut:
        patch.transferFeeOut !== undefined
          ? sanitizeInt(patch.transferFeeOut)
          : current.transferFeeOut,
      transferFeeIn:
        patch.transferFeeIn !== undefined
          ? sanitizeInt(patch.transferFeeIn)
          : current.transferFeeIn,
      targetSellPrice:
        patch.targetSellPrice !== undefined
          ? sanitizeInt(patch.targetSellPrice)
          : current.targetSellPrice,
      actualSellPrice:
        current.status === "sold" && patch.actualSellPrice !== undefined
          ? sanitizeInt(patch.actualSellPrice)
          : current.actualSellPrice,
      mmFeeSell:
        current.status === "sold" && patch.mmFeeSell !== undefined
          ? sanitizeInt(patch.mmFeeSell)
          : current.mmFeeSell,
      otherFees:
        patch.otherFees !== undefined
          ? sanitizeInt(patch.otherFees)
          : current.otherFees,
      driveBackupUrl:
        patch.driveBackupUrl !== undefined
          ? assertHttpsUrl(patch.driveBackupUrl, "Drive backup URL", {
              allowEmpty: true,
            })
          : current.driveBackupUrl,
      acquisitionMmFbUrl:
        patch.acquisitionMmFbUrl !== undefined
          ? assertHttpsUrl(
              patch.acquisitionMmFbUrl,
              "Acquisition Middleman FB URL",
              { allowEmpty: true }
            )
          : current.acquisitionMmFbUrl,
      flags: patch.flags ? { ...patch.flags } : current.flags,
    }));

    saveSnapshot(next);
    return deal;
  }

  async function deleteDeal(dealId: string): Promise<void> {
    const snapshot = loadSnapshot();
    const target = snapshot.deals.find((d) => d.id === dealId);
    if (!target) {
      throw new Error(`Deal not found: ${dealId}`);
    }

    if (storageProvider) {
      for (const file of target.proofFiles) {
        if (file.storageKey) {
          await storageProvider.deleteObject(file.storageKey);
        }
      }
    }

    saveSnapshot({
      ...snapshot,
      deals: snapshot.deals.filter((d) => d.id !== dealId),
      shareLinks: (snapshot.shareLinks ?? []).filter(
        (link) => link.dealId !== dealId
      ),
    });
  }

  function updateOwnerChain(dealId: string, entries: OwnerChainEntry[]): Deal {
    const snapshot = loadSnapshot();
    const normalized = entries
      .filter((entry) => entry.fbProfileUrl.trim().length > 0)
      .map((entry, idx) => ({
        id: entry.id || makeId("own"),
        position: idx + 1,
        ownerName: entry.ownerName.trim(),
        fbProfileUrl: assertHttpsUrl(entry.fbProfileUrl, "FB profile URL"),
        note: entry.note?.trim() || undefined,
      }));

    const { snapshot: next, deal } = mutateDeal(snapshot, dealId, (current) => ({
      ...current,
      ownerChain: normalized,
    }));
    saveSnapshot(next);
    return deal;
  }

  function addProofFile(
    dealId: string,
    proof: ProofFileUploadInput
  ): ProofFileRecord {
    const check = validateProofUpload(proof);
    if (!check.ok) {
      throw new Error(check.error);
    }
    const snapshot = loadSnapshot();
    const record: ProofFileRecord = {
      id: makeId("pf"),
      category: proof.category,
      displayName: proof.displayName.trim() || "proof",
      mimeType: proof.mimeType.trim().toLowerCase(),
      fileSizeBytes: sanitizeInt(proof.fileSizeBytes, 1),
      storageKey: proof.storageKey,
      dataUrl: proof.dataUrl,
    };

    const { snapshot: next } = mutateDeal(snapshot, dealId, (current) => ({
      ...current,
      proofFiles: [...current.proofFiles, record],
    }));
    saveSnapshot(next);
    return record;
  }

  async function removeProofFile(dealId: string, proofId: string): Promise<void> {
    const snapshot = loadSnapshot();
    const targetDeal = snapshot.deals.find((d) => d.id === dealId);
    if (!targetDeal) {
      throw new Error(`Deal not found: ${dealId}`);
    }
    const targetFile = targetDeal.proofFiles.find((f) => f.id === proofId);
    if (targetFile?.storageKey && storageProvider) {
      await storageProvider.deleteObject(targetFile.storageKey);
    }

    const { snapshot: next } = mutateDeal(snapshot, dealId, (current) => ({
      ...current,
      proofFiles: current.proofFiles.filter((f) => f.id !== proofId),
    }));
    saveSnapshot(next);
  }

  function markSold(
    dealId: string,
    input: MarkSoldInput,
    at: Date = now()
  ): Deal {
    const snapshot = loadSnapshot();
    const { snapshot: next, deal } = mutateDeal(snapshot, dealId, (current) => {
      if (current.status !== "in_stock") {
        throw new Error(`Deal ${current.dealCode} is not in stock.`);
      }
      return {
        ...current,
        status: "sold",
        priorStatus: "in_stock",
        actualSellPrice: sanitizeInt(input.actualSellPrice),
        mmFeeSell: sanitizeInt(input.mmFeeSell),
        transferFeeIn: sanitizeInt(input.transferFeeIn),
        closedAt: at.toISOString(),
      };
    });
    saveSnapshot(next);
    return deal;
  }

  function recordTrade(
    outgoingDealId: string,
    input: RecordTradeInput,
    at: Date = now()
  ): { outgoingDeal: Deal; incomingDeal: Deal; trade: TradeRecord } {
    const snapshot = loadSnapshot();
    const outgoing = snapshot.deals.find((d) => d.id === outgoingDealId);
    if (!outgoing) {
      throw new Error(`Deal not found: ${outgoingDealId}`);
    }
    if (outgoing.status !== "in_stock") {
      throw new Error(`Deal ${outgoing.dealCode} is not in stock.`);
    }

    const incomingUsername = input.incomingUsername.trim();
    if (!incomingUsername) {
      throw new Error("Incoming Riot login username is required.");
    }
    const dupCheck = checkUsernameHistory(snapshot.deals, incomingUsername);
    if (dupCheck.status === "duplicate_active") {
      throw new Error(
        `${incomingUsername} is already in stock as ${dupCheck.dealCode}.`
      );
    }

    if (input.incomingSkinProof) {
      const check = validateProofUpload(input.incomingSkinProof);
      if (!check.ok) throw new Error(check.error);
    }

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

    const seq = snapshot.settings.nextDealSeq;
    const incomingCode = formatDealCode(seq);
    const incomingId = incomingCode.toLowerCase();
    const isoNow = at.toISOString();

    const cashLabel =
      input.cashDirection === "you_added"
        ? `+₱${cashAmount} added`
        : input.cashDirection === "they_added"
          ? `-₱${cashAmount} received`
          : "Straight trade";
    const tradeNote = `Traded into ${incomingCode} (${cashLabel}, ₱${tradeMmFee} MM, ₱${tradeTransferFee} transfer)`;

    const updatedOutgoing: Deal = {
      ...outgoing,
      status: "traded",
      priorStatus: "in_stock",
      tradedToCode: incomingCode,
      tradeNote,
      realizedTradeSurplus,
      closedAt: isoNow,
    };

    const incomingDeal: Deal = {
      id: incomingId,
      dealCode: incomingCode,
      loginUsername: incomingUsername,
      boundEmail: "",
      currentRank: input.incomingCurrentRank || "Unranked",
      peakRank:
        input.incomingPeakRank || input.incomingCurrentRank || "Unranked",
      highlightNote: input.incomingHighlightNote.trim(),
      bannerVariant: input.incomingBannerVariant ?? pickBannerVariant(seq),
      status: "in_stock",
      priorStatus: null,
      buyPrice: incomingBuyPrice,
      targetSellPrice: sanitizeInt(input.incomingTargetSellPrice),
      actualSellPrice: null,
      mmFeeBuy: 0,
      mmFeeSell: 0,
      transferFeeOut: 0,
      transferFeeIn: snapshot.settings.defaultTransferFeeIn,
      otherFees: 0,
      refundPaidBack: 0,
      refundRecovered: 0,
      refundTransferFee: 0,
      refundNote: null,
      tradedFromCode: outgoing.dealCode,
      tradedToCode: null,
      tradeNote: null,
      realizedTradeSurplus: 0,
      driveBackupUrl: "",
      acquisitionMmFbUrl: "",
      flags: { ...input.incomingFlags },
      ownerChain: [],
      proofFiles: input.incomingSkinProof
        ? [
            {
              id: makeId("pf"),
              category: "skin_image",
              displayName: input.incomingSkinProof.displayName,
              mimeType: input.incomingSkinProof.mimeType,
              fileSizeBytes: input.incomingSkinProof.fileSizeBytes,
              storageKey: input.incomingSkinProof.storageKey,
              dataUrl: input.incomingSkinProof.dataUrl,
            },
          ]
        : [],
      acquiredAt: isoNow,
      capitalOriginAt: outgoing.capitalOriginAt,
      closedAt: null,
    };

    const tradeId = makeId("trade");
    const trade: TradeRecord = {
      id: tradeId,
      cashDirection: input.cashDirection,
      cashAmount,
      tradeMmFee,
      tradeTransferFee,
      realizedSurplus: realizedTradeSurplus,
      tradedAt: isoNow,
      legs: [
        {
          id: makeId("leg"),
          tradeId,
          dealId: outgoing.id,
          dealCode: outgoing.dealCode,
          direction: "out",
        },
        {
          id: makeId("leg"),
          tradeId,
          dealId: incomingDeal.id,
          dealCode: incomingDeal.dealCode,
          direction: "in",
        },
      ],
    };

    const nextDeals = snapshot.deals.map((d) =>
      d.id === outgoing.id ? updatedOutgoing : d
    );

    saveSnapshot({
      ...snapshot,
      settings: {
        ...snapshot.settings,
        nextDealSeq: seq + 1,
      },
      deals: [incomingDeal, ...nextDeals],
      trades: [trade, ...(snapshot.trades ?? [])],
    });

    return {
      outgoingDeal: updatedOutgoing,
      incomingDeal,
      trade,
    };
  }

  function markRefunded(
    dealId: string,
    input: MarkRefundedInput,
    at: Date = now()
  ): Deal {
    const snapshot = loadSnapshot();
    const { snapshot: next, deal } = mutateDeal(snapshot, dealId, (current) => {
      const priorStatus =
        current.status === "refunded" ? current.priorStatus : current.status;
      return {
        ...current,
        status: "refunded",
        priorStatus,
        refundPaidBack: sanitizeInt(input.refundPaidBack),
        refundRecovered: sanitizeInt(input.refundRecovered),
        refundTransferFee: sanitizeInt(input.refundTransferFee),
        refundNote: input.refundNote.trim() || "Refund settled",
        closedAt: current.closedAt ?? at.toISOString(),
      };
    });
    saveSnapshot(next);
    return deal;
  }

  function updateRefundRecovery(dealId: string, input: UpdateRefundInput): Deal {
    const snapshot = loadSnapshot();
    const { snapshot: next, deal } = mutateDeal(snapshot, dealId, (current) => {
      if (current.status !== "refunded") {
        throw new Error(`Deal ${current.dealCode} is not refunded.`);
      }
      return {
        ...current,
        refundPaidBack: sanitizeInt(input.refundPaidBack),
        refundRecovered: sanitizeInt(input.refundRecovered),
        refundTransferFee: sanitizeInt(input.refundTransferFee),
        refundNote: input.refundNote.trim() || current.refundNote,
      };
    });
    saveSnapshot(next);
    return deal;
  }

  function updateSettings(patch: UpdateSettingsInput): WorkspaceSnapshot {
    const snapshot = loadSnapshot();
    const warnDays =
      patch.agingWarnDays !== undefined
        ? sanitizeInt(patch.agingWarnDays, 1)
        : snapshot.settings.agingWarnDays;
    const rawUrgent =
      patch.agingUrgentDays !== undefined
        ? sanitizeInt(patch.agingUrgentDays, 1)
        : snapshot.settings.agingUrgentDays;
    const urgentDays = Math.max(warnDays, rawUrgent);

    const validatedCurrentOwnerFbUrl =
      patch.currentOwnerFbUrl !== undefined
        ? assertHttpsUrl(patch.currentOwnerFbUrl, "Current Owner FB URL", {
            allowEmpty: true,
          })
        : snapshot.settings.currentOwnerFbUrl;

    const validatedSavedMiddlemen =
      patch.savedMiddlemen !== undefined
        ? normalizeSavedMiddlemen(patch.savedMiddlemen)
        : snapshot.settings.savedMiddlemen;

    return saveSnapshot({
      ...snapshot,
      settings: {
        ...snapshot.settings,
        budgetCap:
          patch.budgetCap !== undefined
            ? sanitizeInt(patch.budgetCap)
            : snapshot.settings.budgetCap,
        defaultMmFeeBuy:
          patch.defaultMmFeeBuy !== undefined
            ? sanitizeInt(patch.defaultMmFeeBuy)
            : snapshot.settings.defaultMmFeeBuy,
        defaultTransferFeeOut:
          patch.defaultTransferFeeOut !== undefined
            ? sanitizeInt(patch.defaultTransferFeeOut)
            : snapshot.settings.defaultTransferFeeOut,
        defaultTransferFeeIn:
          patch.defaultTransferFeeIn !== undefined
            ? sanitizeInt(patch.defaultTransferFeeIn)
            : snapshot.settings.defaultTransferFeeIn,
        agingWarnDays: warnDays,
        agingUrgentDays: urgentDays,
        currentOwnerFbUrl: validatedCurrentOwnerFbUrl,
        savedMiddlemen: validatedSavedMiddlemen,
      },
    });
  }

  function createShareLink(dealId: string, at: Date = now()): ShareLinkRecord {
    const snapshot = loadSnapshot();
    const deal = snapshot.deals.find((d) => d.id === dealId);
    if (!deal) {
      throw new Error(`Deal not found: ${dealId}`);
    }
    const token = `demo-${deal.dealCode.toLowerCase()}`;
    const createdAt = at.toISOString();
    const expiresAt = new Date(at.getTime() + DAY_MS).toISOString();
    const record: ShareLinkRecord = {
      id: makeId("share"),
      dealId,
      token,
      createdAt,
      expiresAt,
      revokedAt: null,
    };

    const existing = (snapshot.shareLinks ?? []).filter(
      (link) => link.dealId !== dealId
    );
    saveSnapshot({
      ...snapshot,
      shareLinks: [record, ...existing],
    });
    return record;
  }

  function revokeShareLink(linkId: string, at: Date = now()): ShareLinkRecord {
    const snapshot = loadSnapshot();
    const links = snapshot.shareLinks ?? [];
    const idx = links.findIndex((l) => l.id === linkId);
    if (idx === -1) {
      throw new Error(`Share link not found: ${linkId}`);
    }
    const updated: ShareLinkRecord = {
      ...links[idx],
      revokedAt: at.toISOString(),
    };
    const nextLinks = [...links];
    nextLinks[idx] = updated;
    saveSnapshot({ ...snapshot, shareLinks: nextLinks });
    return updated;
  }

  function getShareLinksForDeal(dealId: string): ShareLinkRecord[] {
    const snapshot = loadSnapshot();
    return (snapshot.shareLinks ?? []).filter(
      (link) => link.dealId === dealId
    );
  }

  function resetDemo(): WorkspaceSnapshot {
    storage.removeItem(DEMO_WORKSPACE_STORAGE_KEY);
    storage.removeItem(DEMO_WALKTHROUGH_DISMISSED_STORAGE_KEY);
    const seeded = createDemoSeedSnapshot(now());
    return saveSnapshot(seeded);
  }

  return {
    loadSnapshot,
    listInStockSummaries,
    listClosedDeals,
    getDealById,
    getOverviewMetrics,
    setStockViewMode,
    quickAddDeal,
    updateDeal,
    deleteDeal,
    updateOwnerChain,
    addProofFile,
    removeProofFile,
    markSold,
    recordTrade,
    markRefunded,
    updateRefundRecovery,
    updateSettings,
    createShareLink,
    revokeShareLink,
    getShareLinksForDeal,
    resetDemo,
  };
}
