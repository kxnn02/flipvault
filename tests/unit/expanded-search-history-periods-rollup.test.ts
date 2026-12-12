import { describe, expect, it } from "vitest";
import {
  calculateHistoryRollup,
  filterClosedDeals,
  filterInStockSummaries,
  formatPhtMonthLabel,
  summarizeDeal,
  toPhtMonthKey,
} from "@/lib/domain/calculations";
import { createDemoSeedSnapshot } from "@/lib/domain/seed";
import type { ClosedDeal, Deal } from "@/lib/domain/types";

function makeClosedDeal(overrides: Partial<ClosedDeal>): ClosedDeal {
  const base: ClosedDeal = {
    id: "deal-closed-1",
    dealCode: "FV-100",
    loginUsername: "val_test_01",
    boundEmail: "vault.alpha@example.com",
    currentRank: "Ascendant 1",
    peakRank: "Immortal 1",
    highlightNote: "Kuronami Vandal",
    bannerVariant: "skin-1",
    status: "sold",
    priorStatus: "in_stock",
    buyPrice: 2000,
    targetSellPrice: 2800,
    actualSellPrice: 2700,
    mmFeeBuy: 50,
    mmFeeSell: 50,
    transferFeeOut: 15,
    transferFeeIn: 15,
    otherFees: 0,
    refundPaidBack: 0,
    refundRecovered: 0,
    refundTransferFee: 0,
    refundNote: null,
    tradedFromCode: null,
    tradedToCode: null,
    tradeNote: null,
    realizedTradeSurplus: 0,
    acquisitionMmFbUrl: "",
    flags: { wtr: true, receipts: true, cleanPremier: true },
    ownerChain: [
      {
        id: "oc-1",
        position: 1,
        ownerName: "Marco Reyes",
        fbProfileUrl: "https://fb.com/marco.reyes.val",
      },
    ],
    proofFiles: [],
    acquiredAt: "2026-11-20T00:00:00.000Z",
    capitalOriginAt: "2026-11-20T00:00:00.000Z",
    closedAt: "2026-11-25T10:00:00.000Z",
  };
  return { ...base, ...overrides };
}

describe("Expanded In Stock and History search", () => {
  it("matches In Stock deals by boundEmail, ownerName, and fbProfileUrl case-insensitively", () => {
    const now = new Date("2026-12-10T04:00:00.000Z");
    const snapshot = createDemoSeedSnapshot(now);
    const inStockDeals: Deal[] = snapshot.deals.filter(
      (d) => d.status === "in_stock"
    );
    const summaries = inStockDeals.map((d) =>
      summarizeDeal(d, now, snapshot.settings)
    );

    const target = summaries.find((s) => s.deal.boundEmail.trim().length > 0);
    expect(target).toBeDefined();

    // Match by boundEmail (mixed case)
    const byEmail = filterInStockSummaries(
      summaries,
      target!.deal.boundEmail.toUpperCase(),
      "all"
    );
    expect(byEmail.map((s) => s.deal.id)).toContain(target!.deal.id);

    // Match by Owner Chain ownerName
    const withOwner = summaries.find((s) => s.deal.ownerChain.length > 0);
    expect(withOwner).toBeDefined();
    const owner = withOwner!.deal.ownerChain[0];

    const byOwnerName = filterInStockSummaries(
      summaries,
      owner.ownerName.slice(0, 5).toUpperCase(),
      "all"
    );
    expect(byOwnerName.map((s) => s.deal.id)).toContain(withOwner!.deal.id);

    // Match by Owner Chain fbProfileUrl
    const byFbUrl = filterInStockSummaries(
      summaries,
      owner.fbProfileUrl.replace("https://", "").toUpperCase(),
      "all"
    );
    expect(byFbUrl.map((s) => s.deal.id)).toContain(withOwner!.deal.id);
  });

  it("matches History deals by boundEmail, ownerName, and fbProfileUrl case-insensitively", () => {
    const deals: ClosedDeal[] = [
      makeClosedDeal({
        id: "h-1",
        dealCode: "FV-201",
        boundEmail: "holding.kuro@mail.ph",
        ownerChain: [
          {
            id: "o-1",
            position: 1,
            ownerName: "Paolo Santos",
            fbProfileUrl: "https://fb.com/paolo.santos.99",
          },
          {
            id: "o-2",
            position: 2,
            ownerName: "Bea Lim",
            fbProfileUrl: "https://fb.com/bea.lim.trade",
          },
        ],
      }),
      makeClosedDeal({
        id: "h-2",
        dealCode: "FV-202",
        boundEmail: "other.vault@mail.ph",
        ownerChain: [],
      }),
    ];

    expect(
      filterClosedDeals(deals, "HOLDING.KURO@MAIL.PH", "all").map((d) => d.id)
    ).toEqual(["h-1"]);

    expect(
      filterClosedDeals(deals, "bea lim", "all").map((d) => d.id)
    ).toEqual(["h-1"]);

    expect(
      filterClosedDeals(deals, "paolo.santos.99", "all").map((d) => d.id)
    ).toEqual(["h-1"]);
  });
});

