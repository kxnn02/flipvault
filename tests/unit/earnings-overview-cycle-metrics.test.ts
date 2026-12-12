import { describe, expect, it } from "vitest";
import {
  calculateOverviewMetrics,
  calculateRealizedProfit,
  summarizeDeal,
  toPhtMonthKey,
} from "@/lib/domain/calculations";
import {
  createDemoSeedSnapshot,
  DEFAULT_WORKSPACE_SETTINGS,
} from "@/lib/domain/seed";
import type { Deal } from "@/lib/domain/types";

const FIXED_NOW = new Date("2026-04-15T10:00:00.000Z");

function makeDeal(overrides: Partial<Deal>): Deal {
  return {
    id: overrides.id ?? "deal-1",
    dealCode: overrides.dealCode ?? "FV-100",
    loginUsername: overrides.loginUsername ?? "user_100",
    boundEmail: overrides.boundEmail ?? "hold@gmail.com",
    currentRank: overrides.currentRank ?? "Diamond 1",
    peakRank: overrides.peakRank ?? "Ascendant 1",
    highlightNote: overrides.highlightNote ?? "Reaver Vandal",
    bannerVariant: overrides.bannerVariant ?? "skin-1",
    status: overrides.status ?? "in_stock",
    priorStatus: overrides.priorStatus ?? null,
    buyPrice: overrides.buyPrice ?? 1000,
    targetSellPrice: overrides.targetSellPrice ?? 1500,
    actualSellPrice: overrides.actualSellPrice ?? null,
    mmFeeBuy: overrides.mmFeeBuy ?? 50,
    mmFeeSell: overrides.mmFeeSell ?? 0,
    transferFeeOut: overrides.transferFeeOut ?? 10,
    transferFeeIn: overrides.transferFeeIn ?? 10,
    otherFees: overrides.otherFees ?? 0,
    refundPaidBack: overrides.refundPaidBack ?? 0,
    refundRecovered: overrides.refundRecovered ?? 0,
    refundTransferFee: overrides.refundTransferFee ?? 0,
    refundNote: overrides.refundNote ?? null,
    tradedFromCode: overrides.tradedFromCode ?? null,
    tradedToCode: overrides.tradedToCode ?? null,
    tradeNote: overrides.tradeNote ?? null,
    realizedTradeSurplus: overrides.realizedTradeSurplus ?? 0,
    driveBackupUrl: "",
    acquisitionMmFbUrl: "",
    flags: { wtr: true, receipts: true, cleanPremier: true },
    ownerChain: overrides.ownerChain ?? [
      {
        id: "own-1",
        position: 1,
        ownerName: "Owner 1",
        fbProfileUrl: "https://fb.com/owner1",
      },
    ],
    proofFiles: overrides.proofFiles ?? [
      {
        id: "pf-1",
        category: "skin_image",
        displayName: "Skin.png",
        mimeType: "image/png",
        fileSizeBytes: 100_000,
      },
    ],
    acquiredAt: overrides.acquiredAt ?? "2026-04-14T10:00:00.000Z",
    capitalOriginAt: overrides.capitalOriginAt ?? "2026-04-14T10:00:00.000Z",
    closedAt: overrides.closedAt ?? null,
  };
}

