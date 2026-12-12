import { describe, expect, it } from "vitest";
import {
  calculateMonthlyEarningsSeries,
  calculateOverviewMetrics,
} from "@/lib/domain/calculations";
import { DEFAULT_WORKSPACE_SETTINGS } from "@/lib/domain/seed";
import type { Deal } from "@/lib/domain/types";

function makeDeal(overrides: Partial<Deal> = {}): Deal {
  return {
    id: "deal-1",
    dealCode: "FV-100",
    loginUsername: "val_test01",
    boundEmail: "test@example.com",
    currentRank: "Diamond 1",
    peakRank: "Ascendant 1",
    highlightNote: "Reaver Vandal",
    bannerVariant: "skin-1",
    status: "sold",
    priorStatus: null,
    buyPrice: 1000,
    targetSellPrice: 1500,
    actualSellPrice: 1500,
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
    acquiredAt: "2026-01-01T00:00:00.000Z",
    capitalOriginAt: "2026-01-01T00:00:00.000Z",
    closedAt: "2026-01-05T04:00:00.000Z",
    ...overrides,
  };
}

describe("calculateMonthlyEarningsSeries", () => {
  it("generates 6 ordered PHT months across a year boundary (Jan looking back to Aug)", () => {
    const now = new Date("2026-01-15T04:00:00.000Z"); // Jan 15, 2026 12:00 PHT
    const series = calculateMonthlyEarningsSeries([], now);

    expect(series).toHaveLength(6);
    expect(series.map((b) => b.monthKey)).toEqual([
      "2025-08",
      "2025-09",
      "2025-10",
      "2025-11",
      "2025-12",
      "2026-01",
    ]);
    expect(series.map((b) => b.shortLabel)).toEqual([
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
      "Jan",
    ]);
    expect(series.map((b) => b.monthName)).toEqual([
      "August",
      "September",
      "October",
      "November",
      "December",
      "January",
    ]);
    expect(series.every((b) => b.netProfit === 0 && b.closedCashExitCount === 0)).toBe(
      true
    );
  });

  it("attributes UTC+8 month-edge timestamps (23:30 UTC) into the next PHT month", () => {
    // 2026-05-31T23:30:00Z is 2026-06-01 07:30 PHT -> belongs to 2026-06
    const now = new Date("2026-06-10T04:00:00.000Z");
    const edgeDeal = makeDeal({
      id: "edge-1",
      dealCode: "FV-201",
      status: "sold",
      buyPrice: 1000,
      mmFeeBuy: 0,
      transferFeeOut: 0,
      transferFeeIn: 0,
      actualSellPrice: 1400, // +400
      closedAt: "2026-05-31T23:30:00.000Z",
    });

    const series = calculateMonthlyEarningsSeries([edgeDeal], now);
    const mayBucket = series.find((b) => b.monthKey === "2026-05");
    const junBucket = series.find((b) => b.monthKey === "2026-06");

    expect(mayBucket?.netProfit).toBe(0);
    expect(mayBucket?.closedCashExitCount).toBe(0);
    expect(junBucket?.netProfit).toBe(400);
    expect(junBucket?.closedCashExitCount).toBe(1);
  });

  it("attributes sold, traded-surplus, and refunded deals accurately including net-negative months", () => {
    const now = new Date("2026-12-10T04:00:00.000Z");
    const deals: Deal[] = [
      // Oct: sold (+500) + traded with surplus (+250) = +750, 1 cash exit
      makeDeal({
        id: "oct-sold",
        dealCode: "FV-301",
        status: "sold",
        buyPrice: 1000,
        mmFeeBuy: 0,
        transferFeeOut: 0,
        transferFeeIn: 0,
        actualSellPrice: 1500,
        closedAt: "2026-10-12T05:00:00.000Z",
      }),
      makeDeal({
        id: "oct-trade",
        dealCode: "FV-302",
        status: "traded",
        realizedTradeSurplus: 250,
        closedAt: "2026-10-18T05:00:00.000Z",
      }),
      // Nov: refunded (-900) + sold (+200) = -700, 2 cash exits
      makeDeal({
        id: "nov-refund",
        dealCode: "FV-303",
        status: "refunded",
        priorStatus: "sold",
        buyPrice: 1000,
        mmFeeBuy: 0,
        transferFeeOut: 0,
        transferFeeIn: 0,
        actualSellPrice: 1200,
        refundPaidBack: 1200,
        refundRecovered: 100,
        refundTransferFee: 0, // 1200 + 100 - (1000 + 1200) = -900
        closedAt: "2026-11-05T05:00:00.000Z",
      }),
      makeDeal({
        id: "nov-sold",
        dealCode: "FV-304",
        status: "sold",
        buyPrice: 1000,
        mmFeeBuy: 0,
        transferFeeOut: 0,
        transferFeeIn: 0,
        actualSellPrice: 1200, // +200
        closedAt: "2026-11-20T05:00:00.000Z",
      }),
      // In-stock deal must be ignored
      makeDeal({
        id: "active-1",
        dealCode: "FV-305",
        status: "in_stock",
        closedAt: null,
      }),
      // Deal older than 6 months must be excluded
      makeDeal({
        id: "old-1",
        dealCode: "FV-306",
        status: "sold",
        buyPrice: 1000,
        mmFeeBuy: 0,
        transferFeeOut: 0,
        transferFeeIn: 0,
        actualSellPrice: 2000,
        closedAt: "2026-05-01T05:00:00.000Z",
      }),
    ];

    const series = calculateMonthlyEarningsSeries(deals, now);
    expect(series.map((b) => b.monthKey)).toEqual([
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
      "2026-12",
    ]);

    const oct = series.find((b) => b.monthKey === "2026-10");
    const nov = series.find((b) => b.monthKey === "2026-11");
    const dec = series.find((b) => b.monthKey === "2026-12");

    expect(oct?.netProfit).toBe(750);
    expect(oct?.closedCashExitCount).toBe(1);

    expect(nov?.netProfit).toBe(-700);
    expect(nov?.closedCashExitCount).toBe(2);

    expect(dec?.netProfit).toBe(0);
    expect(dec?.closedCashExitCount).toBe(0);

    const overview = calculateOverviewMetrics(
      [],
      DEFAULT_WORKSPACE_SETTINGS,
      deals,
      now
    );
    expect(overview.monthlyEarnings).toEqual(series);
  });
});
