import { describe, expect, it } from "vitest";
import {
  calculateMissingSetup,
  calculateRealizedProfit,
  calculateTotalCost,
} from "@/lib/domain/calculations";
import { formatPhp, formatSignedPhp, maskUsername } from "@/lib/domain/format";
import { createDemoWorkspaceRepository } from "@/lib/repository/demo-repository";
import { createMemoryStorage } from "@/lib/repository/storage-adapter";
import {
  DEFAULT_THEME_MODE,
  readThemePreference,
  writeThemePreference,
} from "@/lib/theme/theme-storage";

const FIXED_NOW = new Date("2026-04-10T12:00:00.000Z");

describe("FlipVault Demo Workspace Repository", () => {
  it("loads the Figma specimen active accounts with integer PHP economics, masked usernames, and dual aging", () => {
    const storage = createMemoryStorage();
    const repo = createDemoWorkspaceRepository({
      storage,
      now: () => FIXED_NOW,
    });

    const snapshot = repo.loadSnapshot();
    const inStock = repo.listInStockSummaries();

    expect(snapshot.deals).toHaveLength(13);
    expect(inStock.map((item) => item.deal.dealCode)).toEqual([
      "FV-012",
      "FV-013",
      "FV-011",
    ]);

    const fv012 = inStock[0];
    expect(fv012.maskedUsername).toBe("va••••92");
    expect(fv012.totalCost).toBe(1560);
    expect(fv012.projectedProfit).toBe(580);
    expect(fv012.aging).toEqual({
      heldDays: 2,
      cashLockedDays: 6,
      severity: "urgent",
      label: "Held 2d, locked 6d",
    });
    expect(fv012.missingSetup).toEqual([]);

    const fv013 = inStock[1];
    expect(fv013.maskedUsername).toBe("ze••••07");
    expect(fv013.totalCost).toBe(1160);
    expect(fv013.projectedProfit).toBe(480);
    expect(fv013.aging).toEqual({
      heldDays: 1,
      cashLockedDays: 1,
      severity: "fresh",
      label: "1d in stock",
    });
    expect(fv013.missingSetup).toEqual(["Bound email"]);

    const fv011 = inStock[2];
    expect(fv011.maskedUsername).toBe("fr••••19");
    expect(fv011.totalCost).toBe(810);
    expect(fv011.projectedProfit).toBe(330);
    expect(fv011.aging).toEqual({
      heldDays: 4,
      cashLockedDays: 4,
      severity: "warn",
      label: "4d in stock",
    });
    expect(fv011.missingSetup).toEqual([]);

    // Zero passwords stored invariant
    for (const deal of snapshot.deals) {
      expect("password" in deal).toBe(false);
    }
  });

  it("persists demo view preferences across reloads and restores clean seeded state on resetDemo", () => {
    const storage = createMemoryStorage();
    const firstSession = createDemoWorkspaceRepository({
      storage,
      now: () => FIXED_NOW,
    });

    expect(firstSession.loadSnapshot().preferences.stockViewMode).toBe("cards");
    firstSession.setStockViewMode("compact");

    // Simulate reload with a fresh repository bound to the same browser storage
    const reloadedSession = createDemoWorkspaceRepository({
      storage,
      now: () => FIXED_NOW,
    });
    expect(reloadedSession.loadSnapshot().preferences.stockViewMode).toBe(
      "compact"
    );

    // Simulate mutated/stale deals persisted in browser storage
    const current = reloadedSession.loadSnapshot();
    storage.setItem(
      "flipvault:demo:workspace:v1",
      JSON.stringify({
        ...current,
        deals: current.deals.slice(0, 1),
      })
    );
    expect(reloadedSession.listInStockSummaries()).toHaveLength(1);

    // 1-click Reset Demo restores all 3 active Figma specimens and default Cards view
    const resetSnapshot = reloadedSession.resetDemo();
    expect(resetSnapshot.preferences.stockViewMode).toBe("cards");
    expect(reloadedSession.listInStockSummaries().map((s) => s.deal.dealCode)).toEqual([
      "FV-012",
      "FV-013",
      "FV-011",
    ]);
  });

  it("recovers cleanly from corrupt browser storage and computes integer PHP overview metrics", () => {
    const storage = createMemoryStorage({
      "flipvault:demo:workspace:v1": "{not valid json",
    });
    const repo = createDemoWorkspaceRepository({
      storage,
      now: () => FIXED_NOW,
    });

    const metrics = repo.getOverviewMetrics();
    expect(metrics).toMatchObject({
      activeCount: 3,
      cashTiedUp: 3530,
      budgetCap: 5000,
      budgetRemaining: 1470,
      budgetUsagePercent: 71,
      attentionCount: 3,
    });
    expect(metrics.attentionItems.map((item) => item.deal.dealCode)).toEqual([
      "FV-012",
      "FV-011",
      "FV-013",
    ]);
  });

  it("maintains exact trade cost-basis carryover between seeded FV-008 and FV-012", () => {
    const storage = createMemoryStorage();
    const repo = createDemoWorkspaceRepository({
      storage,
      now: () => FIXED_NOW,
    });

    const snapshot = repo.loadSnapshot();
    const fv008 = snapshot.deals.find((deal) => deal.dealCode === "FV-008");
    const fv012 = snapshot.deals.find((deal) => deal.dealCode === "FV-012");

    expect(fv008).toBeDefined();
    expect(fv012).toBeDefined();
    if (!fv008 || !fv012) return;

    const outgoingTotalCost = calculateTotalCost(fv008);
    expect(outgoingTotalCost).toBe(1300);

    // rawTradeBasis = outgoingTotalCost (1300) + cashAdded (200) + tradeMmFee (50) + tradeTransferFee (10)
    const rawTradeBasis = outgoingTotalCost + 200 + 50 + 10;
    expect(rawTradeBasis).toBe(1560);

    expect(fv012.buyPrice).toBe(rawTradeBasis);
    expect(fv012.mmFeeBuy).toBe(0);
    expect(fv012.transferFeeOut).toBe(0);
    expect(fv012.transferFeeIn).toBe(10);
    expect(calculateTotalCost(fv012)).toBe(1560);
  });

  it("returns 0 realized profit for zero-surplus traded deals and null only for active in_stock deals", () => {
    const storage = createMemoryStorage();
    const repo = createDemoWorkspaceRepository({
      storage,
      now: () => FIXED_NOW,
    });

    const inStock = repo.listInStockSummaries();
    const closed = repo.listClosedDeals();

    expect(calculateRealizedProfit(inStock[0].deal)).toBeNull();
    expect(closed.map((deal) => deal.dealCode)).toEqual([
      "FV-010",
      "FV-008",
      "FV-004",
      "FV-009",
      "FV-007",
      "FV-006",
      "FV-005",
      "FV-003",
      "FV-002",
      "FV-001",
    ]);

    const fv010 = closed.find((deal) => deal.dealCode === "FV-010");
    const fv008 = closed.find((deal) => deal.dealCode === "FV-008");
    const fv004 = closed.find((deal) => deal.dealCode === "FV-004");

    expect(fv010 && calculateRealizedProfit(fv010)).toBe(720);
    expect(fv008 && calculateRealizedProfit(fv008)).toBe(0);
    expect(fv004 && calculateRealizedProfit(fv004)).toBe(-70);

    if (fv008) {
      expect(
        calculateRealizedProfit({ ...fv008, realizedTradeSurplus: 250 })
      ).toBe(250);
    }
  });

  it("checks only Bound email, Owner chain, and Skin image regardless of trust flags or optional Drive link", () => {
    const storage = createMemoryStorage();
    const repo = createDemoWorkspaceRepository({
      storage,
      now: () => FIXED_NOW,
    });

    const fv013 = repo
      .loadSnapshot()
      .deals.find((deal) => deal.dealCode === "FV-013");
    expect(fv013).toBeDefined();
    if (!fv013) return;

    // Seeded FV-013 has Owner chain + Skin image, and lacks only Bound email
    expect(calculateMissingSetup(fv013)).toEqual(["Bound email"]);

    // Adding Bound email makes it Proof ready even with all flags enabled,
    // no non-skin proof files, and an empty driveBackupUrl
    const readyDeal = {
      ...fv013,
      boundEmail: "ken.hold04@gmail.com",
      driveBackupUrl: "",
      flags: { wtr: true, receipts: true, cleanPremier: true },
      proofFiles: fv013.proofFiles.filter(
        (file) => file.category === "skin_image"
      ),
    };
    expect(calculateMissingSetup(readyDeal)).toEqual([]);

    // Removing each of the three required items flags only those exact labels
    expect(
      calculateMissingSetup({
        ...readyDeal,
        boundEmail: "   ",
        ownerChain: [],
        proofFiles: [],
      })
    ).toEqual(["Bound email", "Owner chain", "Skin image"]);
  });

  it("defaults theme preference to light mode and persists OLED dark mode toggle", () => {
    const storage = createMemoryStorage();
    expect(DEFAULT_THEME_MODE).toBe("light");
    expect(readThemePreference(storage)).toBe("light");

    writeThemePreference("dark", storage);
    expect(readThemePreference(storage)).toBe("dark");

    // Corrupt value falls back safely to light mode
    storage.setItem("flipvault:theme", "sepia");
    expect(readThemePreference(storage)).toBe("light");
  });

  it("formats integer PHP values with en-PH currency and masks short and long Riot usernames", () => {
    expect(formatPhp(3530)).toBe("₱3,530");
    expect(formatSignedPhp(580)).toBe("+₱580");
    expect(formatSignedPhp(-70)).toBe("-₱70");
    expect(formatSignedPhp(0)).toBe("₱0");

    expect(maskUsername("val_kuro92")).toBe("va••••92");
    expect(maskUsername("ab12")).toBe("••••");
    expect(maskUsername("  zenith_op07  ")).toBe("ze••••07");
  });
});
