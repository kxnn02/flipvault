import { describe, expect, it } from "vitest";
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

    expect(snapshot.deals).toHaveLength(6);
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
    expect(fv013.missingSetup).toEqual(["Bound email", "MM GC proof"]);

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
    expect(metrics).toEqual({
      activeCount: 3,
      cashTiedUp: 3530,
      budgetCap: 5000,
      budgetRemaining: 1470,
      budgetUsagePercent: 71,
      attentionCount: 3,
    });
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
