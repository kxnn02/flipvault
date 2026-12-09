import { describe, expect, it } from "vitest";
import {
  calculateDealTurnDays,
  calculateRealizedProfit,
  calculateTotalCost,
  filterClosedDeals,
  filterInStockSummaries,
} from "@/lib/domain/calculations";
import { createDemoWorkspaceRepository } from "@/lib/repository/demo-repository";
import { createMemoryStorage } from "@/lib/repository/storage-adapter";
import { createInMemoryStorageProvider } from "@/lib/storage/storage-provider";

const DAY_0 = new Date("2026-04-10T12:00:00.000Z");
const DAY_3 = new Date("2026-04-13T12:00:00.000Z");
const DAY_5 = new Date("2026-04-15T12:00:00.000Z");

describe("FlipVault Workspace Repository Workflows (Tickets 02-08, 10)", () => {
  it("creates sequential FV-014 deals via quickAddDeal, blocks active duplicates, and surfaces prior refunded warnings", () => {
    const repo = createDemoWorkspaceRepository({
      storage: createMemoryStorage(),
      now: () => DAY_0,
    });

    // Reject active duplicate case-insensitively
    expect(() =>
      repo.quickAddDeal({
        loginUsername: "  VAL_KURO92  ",
        buyPrice: 1000,
        targetSellPrice: 1500,
        mmFeeBuy: 50,
        transferFeeOut: 10,
        transferFeeIn: 10,
        currentRank: "Gold 2",
        peakRank: "Platinum 1",
        highlightNote: "Duplicate attempt",
        flags: { wtr: true, receipts: false, cleanPremier: true },
      })
    ).toThrow(/already in stock/i);

    // Allow legitimate re-buy of prior refunded account (fv004_old)
    const rebuy = repo.quickAddDeal({
      loginUsername: "fv004_old",
      buyPrice: 900,
      targetSellPrice: 1450,
      mmFeeBuy: 50,
      transferFeeOut: 10,
      transferFeeIn: 10,
      currentRank: "Diamond 1",
      peakRank: "Diamond 3",
      highlightNote: "Re-bought after resolution",
      flags: { wtr: true, receipts: true, cleanPremier: true },
    });

    expect(rebuy.dealCode).toBe("FV-014");
    expect(rebuy.status).toBe("in_stock");
    expect("password" in rebuy).toBe(false);
    expect(calculateTotalCost(rebuy)).toBe(960);
    expect(repo.loadSnapshot().settings.nextDealSeq).toBe(15);
  });

  it("updates Bound Email, Owner Chain, Proof files, and triggers StorageProvider deleteObject cleanup", async () => {
    const fakeStorage = createInMemoryStorageProvider();
    const repo = createDemoWorkspaceRepository({
      storage: createMemoryStorage(),
      storageProvider: fakeStorage,
      now: () => DAY_0,
    });

    repo.updateDeal("fv-013", {
      boundEmail: "ken.hold04@gmail.com",
      driveBackupUrl: "https://drive.google.com/drive/folders/fv013",
    });
    repo.updateOwnerChain("fv-013", [
      {
        id: "own-1",
        position: 99,
        ownerName: "OG",
        fbProfileUrl: "https://fb.com/og",
      },
      {
        id: "own-2",
        position: 50,
        ownerName: "Reseller",
        fbProfileUrl: "https://fb.com/reseller",
      },
    ]);

    const addedProof = repo.addProofFile("fv-013", {
      category: "prior_mm_gc",
      displayName: "MM_GC.png",
      mimeType: "image/png",
      fileSizeBytes: 50_000,
      storageKey: "deals/fv-013/mm-gc.png",
    });

    const fv013 = repo
      .listInStockSummaries(DAY_0)
      .find((s) => s.deal.id === "fv-013");
    expect(fv013?.missingSetup).toEqual([]);
    expect(fv013?.deal.ownerChain.map((e) => e.position)).toEqual([1, 2]);

    // Reject invalid MIME and > 10MB files
    expect(() =>
      repo.addProofFile("fv-013", {
        category: "other",
        displayName: "bad.gif",
        mimeType: "image/gif",
        fileSizeBytes: 1000,
      })
    ).toThrow(/PNG, JPEG, WebP, or PDF/i);

    await repo.removeProofFile("fv-013", addedProof.id);
    expect(fakeStorage.deletedKeys).toEqual(["deals/fv-013/mm-gc.png"]);

    // Deleting a deal cleans up all remaining storage keys
    repo.addProofFile("fv-011", {
      category: "other",
      displayName: "extra.pdf",
      mimeType: "application/pdf",
      fileSizeBytes: 42_000,
      storageKey: "deals/fv-011/extra.pdf",
    });
    await repo.deleteDeal("fv-011");
    expect(fakeStorage.deletedKeys).toContain("deals/fv-011/extra.pdf");
    expect(
      repo.loadSnapshot().deals.some((d) => d.id === "fv-011")
    ).toBe(false);
  });

  it("transitions deals via markSold, recalculates Overview metrics, and updates History", () => {
    let clock = DAY_0;
    const repo = createDemoWorkspaceRepository({
      storage: createMemoryStorage(),
      now: () => clock,
    });

    const before = repo.getOverviewMetrics(clock);
    expect(before.cashTiedUp).toBe(3530);

    clock = DAY_3;
    const sold = repo.markSold("fv-013", {
      actualSellPrice: 1750,
      mmFeeSell: 50,
      transferFeeIn: 10,
    });

    expect(sold.status).toBe("sold");
    expect(sold.closedAt).toBe(DAY_3.toISOString());
    // totalCost = 1160; net = 1750 - 1160 - 60 = 530
    expect(calculateRealizedProfit(sold)).toBe(530);

    const after = repo.getOverviewMetrics(clock);
    expect(after.activeCount).toBe(2);
    expect(after.cashTiedUp).toBe(3530 - 1160);
    expect(after.allTimeNetProfit).toBe(2670 + 530);
    expect(after.thisMonthNetProfit).toBe(650 + 530);
  });

  it("handles 2-hop trades preserving capitalOriginAt, cost carryover, surplus clamping, and dual aging", () => {
    let clock = DAY_0;
    const repo = createDemoWorkspaceRepository({
      storage: createMemoryStorage(),
      now: () => clock,
    });

    // Hop 1: FV-013 (cost 1160, acquired 1d ago) -> FV-014 (they added 400, MM 50, transfer 10 -> 1160 - 400 + 60 = 820)
    const { outgoingDeal: out1, incomingDeal: hop1 } = repo.recordTrade("fv-013", {
      cashDirection: "they_added",
      cashAmount: 400,
      tradeMmFee: 50,
      tradeTransferFee: 10,
      incomingUsername: "trade_hop_one",
      incomingTargetSellPrice: 1500,
      incomingCurrentRank: "Diamond 3",
      incomingPeakRank: "Ascendant 1",
      incomingHighlightNote: "Hop 1 bundle",
      incomingFlags: { wtr: true, receipts: false, cleanPremier: true },
    });

    expect(out1.status).toBe("traded");
    expect(out1.tradedToCode).toBe("FV-014");
    expect(out1.realizedTradeSurplus).toBe(0);
    expect(hop1.dealCode).toBe("FV-014");
    expect(hop1.buyPrice).toBe(820);
    expect(hop1.tradedFromCode).toBe("FV-013");
    // Preserved capitalOriginAt from FV-013 (1 day before DAY_0)
    expect(hop1.capitalOriginAt).toBe(out1.capitalOriginAt);

    // Advance 3 days -> heldDays = 3, cashLockedDays = 4 (warn)
    clock = DAY_3;
    const hop1Summary = repo
      .listInStockSummaries(clock)
      .find((s) => s.deal.id === hop1.id)!;
    expect(hop1Summary.aging).toMatchObject({
      heldDays: 3,
      cashLockedDays: 4,
      severity: "warn",
      label: "Held 3d, locked 4d",
    });

    // Hop 2: Surplus trade! They added 1000 -> rawBasis = 820 - 1000 + 50 = -130 -> clamp buyPrice=0, surplus=130
    clock = DAY_5;
    const { outgoingDeal: out2, incomingDeal: hop2 } = repo.recordTrade(hop1.id, {
      cashDirection: "they_added",
      cashAmount: 1000,
      tradeMmFee: 50,
      tradeTransferFee: 0,
      incomingUsername: "trade_hop_two",
      incomingTargetSellPrice: 900,
      incomingCurrentRank: "Platinum 2",
      incomingPeakRank: "Diamond 1",
      incomingHighlightNote: "Hop 2 surplus",
      incomingFlags: { wtr: false, receipts: false, cleanPremier: true },
    });

    expect(out2.realizedTradeSurplus).toBe(130);
    expect(calculateRealizedProfit(out2)).toBe(130);
    expect(hop2.buyPrice).toBe(0);
    expect(calculateTotalCost(hop2)).toBe(0);
    // Original capitalOriginAt still preserved across 2 hops -> 6 days locked at DAY_5 -> urgent!
    expect(hop2.capitalOriginAt).toBe(out1.capitalOriginAt);
    const hop2Summary = repo
      .listInStockSummaries(clock)
      .find((s) => s.deal.id === hop2.id)!;
    expect(hop2Summary.aging.severity).toBe("urgent");
    expect(hop2Summary.aging.cashLockedDays).toBe(6);

    // Final sell of Hop 2
    const finalSold = repo.markSold(hop2.id, {
      actualSellPrice: 850,
      mmFeeSell: 50,
      transferFeeIn: 10,
    });
    expect(calculateRealizedProfit(finalSold)).toBe(790);
    expect(calculateDealTurnDays(finalSold)).toBe(6);
  });

  it("supports pre-sale, post-sale domino/split, and post-trade refunds with subsequent recovery edits", () => {
    const repo = createDemoWorkspaceRepository({
      storage: createMemoryStorage(),
      now: () => DAY_0,
    });

    // Post-sale domino refund on FV-010 (sold 2600, totalCost 1870, sellFees 10 -> prior profit 720)
    // Pay buyer back 2600, recover 1800 from OG owner, 10 transfer fee -> (2590 + 1800) - (1870 + 2600 + 10) = -90
    const refundedSold = repo.markRefunded("fv-010", {
      refundPaidBack: 2600,
      refundRecovered: 1800,
      refundTransferFee: 10,
      refundNote: "Domino partial settled",
    });
    expect(refundedSold.status).toBe("refunded");
    expect(refundedSold.priorStatus).toBe("sold");
    expect(refundedSold.actualSellPrice).toBe(2600);
    expect(calculateRealizedProfit(refundedSold)).toBe(-90);

    // Later domino payout recovers remaining 70 -> (2590 + 1870) - (1870 + 2600 + 10) = -20
    const updatedRecovery = repo.updateRefundRecovery("fv-010", {
      refundPaidBack: 2600,
      refundRecovered: 1870,
      refundTransferFee: 10,
      refundNote: "Full domino settled (-₱20 fees)",
    });
    expect(calculateRealizedProfit(updatedRecovery)).toBe(-20);

    // Pre-sale refund on active FV-013 (totalCost 1160): recovered 1100 -> -60
    const refundedActive = repo.markRefunded("fv-013", {
      refundPaidBack: 0,
      refundRecovered: 1100,
      refundTransferFee: 0,
      refundNote: "Pulled before sale",
    });
    expect(refundedActive.priorStatus).toBe("in_stock");
    expect(calculateRealizedProfit(refundedActive)).toBe(-60);
    expect(
      repo.listInStockSummaries(DAY_0).some((s) => s.deal.id === "fv-013")
    ).toBe(false);

    // Post-trade refund on FV-008 (totalCost 1300): split loss paid back 500 -> -1800
    const refundedTraded = repo.markRefunded("fv-008", {
      refundPaidBack: 500,
      refundRecovered: 0,
      refundTransferFee: 0,
      refundNote: "Post-trade split",
    });
    expect(refundedTraded.priorStatus).toBe("traded");
    expect(calculateRealizedProfit(refundedTraded)).toBe(-1800);
  });

  it("persists Settings changes and recalculates Overview budget cap and aging thresholds immediately", () => {
    const storage = createMemoryStorage();
    const repo = createDemoWorkspaceRepository({
      storage,
      now: () => DAY_0,
    });

    repo.updateSettings({
      budgetCap: 8000,
      defaultMmFeeBuy: 80,
      defaultTransferFeeOut: 15,
      defaultTransferFeeIn: 15,
      agingWarnDays: 5,
      agingUrgentDays: 8,
    });

    const reloaded = createDemoWorkspaceRepository({
      storage,
      now: () => DAY_0,
    });
    const metrics = reloaded.getOverviewMetrics(DAY_0);
    expect(metrics.budgetCap).toBe(8000);
    expect(metrics.budgetRemaining).toBe(8000 - 3530);
    // FV-011 is 4d (fresh under 5d warn), FV-012 is 6d (warn under 8d urgent)
    const summaries = reloaded.listInStockSummaries(DAY_0);
    expect(summaries.find((s) => s.deal.dealCode === "FV-011")?.aging.severity).toBe(
      "fresh"
    );
    expect(summaries.find((s) => s.deal.dealCode === "FV-012")?.aging.severity).toBe(
      "warn"
    );
  });

  it("persists Unchecked for currentRank and peakRank across quickAdd, update, trade, sell, and search", () => {
    const storage = createMemoryStorage();
    const repo = createDemoWorkspaceRepository({
      storage,
      now: () => DAY_0,
    });

    const created = repo.quickAddDeal({
      loginUsername: "unchecked_acc_01",
      buyPrice: 900,
      targetSellPrice: 1400,
      mmFeeBuy: 50,
      transferFeeOut: 10,
      transferFeeIn: 10,
      currentRank: "Unchecked",
      peakRank: "Unchecked",
      highlightNote: "",
      flags: { wtr: false, receipts: false, cleanPremier: false },
    });
    expect(created.currentRank).toBe("Unchecked");
    expect(created.peakRank).toBe("Unchecked");

    const reloaded = createDemoWorkspaceRepository({
      storage,
      now: () => DAY_0,
    });
    const inStock = reloaded.listInStockSummaries(DAY_0);
    expect(filterInStockSummaries(inStock, "unchecked", "all").map((s) => s.deal.id)).toEqual([
      created.id,
    ]);

    const updated = reloaded.updateDeal(created.id, {
      currentRank: "Gold 2",
      peakRank: "Unchecked",
    });
    expect(updated.currentRank).toBe("Gold 2");
    expect(updated.peakRank).toBe("Unchecked");

    const { outgoingDeal, incomingDeal } = reloaded.recordTrade(created.id, {
      cashDirection: "straight",
      cashAmount: 0,
      tradeMmFee: 50,
      tradeTransferFee: 10,
      incomingUsername: "unchecked_trade_02",
      incomingTargetSellPrice: 1600,
      incomingCurrentRank: "Unchecked",
      incomingPeakRank: "Unchecked",
      incomingHighlightNote: "",
      incomingFlags: { wtr: false, receipts: false, cleanPremier: false },
    });
    expect(outgoingDeal.peakRank).toBe("Unchecked");
    expect(incomingDeal.currentRank).toBe("Unchecked");
    expect(incomingDeal.peakRank).toBe("Unchecked");

    const sold = reloaded.markSold(incomingDeal.id, {
      actualSellPrice: 1600,
      mmFeeSell: 0,
      transferFeeIn: 10,
    });
    expect(sold.currentRank).toBe("Unchecked");
    expect(
      filterClosedDeals(reloaded.listClosedDeals(), "unchecked", "all").map((d) => d.id)
    ).toEqual([sold.id, outgoingDeal.id]);
  });
});
