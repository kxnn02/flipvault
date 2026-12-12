import { describe, expect, it } from "vitest";
import { resolveCapitalCycleLineage } from "@/lib/domain/calculations";
import { createDemoSeedSnapshot } from "@/lib/domain/seed";
import type { Deal, TradeRecord } from "@/lib/domain/types";

function makeDeal(overrides: Partial<Deal> & { id: string; dealCode: string }): Deal {
  return {
    loginUsername: `user_${overrides.id}`,
    boundEmail: `${overrides.id}@example.com`,
    currentRank: "Diamond 1",
    peakRank: "Ascendant 1",
    highlightNote: "Test bundle",
    bannerVariant: "skin-1",
    status: "in_stock",
    priorStatus: null,
    buyPrice: 1200,
    targetSellPrice: 1700,
    actualSellPrice: null,
    mmFeeBuy: 50,
    mmFeeSell: 0,
    transferFeeOut: 10,
    transferFeeIn: 10,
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
    flags: { wtr: true, receipts: true, cleanPremier: true },
    ownerChain: [],
    proofFiles: [],
    acquiredAt: "2026-12-01T00:00:00.000Z",
    capitalOriginAt: "2026-12-01T00:00:00.000Z",
    closedAt: null,
    ...overrides,
  };
}

describe("resolveCapitalCycleLineage", () => {
  it("returns an empty lineage when the target deal ID does not exist", () => {
    const snapshot = createDemoSeedSnapshot(new Date("2026-12-09T12:00:00.000Z"));
    const lineage = resolveCapitalCycleLineage(
      snapshot.deals,
      "does-not-exist",
      snapshot.trades
    );

    expect(lineage).toEqual({ hops: [], currentIndex: -1 });
  });

  it("returns a single-hop lineage for non-traded deals", () => {
    const snapshot = createDemoSeedSnapshot(new Date("2026-12-09T12:00:00.000Z"));
    const lineage = resolveCapitalCycleLineage(
      snapshot.deals,
      "fv-013",
      snapshot.trades
    );

    expect(lineage.hops).toHaveLength(1);
    expect(lineage.currentIndex).toBe(0);
    expect(lineage.hops[0]?.deal.dealCode).toBe("FV-013");
    expect(lineage.hops[0]?.isCurrent).toBe(true);
    expect(lineage.hops[0]?.outgoingTrade).toBeNull();
  });

  it("resolves a 2-hop chain (FV-008 -> FV-012) identically from either end with trade metadata", () => {
    const snapshot = createDemoSeedSnapshot(new Date("2026-12-09T12:00:00.000Z"));

    const fromEnd = resolveCapitalCycleLineage(
      snapshot.deals,
      "fv-012",
      snapshot.trades
    );
    expect(fromEnd.hops.map((hop) => hop.deal.dealCode)).toEqual([
      "FV-008",
      "FV-012",
    ]);
    expect(fromEnd.currentIndex).toBe(1);
    expect(fromEnd.hops[0]?.isCurrent).toBe(false);
    expect(fromEnd.hops[1]?.isCurrent).toBe(true);
    expect(fromEnd.hops[0]?.outgoingTrade).toMatchObject({
      fromDealCode: "FV-008",
      toDealCode: "FV-012",
      cashDirection: "you_added",
      cashAmount: 200,
      tradeFees: 60,
      realizedSurplus: 0,
    });
    expect(fromEnd.hops[1]?.outgoingTrade).toBeNull();

    const fromStart = resolveCapitalCycleLineage(
      snapshot.deals,
      "fv-008",
      snapshot.trades
    );
    expect(fromStart.hops.map((hop) => hop.deal.dealCode)).toEqual([
      "FV-008",
      "FV-012",
    ]);
    expect(fromStart.currentIndex).toBe(0);
    expect(fromStart.hops[0]?.isCurrent).toBe(true);
    expect(fromStart.hops[1]?.isCurrent).toBe(false);
    expect(fromStart.hops[0]?.outgoingTrade).toEqual(
      fromEnd.hops[0]?.outgoingTrade
    );
  });

  it("resolves a 3-hop chain from start, middle, and end in chronological order", () => {
    const fv004 = makeDeal({
      id: "fv-004",
      dealCode: "FV-004",
      status: "traded",
      tradedToCode: "FV-008",
      realizedTradeSurplus: 150,
      tradeNote: "They added ₱1,400",
    });
    const fv008 = makeDeal({
      id: "fv-008",
      dealCode: "FV-008",
      status: "traded",
      tradedFromCode: "FV-004",
      tradedToCode: "FV-012",
      realizedTradeSurplus: 0,
      tradeNote: "You added ₱200",
    });
    const fv012 = makeDeal({
      id: "fv-012",
      dealCode: "FV-012",
      status: "in_stock",
      tradedFromCode: "FV-008",
    });
    const trades: TradeRecord[] = [
      {
        id: "t-1",
        cashDirection: "they_added",
        cashAmount: 1400,
        tradeMmFee: 50,
        tradeTransferFee: 10,
        realizedSurplus: 150,
        tradedAt: "2026-12-03T00:00:00.000Z",
        legs: [
          { id: "l-1", tradeId: "t-1", dealId: "fv-004", dealCode: "FV-004", direction: "out" },
          { id: "l-2", tradeId: "t-1", dealId: "fv-008", dealCode: "FV-008", direction: "in" },
        ],
      },
      {
        id: "t-2",
        cashDirection: "you_added",
        cashAmount: 200,
        tradeMmFee: 50,
        tradeTransferFee: 10,
        realizedSurplus: 0,
        tradedAt: "2026-12-06T00:00:00.000Z",
        legs: [
          { id: "l-3", tradeId: "t-2", dealId: "fv-008", dealCode: "FV-008", direction: "out" },
          { id: "l-4", tradeId: "t-2", dealId: "fv-012", dealCode: "FV-012", direction: "in" },
        ],
      },
    ];
    const deals = [fv012, fv004, fv008];

    for (const [targetId, expectedIndex] of [
      ["fv-004", 0],
      ["fv-008", 1],
      ["fv-012", 2],
    ] as const) {
      const lineage = resolveCapitalCycleLineage(deals, targetId, trades);
      expect(lineage.hops.map((hop) => hop.deal.dealCode)).toEqual([
        "FV-004",
        "FV-008",
        "FV-012",
      ]);
      expect(lineage.currentIndex).toBe(expectedIndex);
      expect(lineage.hops[expectedIndex]?.isCurrent).toBe(true);
      expect(lineage.hops[0]?.outgoingTrade).toMatchObject({
        cashDirection: "they_added",
        cashAmount: 1400,
        tradeFees: 60,
        realizedSurplus: 150,
      });
      expect(lineage.hops[1]?.outgoingTrade).toMatchObject({
        cashDirection: "you_added",
        cashAmount: 200,
        tradeFees: 60,
        realizedSurplus: 0,
      });
      expect(lineage.hops[2]?.outgoingTrade).toBeNull();
    }
  });

  it("stops cleanly on missing dangling trade codes", () => {
    const deal = makeDeal({
      id: "fv-020",
      dealCode: "FV-020",
      tradedFromCode: "FV-999",
      tradedToCode: "FV-998",
    });

    const lineage = resolveCapitalCycleLineage([deal], "fv-020");
    expect(lineage.hops.map((hop) => hop.deal.dealCode)).toEqual(["FV-020"]);
    expect(lineage.currentIndex).toBe(0);
  });

  it("guards against cyclic trade references without looping or duplicating hops", () => {
    const a = makeDeal({
      id: "fv-a",
      dealCode: "FV-A",
      status: "traded",
      tradedFromCode: "FV-B",
      tradedToCode: "FV-B",
    });
    const b = makeDeal({
      id: "fv-b",
      dealCode: "FV-B",
      status: "traded",
      tradedFromCode: "FV-A",
      tradedToCode: "FV-A",
    });
    const selfCycle = makeDeal({
      id: "fv-self",
      dealCode: "FV-SELF",
      status: "traded",
      tradedFromCode: "FV-SELF",
      tradedToCode: "FV-SELF",
    });

    const cycleLineage = resolveCapitalCycleLineage([a, b], "fv-a");
    expect(cycleLineage.hops).toHaveLength(2);
    expect(new Set(cycleLineage.hops.map((h) => h.deal.dealCode)).size).toBe(2);

    const selfLineage = resolveCapitalCycleLineage([selfCycle], "fv-self");
    expect(selfLineage.hops.map((h) => h.deal.dealCode)).toEqual(["FV-SELF"]);
    expect(selfLineage.currentIndex).toBe(0);
  });
});