describe("History PHT period filtering", () => {
  // 2026-12-10 08:00:00 PHT === 2026-12-10T00:00:00.000Z
  const now = new Date("2026-12-10T00:00:00.000Z");

  // 2026-11-30T16:30:00.000Z === 2026-12-01 00:30:00 PHT (Dec 2026 in PHT!)
  const decStartPht = makeClosedDeal({
    id: "dec-pht-edge",
    dealCode: "FV-301",
    closedAt: "2026-11-30T16:30:00.000Z",
  });

  // 2026-11-30T15:30:00.000Z === 2026-11-30 23:30:00 PHT (Nov 2026 in PHT, within last 30d)
  const novEndPht = makeClosedDeal({
    id: "nov-pht-edge",
    dealCode: "FV-302",
    closedAt: "2026-11-30T15:30:00.000Z",
  });

  // 2026-10-15T12:00:00.000Z (Oct 2026, older than 30d)
  const octDeal = makeClosedDeal({
    id: "oct-deal",
    dealCode: "FV-303",
    closedAt: "2026-10-15T12:00:00.000Z",
  });

  const allDeals = [decStartPht, novEndPht, octDeal];

  it("computes PHT YYYY-MM keys and readable labels", () => {
    expect(toPhtMonthKey("2026-11-30T16:30:00.000Z")).toBe("2026-12");
    expect(toPhtMonthKey("2026-11-30T15:30:00.000Z")).toBe("2026-11");
    expect(formatPhtMonthLabel("2026-12")).toBe("Dec 2026");
    expect(formatPhtMonthLabel("2026-01")).toBe("Jan 2026");
  });

  it("filters by all, this_month (PHT), last_30d, and specific YYYY-MM month", () => {
    expect(
      filterClosedDeals(allDeals, "", "all", "all", now).map((d) => d.id)
    ).toEqual(["dec-pht-edge", "nov-pht-edge", "oct-deal"]);

    expect(
      filterClosedDeals(allDeals, "", "all", "this_month", now).map((d) => d.id)
    ).toEqual(["dec-pht-edge"]);

    expect(
      filterClosedDeals(allDeals, "", "all", "last_30d", now).map((d) => d.id)
    ).toEqual(["dec-pht-edge", "nov-pht-edge"]);

    expect(
      filterClosedDeals(allDeals, "", "all", "2026-11", now).map((d) => d.id)
    ).toEqual(["nov-pht-edge"]);

    expect(
      filterClosedDeals(allDeals, "", "all", "2026-10", now).map((d) => d.id)
    ).toEqual(["oct-deal"]);
  });
});

describe("History P&L rollup calculation", () => {
  it("computes exact integer PHP totals across sold, traded-surplus, and refunded deals", () => {
    // Sold: actual 2700 - (2000 + 50 + 15) - (50 + 15) = +570
    const sold = makeClosedDeal({
      id: "r-sold",
      status: "sold",
      buyPrice: 2000,
      mmFeeBuy: 50,
      transferFeeOut: 15,
      otherFees: 0,
      actualSellPrice: 2700,
      mmFeeSell: 50,
      transferFeeIn: 15,
    });

    // Traded with surplus: +250
    const tradedSurplus = makeClosedDeal({
      id: "r-traded",
      status: "traded",
      realizedTradeSurplus: 250,
    });

    // Refunded: priorStatus in_stock, cost 2000, recovered 1900, transferFee 15 => -115
    const refunded = makeClosedDeal({
      id: "r-refunded",
      status: "refunded",
      priorStatus: "in_stock",
      buyPrice: 2000,
      mmFeeBuy: 0,
      transferFeeOut: 0,
      otherFees: 0,
      refundPaidBack: 0,
      refundRecovered: 1900,
      refundTransferFee: 15,
    });

    const rollup = calculateHistoryRollup([sold, tradedSurplus, refunded]);
    // Fees: sold (50+15+0+50+15 = 130) + traded (50+15+0 = 65) + refunded (0+0+0+15 = 15) = 210
    expect(rollup).toEqual({
      count: 3,
      totalRealizedProfit: 570 + 250 - 115,
      soldCount: 1,
      tradedCount: 1,
      refundedCount: 1,
      totalRefundImpact: -115,
      totalFees: 210,
    });
  });

  it("returns zeroed rollup for an empty list", () => {
    expect(calculateHistoryRollup([])).toEqual({
      count: 0,
      totalRealizedProfit: 0,
      soldCount: 0,
      tradedCount: 0,
      refundedCount: 0,
      totalRefundImpact: 0,
      totalFees: 0,
    });
  });
});