describe("Ticket 02 — True Cycle Average, Active Pipeline, Urgency Attention & Enriched Seed", () => {
  it("computes True Cycle Average across single-hop sold, refunded, multi-hop trade surplus, active trade surplus, and zero-cycle empty state", () => {
    // 1. Zero-cycle empty state
    const emptyMetrics = calculateOverviewMetrics(
      [],
      DEFAULT_WORKSPACE_SETTINGS,
      [],
      FIXED_NOW
    );
    expect(emptyMetrics.completedCycleCount).toBe(0);
    expect(emptyMetrics.avgNetPerCycle).toBeNull();
    expect(emptyMetrics.avgTurnDays).toBeNull();
    expect(emptyMetrics.activePipelineProfit).toBe(0);

    // 2. Single-hop sold (+430), single-hop refunded (-70), 3-hop chain with prior surpluses (+100 + +50 + exit +300 = +450),
    //    and an active trade chain whose traded parent has +200 surplus (counted in allTime/thisMonth, NOT in completed cycles)
    const soldSingle = makeDeal({
      id: "d-sold",
      dealCode: "FV-201",
      status: "sold",
      buyPrice: 1000,
      mmFeeBuy: 50,
      transferFeeOut: 10,
      transferFeeIn: 10,
      actualSellPrice: 1500, // 1500 - 1060 - 10 = +430
      closedAt: "2026-04-14T10:00:00.000Z",
    });

    const refundedSingle = makeDeal({
      id: "d-ref",
      dealCode: "FV-202",
      status: "refunded",
      priorStatus: "sold",
      buyPrice: 1400,
      mmFeeBuy: 50,
      transferFeeOut: 10,
      transferFeeIn: 10,
      otherFees: 10,
      actualSellPrice: 1950,
      refundPaidBack: 1950,
      refundRecovered: 1410,
      refundTransferFee: 0, // -70
      closedAt: "2026-04-12T10:00:00.000Z",
    });

    const hop1 = makeDeal({
      id: "d-hop1",
      dealCode: "FV-203",
      status: "traded",
      tradedFromCode: null,
      tradedToCode: "FV-204",
      realizedTradeSurplus: 100,
      closedAt: "2026-03-01T10:00:00.000Z",
    });
    const hop2 = makeDeal({
      id: "d-hop2",
      dealCode: "FV-204",
      status: "traded",
      tradedFromCode: "FV-203",
      tradedToCode: "FV-205",
      realizedTradeSurplus: 50,
      closedAt: "2026-03-03T10:00:00.000Z",
    });
    const hop3Exit = makeDeal({
      id: "d-hop3",
      dealCode: "FV-205",
      status: "sold",
      tradedFromCode: "FV-204",
      buyPrice: 0,
      mmFeeBuy: 0,
      transferFeeOut: 0,
      transferFeeIn: 10,
      actualSellPrice: 310, // +300 exit; full cycle = 300 + 50 + 100 = +450
      closedAt: "2026-03-05T10:00:00.000Z",
    });

    const activeTradeParent = makeDeal({
      id: "d-active-parent",
      dealCode: "FV-206",
      status: "traded",
      tradedFromCode: null,
      tradedToCode: "FV-207",
      realizedTradeSurplus: 200,
      closedAt: "2026-04-13T10:00:00.000Z",
    });
    const activeTradeChild = makeDeal({
      id: "d-active-child",
      dealCode: "FV-207",
      status: "in_stock",
      tradedFromCode: "FV-206",
      buyPrice: 0,
      mmFeeBuy: 0,
      transferFeeOut: 0,
      transferFeeIn: 10,
      targetSellPrice: 600, // projected = +590
    });

    const allDeals = [
      soldSingle,
      refundedSingle,
      hop1,
      hop2,
      hop3Exit,
      activeTradeParent,
      activeTradeChild,
    ];
    const inStockSummaries = [
      summarizeDeal(activeTradeChild, FIXED_NOW, DEFAULT_WORKSPACE_SETTINGS),
    ];

    const metrics = calculateOverviewMetrics(
      inStockSummaries,
      DEFAULT_WORKSPACE_SETTINGS,
      allDeals,
      FIXED_NOW
    );

    // 3 completed cycles: soldSingle (+430), refundedSingle (-70), hop3Exit (+450) -> total = 810, avg = 270
    expect(metrics.completedCycleCount).toBe(3);
    expect(metrics.avgNetPerCycle).toBe(270);
    // allTime includes activeTradeParent (+200): 810 + 200 = 1010
    expect(metrics.allTimeNetProfit).toBe(1010);
    // thisMonth (April 2026): soldSingle (+430) + refundedSingle (-70) + activeTradeParent (+200) = 560
    expect(metrics.thisMonthNetProfit).toBe(560);
    expect(metrics.activePipelineProfit).toBe(590);
  });

  it("terminates safely on malformed circular tradedFromCode references", () => {
    const loopA = makeDeal({
      id: "loop-a",
      dealCode: "FV-301",
      status: "traded",
      tradedFromCode: "FV-302",
      realizedTradeSurplus: 80,
      closedAt: "2026-04-10T10:00:00.000Z",
    });
    const loopB = makeDeal({
      id: "loop-b",
      dealCode: "FV-302",
      status: "sold",
      tradedFromCode: "FV-301",
      buyPrice: 0,
      mmFeeBuy: 0,
      transferFeeOut: 0,
      transferFeeIn: 10,
      actualSellPrice: 210, // +200
      closedAt: "2026-04-11T10:00:00.000Z",
    });

    const metrics = calculateOverviewMetrics(
      [],
      DEFAULT_WORKSPACE_SETTINGS,
      [loopA, loopB],
      FIXED_NOW
    );
    expect(metrics.completedCycleCount).toBe(1);
    expect(metrics.avgNetPerCycle).toBe(280);
  });

  it("sorts Needs Attention strictly by urgency tier, cashLockedDays, missing-item count, and oldest capitalOriginAt", () => {
    const freshMissing1Newer = makeDeal({
      id: "f1-new",
      dealCode: "FV-401",
      boundEmail: "",
      acquiredAt: "2026-04-15T08:00:00.000Z",
      capitalOriginAt: "2026-04-15T08:00:00.000Z",
    });
    const freshMissing1Older = makeDeal({
      id: "f1-old",
      dealCode: "FV-402",
      boundEmail: "",
      acquiredAt: "2026-04-14T08:00:00.000Z",
      capitalOriginAt: "2026-04-14T08:00:00.000Z",
    });
    const freshMissing2 = makeDeal({
      id: "f2",
      dealCode: "FV-403",
      boundEmail: "",
      ownerChain: [],
      acquiredAt: "2026-04-15T09:00:00.000Z",
      capitalOriginAt: "2026-04-15T09:00:00.000Z",
    });
    const warn3d = makeDeal({
      id: "w3",
      dealCode: "FV-404",
      acquiredAt: "2026-04-12T08:00:00.000Z",
      capitalOriginAt: "2026-04-12T08:00:00.000Z",
    });
    const warn4dDual = makeDeal({
      id: "w4",
      dealCode: "FV-405",
      boundEmail: "",
      acquiredAt: "2026-04-11T08:00:00.000Z",
      capitalOriginAt: "2026-04-11T08:00:00.000Z",
    });
    const urgent6d = makeDeal({
      id: "u6",
      dealCode: "FV-406",
      acquiredAt: "2026-04-09T08:00:00.000Z",
      capitalOriginAt: "2026-04-09T08:00:00.000Z",
    });
    const urgent8dDual = makeDeal({
      id: "u8",
      dealCode: "FV-407",
      boundEmail: "",
      ownerChain: [],
      acquiredAt: "2026-04-07T08:00:00.000Z",
      capitalOriginAt: "2026-04-07T08:00:00.000Z",
    });

    const summaries = [
      freshMissing1Newer,
      warn3d,
      freshMissing2,
      urgent6d,
      freshMissing1Older,
      warn4dDual,
      urgent8dDual,
    ].map((d) => summarizeDeal(d, FIXED_NOW, DEFAULT_WORKSPACE_SETTINGS));

    const metrics = calculateOverviewMetrics(
      summaries,
      DEFAULT_WORKSPACE_SETTINGS,
      [],
      FIXED_NOW
    );

    expect(metrics.attentionItems.map((i) => i.deal.dealCode)).toEqual([
      "FV-407", // urgent 8d (also missing 2)
      "FV-406", // urgent 6d
      "FV-405", // warn 4d (also missing 1)
      "FV-404", // warn 3d
      "FV-403", // fresh missing 2
      "FV-402", // fresh missing 1 (older origin)
      "FV-401", // fresh missing 1 (newer origin)
    ]);
    expect(metrics.attentionItems[0].missingSetup).toEqual([
      "Bound email",
      "Owner chain",
    ]);
  });

  it("enriches the demo seed with 3-4 months of closed history, a negative month, intact active stock, and valid nextDealSeq", () => {
    const snapshot = createDemoSeedSnapshot(FIXED_NOW);
    const active = snapshot.deals.filter((d) => d.status === "in_stock");
    const closed = snapshot.deals.filter((d) => d.status !== "in_stock");

    expect(active.map((d) => d.dealCode)).toEqual(["FV-012", "FV-013", "FV-011"]);
    expect(closed.length).toBeGreaterThanOrEqual(9);
    expect(closed.length).toBeLessThanOrEqual(11);

    // Every seeded deal code number is strictly less than nextDealSeq
    for (const deal of snapshot.deals) {
      const num = Number(deal.dealCode.replace("FV-", ""));
      expect(num).toBeLessThan(snapshot.settings.nextDealSeq);
    }

    // Closed deals span at least 4 distinct PHT calendar months and include at least one net-negative month
    const monthlyTotals = new Map<string, number>();
    for (const deal of closed) {
      const key = deal.closedAt ? toPhtMonthKey(deal.closedAt) : null;
      expect(key).not.toBeNull();
      if (!key) continue;
      monthlyTotals.set(
        key,
        (monthlyTotals.get(key) ?? 0) + (calculateRealizedProfit(deal) ?? 0)
      );
    }

    expect(monthlyTotals.size).toBeGreaterThanOrEqual(4);
    expect([...monthlyTotals.values()].some((net) => net < 0)).toBe(true);
  });
});
