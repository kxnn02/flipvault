import { describe, expect, it } from "vitest";
import {
  calculateRealizedProfit,
  calculateTotalCost,
  filterClosedDeals,
} from "@/lib/domain/calculations";
import { createDemoWorkspaceRepository } from "@/lib/repository/demo-repository";
import { createMemoryStorage } from "@/lib/repository/storage-adapter";

const DAY_0 = new Date("2026-04-10T12:00:00.000Z");

describe("Field Polish #02: Deal Cost/Username Edits & History Search", () => {
  it("edits acquisition costs, fees, and loginUsername on an in_stock deal while keeping Overview cashTiedUp exact", () => {
    const repo = createDemoWorkspaceRepository({
      storage: createMemoryStorage(),
      now: () => DAY_0,
    });

    const beforeMetrics = repo.getOverviewMetrics(DAY_0);
    const original = repo.getDealById("fv-013")!;
    const originalCost = calculateTotalCost(original);

    const updated = repo.updateDeal("fv-013", {
      loginUsername: "  val_renamed_13  ",
      buyPrice: 1200,
      mmFeeBuy: 75,
      transferFeeOut: 15,
      transferFeeIn: 20,
    });

    expect(updated.loginUsername).toBe("val_renamed_13");
    expect(updated.buyPrice).toBe(1200);
    expect(updated.mmFeeBuy).toBe(75);
    expect(updated.transferFeeOut).toBe(15);
    expect(updated.transferFeeIn).toBe(20);
    expect(calculateTotalCost(updated)).toBe(1290);

    const afterMetrics = repo.getOverviewMetrics(DAY_0);
    expect(afterMetrics.cashTiedUp).toBe(
      beforeMetrics.cashTiedUp - originalCost + 1290
    );
  });

  it("rejects empty or duplicate active loginUsername on updateDeal, but allows keeping own username", () => {
    const repo = createDemoWorkspaceRepository({
      storage: createMemoryStorage(),
      now: () => DAY_0,
    });

    // Empty username rejected
    expect(() =>
      repo.updateDeal("fv-013", { loginUsername: "   " })
    ).toThrow(/cannot be empty/i);

    // Case-insensitive duplicate against another active in_stock deal (FV-012: val_kuro92)
    expect(() =>
      repo.updateDeal("fv-013", { loginUsername: "VAL_KURO92" })
    ).toThrow(/already in stock as FV-012/i);

    // Keeping own username (even with casing change) succeeds
    const sameUser = repo.updateDeal("fv-012", {
      loginUsername: "Val_Kuro92",
    });
    expect(sameUser.loginUsername).toBe("Val_Kuro92");
  });

  it("edits actualSellPrice and mmFeeSell on sold deals and ignores them on in_stock deals", () => {
    const repo = createDemoWorkspaceRepository({
      storage: createMemoryStorage(),
      now: () => DAY_0,
    });

    // Ignored on in_stock deal
    const activeAfter = repo.updateDeal("fv-013", {
      actualSellPrice: 9999,
      mmFeeSell: 500,
    });
    expect(activeAfter.actualSellPrice).toBeNull();
    expect(activeAfter.mmFeeSell).toBe(0);

    // Applied on sold deal (FV-010 is seeded as sold)
    const soldBefore = repo.getDealById("fv-010")!;
    expect(soldBefore.status).toBe("sold");
    const profitBefore = calculateRealizedProfit(soldBefore)!;
    const allTimeBefore = repo.getOverviewMetrics(DAY_0).allTimeNetProfit;

    const soldAfter = repo.updateDeal("fv-010", {
      buyPrice: 1000,
      mmFeeBuy: 50,
      transferFeeOut: 10,
      otherFees: 0,
      transferFeeIn: 10,
      actualSellPrice: 1800,
      mmFeeSell: 80,
    });

    // 1800 - (1000 + 50 + 10 + 0) - (80 + 10) = 650
    expect(soldAfter.actualSellPrice).toBe(1800);
    expect(soldAfter.mmFeeSell).toBe(80);
    expect(calculateRealizedProfit(soldAfter)).toBe(650);
    expect(repo.getOverviewMetrics(DAY_0).allTimeNetProfit).toBe(
      allTimeBefore - profitBefore + 650
    );
  });

  it("filters closed deals by status pill and instant search across code, rank, highlight, username, tradeNote, and refundNote", () => {
    const repo = createDemoWorkspaceRepository({
      storage: createMemoryStorage(),
      now: () => DAY_0,
    });

    const closed = repo.listClosedDeals();
    expect(closed.length).toBeGreaterThanOrEqual(3);

    // Search by deal code
    expect(filterClosedDeals(closed, "fv-010", "all").map((d) => d.dealCode)).toEqual([
      "FV-010",
    ]);

    // Search by login username (pullback lookup)
    expect(
      filterClosedDeals(closed, "fv004_old", "all").map((d) => d.dealCode)
    ).toEqual(["FV-004"]);

    // Search by refundNote
    const refundedDeal = closed.find((d) => d.status === "refunded")!;
    const refundToken = (refundedDeal.refundNote ?? "").split(" ")[0];
    expect(
      filterClosedDeals(closed, refundToken, "refunded").some(
        (d) => d.id === refundedDeal.id
      )
    ).toBe(true);

    // Search by rank and highlightNote
    const soldDeal = closed.find((d) => d.status === "sold")!;
    expect(
      filterClosedDeals(closed, soldDeal.currentRank, "sold").some(
        (d) => d.id === soldDeal.id
      )
    ).toBe(true);
    const highlightToken = soldDeal.highlightNote.split(" ")[0];
    expect(
      filterClosedDeals(closed, highlightToken, "all").some(
        (d) => d.id === soldDeal.id
      )
    ).toBe(true);

    // Search by tradeNote combined with status pill
    const tradedDeal = closed.find((d) => d.status === "traded")!;
    const tradeToken = (tradedDeal.tradeNote ?? "").split(" ")[0];
    expect(filterClosedDeals(closed, tradedDeal.dealCode, "sold")).toEqual([]);
    expect(
      filterClosedDeals(closed, tradeToken, "traded").some(
        (d) => d.id === tradedDeal.id
      )
    ).toBe(true);
  });
});
