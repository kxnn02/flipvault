import { describe, expect, it } from "vitest";
import {
  calculateDealTurnDays,
  calculateOverviewMetrics,
  calculateTradeCarryover,
  checkUsernameHistory,
  collectBoundEmailSuggestions,
  filterInStockSummaries,
  summarizeDeal,
} from "@/lib/domain/calculations";
import { assertHttpsUrl } from "@/lib/domain/format";
import {
  createDemoSeedSnapshot,
  DEMO_DEFAULT_CURRENT_OWNER_FB_URL,
} from "@/lib/domain/seed";
import {
  ALLOWED_PROOF_MIME_TYPES,
  formatBytes,
  MAX_PROOF_FILE_BYTES,
  validateProofUpload,
} from "@/lib/domain/storage-validation";
import {
  buildFbCaption,
  buildMmHandover,
  buildProofSummaryTxt,
  buildWorkspaceCsv,
  buildWorkspaceJson,
} from "@/lib/domain/templates";
import { VALORANT_RANKS } from "@/lib/domain/types";
import { createStoreZip } from "@/lib/domain/zip";
import {
  createDemoWorkspaceRepository,
  DEMO_WORKSPACE_STORAGE_KEY,
} from "@/lib/repository/demo-repository";

function readStoreZipEntries(
  zipBytes: Uint8Array
): Array<{ name: string; data: Uint8Array }> {
  const decoder = new TextDecoder();
  const view = new DataView(
    zipBytes.buffer,
    zipBytes.byteOffset,
    zipBytes.byteLength
  );
  const results: Array<{ name: string; data: Uint8Array }> = [];
  let offset = 0;
  while (offset + 4 <= zipBytes.length) {
    const sig = view.getUint32(offset, true);
    if (sig !== 0x04034b50) break;
    const compressedSize = view.getUint32(offset + 18, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const nameStart = offset + 30;
    const dataStart = nameStart + nameLen + extraLen;
    results.push({
      name: decoder.decode(zipBytes.subarray(nameStart, nameStart + nameLen)),
      data: zipBytes.slice(dataStart, dataStart + compressedSize),
    });
    offset = dataStart + compressedSize;
  }
  return results;
}

const FIXED_NOW = new Date("2026-04-10T12:00:00.000Z");

describe("FlipVault Domain Extensions (Tickets 02-08, 10)", () => {
  it("computes integer PHP trade carryover and clamps negative basis into realized surplus", () => {
    expect(
      calculateTradeCarryover(1300, "you_added", 200, 50, 10)
    ).toEqual({
      rawBasis: 1560,
      incomingBuyPrice: 1560,
      realizedTradeSurplus: 0,
    });

    expect(
      calculateTradeCarryover(1300, "straight", 0, 50, 0)
    ).toEqual({
      rawBasis: 1350,
      incomingBuyPrice: 1350,
      realizedTradeSurplus: 0,
    });

    expect(
      calculateTradeCarryover(1000, "they_added", 1350, 50, 10)
    ).toEqual({
      rawBasis: -290,
      incomingBuyPrice: 0,
      realizedTradeSurplus: 290,
    });
  });

  it("checks username history case-insensitively across active, refunded, and closed deals", () => {
    const snapshot = createDemoSeedSnapshot(FIXED_NOW);

    expect(checkUsernameHistory(snapshot.deals, "  VAL_KURO92 ")).toMatchObject({
      status: "duplicate_active",
      dealCode: "FV-012",
    });

    // Exclude current deal when editing inline
    expect(checkUsernameHistory(snapshot.deals, "val_kuro92", "fv-012")).toEqual({
      status: "clear",
    });

    expect(checkUsernameHistory(snapshot.deals, "FV004_OLD")).toMatchObject({
      status: "prior_refunded",
      dealCode: "FV-004",
      refundNote: "Domino refund settled (-₱70 fees)",
    });

    expect(checkUsernameHistory(snapshot.deals, "immo_vibe10")).toMatchObject({
      status: "prior_closed",
      dealCode: "FV-010",
      priorStatus: "sold",
    });

    expect(checkUsernameHistory(snapshot.deals, "brand_new_99")).toEqual({
      status: "clear",
    });
  });

  it("computes overview monthly, all-time profit, turn days, search filters, and bound email suggestions", () => {
    const snapshot = createDemoSeedSnapshot(FIXED_NOW);
    const inStock = snapshot.deals
      .filter((d) => d.status === "in_stock")
      .map((d) => summarizeDeal(d, FIXED_NOW, snapshot.settings));

    const metrics = calculateOverviewMetrics(
      inStock,
      snapshot.settings,
      snapshot.deals,
      FIXED_NOW
    );

    // This month: FV-010 (+720) + FV-008 (0) + FV-004 (-70) = 650
    // All-time adds FV-009 (+530), FV-007 (+450), FV-006 (-410), FV-005 (+250), FV-003 (+550), FV-002 (+130), FV-001 (+520) = 2670
    expect(metrics.thisMonthNetProfit).toBe(650);
    expect(metrics.allTimeNetProfit).toBe(2670);
    expect(metrics.completedCycleCount).toBe(8);
    expect(metrics.avgNetPerCycle).toBe(334);
    expect(metrics.activePipelineProfit).toBe(1390);
    // Sold deals turn days: FV-010 (2d), FV-009 (3d), FV-007 (4d), FV-005 (4d), FV-003 (8d), FV-001 (4d) -> avg 25/6 = 4d
    expect(metrics.avgTurnDays).toBe(4);
    expect(calculateDealTurnDays(snapshot.deals[3])).toBe(2);

    expect(filterInStockSummaries(inStock, "kuronami", "all").map((s) => s.deal.dealCode)).toEqual([
      "FV-012",
    ]);
    expect(filterInStockSummaries(inStock, "", "aging_3d").map((s) => s.deal.dealCode)).toEqual([
      "FV-012",
      "FV-011",
    ]);
    expect(filterInStockSummaries(inStock, "", "missing_proof").map((s) => s.deal.dealCode)).toEqual([
      "FV-013",
    ]);
    expect(collectBoundEmailSuggestions(snapshot.deals)).toEqual([
      "ken.hold03@gmail.com",
      "ken.hold01@gmail.com",
      "ken.hold02@gmail.com",
    ]);
  });

  it("enforces field-visibility privacy matrix across FB Caption, MM Handover, and ZIP summary.txt", () => {
    const snapshot = createDemoSeedSnapshot(FIXED_NOW);
    const fv012 = snapshot.deals.find((d) => d.dealCode === "FV-012")!;
    const dealWithDriveAndNotes = {
      ...fv012,
      driveBackupUrl: "https://drive.google.com/drive/folders/secret-folder",
      refundNote: "Internal note secret",
    };

    const fbCaption = buildFbCaption(dealWithDriveAndNotes);
    expect(fbCaption).toBe(
      [
        "FS ₱2,150 / FT",
        "",
        "WTR: ✅ | RECEIPTS: ✅ | CLEAN PREMIER: ✅",
        "",
        "Via Group Admin MIDMAN Only",
      ].join("\n")
    );
    expect(fbCaption).not.toContain("val_kuro92");
    expect(fbCaption).not.toContain("ken.hold03@gmail.com");
    expect(fbCaption).not.toContain("1,560");
    expect(fbCaption).not.toContain("580");
    expect(fbCaption).not.toContain("drive.google.com");
    expect(fbCaption).not.toContain("Ascendant 1");
    expect(fbCaption).not.toContain("Immortal 1");
    expect(fbCaption).not.toContain("Kuronami Bundle");
    expect(fbCaption).not.toContain("Internal note secret");
    expect(fbCaption).not.toContain("owner.first.demo");
    expect(fbCaption).not.toContain("seller.demo");

    const dealWithOwnerNotes = {
      ...dealWithDriveAndNotes,
      loginUsername: "  val_kuro92  ",
      ownerChain: dealWithDriveAndNotes.ownerChain.map((entry, idx) => ({
        ...entry,
        note: `Secret owner note ${idx + 1}`,
      })),
    };
    const mmHandover = buildMmHandover(
      dealWithOwnerNotes,
      DEMO_DEFAULT_CURRENT_OWNER_FB_URL
    );
    expect(mmHandover).toBe(
      [
        "username: val_kuro92",
        "",
        "WTR: ✅ | RECEIPTS: ✅ | CLEAN PREMIER: ✅",
        "",
        "List of owners",
        "1st owner: https://fb.com/owner.first.demo",
        "2nd owner: https://fb.com/seller.second.demo",
        `3rd owner (current): ${DEMO_DEFAULT_CURRENT_OWNER_FB_URL}`,
      ].join("\n")
    );
    expect(mmHandover).not.toContain("FV-012");
    expect(mmHandover).not.toContain("ken.hold03@gmail.com");
    expect(mmHandover).not.toContain("Ascendant 1");
    expect(mmHandover).not.toContain("Immortal 1");
    expect(mmHandover).not.toContain("First Owner (Demo)");
    expect(mmHandover).not.toContain("Second Seller (Demo)");
    expect(mmHandover).not.toContain("Secret owner note");
    expect(mmHandover).not.toContain("Internal note secret");
    expect(mmHandover).not.toContain("drive.google.com");
    expect(mmHandover).not.toContain("1,560");
    expect(mmHandover).not.toContain("2,150");
    expect(mmHandover).not.toContain("580");

    const summaryTxt = buildProofSummaryTxt(dealWithDriveAndNotes);
    expect(summaryTxt).toContain("FV-012");
    expect(summaryTxt).toContain("1. First Owner (Demo) — https://fb.com/owner.first.demo");
    expect(summaryTxt).toContain("Skin Showcase.png");
    expect(summaryTxt).not.toContain("val_kuro92");
    expect(summaryTxt).not.toContain("ken.hold03@gmail.com");
    expect(summaryTxt).not.toContain("1,560");
    expect(summaryTxt).not.toContain("2,150");
    expect(summaryTxt).not.toContain("drive.google.com");
    expect(summaryTxt).not.toContain("Internal note secret");
  });

  it("validates proof uploads, formats bytes, creates valid Store-mode ZIPs, and escapes CSV/JSON exports", () => {
    expect(ALLOWED_PROOF_MIME_TYPES).toEqual([
      "image/png",
      "image/jpeg",
      "image/webp",
      "application/pdf",
    ]);
    expect(
      validateProofUpload({ mimeType: "image/png", fileSizeBytes: 1024 })
    ).toEqual({ ok: true });
    expect(
      validateProofUpload({ mimeType: "image/gif", fileSizeBytes: 1024 }).ok
    ).toBe(false);
    expect(
      validateProofUpload({
        mimeType: "image/png",
        fileSizeBytes: MAX_PROOF_FILE_BYTES + 1,
      }).ok
    ).toBe(false);
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1_572_864)).toBe("1.5 MB");

    const samplePng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const summaryBytes = new TextEncoder().encode("FV-012 summary");
    const zipBytes = createStoreZip([
      { name: "Skin Showcase.png", data: samplePng },
      { name: "summary.txt", data: summaryBytes },
    ]);
    const extracted = readStoreZipEntries(zipBytes);
    expect(extracted).toHaveLength(2);
    expect(extracted[0].name).toBe("Skin Showcase.png");
    expect(extracted[0].data).toEqual(samplePng);
    expect(new TextDecoder().decode(extracted[1].data)).toBe("FV-012 summary");

    const snapshot = createDemoSeedSnapshot(FIXED_NOW);
    const dealWithComma = {
      ...snapshot.deals[0],
      highlightNote: 'Kuronami, "Reaver" Vandal',
    };
    const csv = buildWorkspaceCsv([dealWithComma]);
    expect(csv).toContain('"Kuronami, ""Reaver"" Vandal"');

    const jsonText = buildWorkspaceJson(snapshot, FIXED_NOW);
    const parsed = JSON.parse(jsonText) as { exportedAt: string; deals: unknown[] };
    expect(parsed.exportedAt).toBe(FIXED_NOW.toISOString());
    expect(parsed.deals).toHaveLength(13);
  });

  it("formats minimal MM handover for zero owners, ordinals, flag combinations, deduplicated seller URLs, and blank owner URL", () => {
    const configuredUrl = "https://www.facebook.com/configured.seller";

    // Zero prior owners with configured current owner URL (OG seller account)
    expect(
      buildMmHandover(
        {
          loginUsername: "og_seller_main",
          flags: { wtr: false, receipts: false, cleanPremier: false },
          ownerChain: [],
        },
        configuredUrl
      )
    ).toBe(
      [
        "username: og_seller_main",
        "",
        "WTR: ❌ | RECEIPTS: ❌ | CLEAN PREMIER: ❌",
        "",
        "List of owners",
        `1st owner (current): ${configuredUrl}`,
      ].join("\n")
    );

    // Blank current owner URL omits (current) line cleanly
    expect(
      buildMmHandover(
        {
          loginUsername: "blank_owner_with_prior",
          flags: { wtr: true, receipts: false, cleanPremier: true },
          ownerChain: [
            {
              id: "o-1",
              position: 1,
              ownerName: "Prior Owner",
              fbProfileUrl: "https://fb.com/prior.owner.one",
            },
          ],
        },
        ""
      )
    ).toBe(
      [
        "username: blank_owner_with_prior",
        "",
        "WTR: ✅ | RECEIPTS: ❌ | CLEAN PREMIER: ✅",
        "",
        "List of owners",
        "1st owner: https://fb.com/prior.owner.one",
      ].join("\n")
    );

    expect(
      buildMmHandover(
        {
          loginUsername: "blank_owner_no_prior",
          flags: { wtr: false, receipts: false, cleanPremier: false },
          ownerChain: [],
        },
        "   "
      )
    ).toBe(
      [
        "username: blank_owner_no_prior",
        "",
        "WTR: ❌ | RECEIPTS: ❌ | CLEAN PREMIER: ❌",
        "",
        "List of owners",
        "(No owners recorded yet)",
      ].join("\n")
    );

    // All 8 WTR / RECEIPTS / CLEAN PREMIER flag combinations
    const flagCases: Array<[boolean, boolean, boolean, string]> = [
      [false, false, false, "WTR: ❌ | RECEIPTS: ❌ | CLEAN PREMIER: ❌"],
      [false, false, true, "WTR: ❌ | RECEIPTS: ❌ | CLEAN PREMIER: ✅"],
      [false, true, false, "WTR: ❌ | RECEIPTS: ✅ | CLEAN PREMIER: ❌"],
      [false, true, true, "WTR: ❌ | RECEIPTS: ✅ | CLEAN PREMIER: ✅"],
      [true, false, false, "WTR: ✅ | RECEIPTS: ❌ | CLEAN PREMIER: ❌"],
      [true, false, true, "WTR: ✅ | RECEIPTS: ❌ | CLEAN PREMIER: ✅"],
      [true, true, false, "WTR: ✅ | RECEIPTS: ✅ | CLEAN PREMIER: ❌"],
      [true, true, true, "WTR: ✅ | RECEIPTS: ✅ | CLEAN PREMIER: ✅"],
    ];
    for (const [wtr, receipts, cleanPremier, expectedLine] of flagCases) {
      const output = buildMmHandover(
        {
          loginUsername: "flag_tester",
          flags: { wtr, receipts, cleanPremier },
          ownerChain: [],
        },
        configuredUrl
      );
      expect(output.split("\n")[2]).toBe(expectedLine);
    }

    // Deduplicates all seller URL variants while preserving ascending position order
    const sellerVariants = [
      "https://www.facebook.com/configured.seller",
      "http://facebook.com/configured.seller/",
      "https://m.facebook.com/CONFIGURED.SELLER?mibextid=abc#section",
      "https://fb.com/configured.seller///",
      "https://www.fb.com/configured.seller?ref=share",
    ];
    for (const variant of sellerVariants) {
      const output = buildMmHandover(
        {
          loginUsername: "dedup_user",
          flags: { wtr: true, receipts: false, cleanPremier: true },
          ownerChain: [
            {
              id: "o-2",
              position: 2,
              ownerName: "Duplicate Seller",
              fbProfileUrl: variant,
            },
            {
              id: "o-1",
              position: 1,
              ownerName: "Prior Owner",
              fbProfileUrl: "https://fb.com/prior.owner.one",
            },
          ],
        },
        configuredUrl
      );
      expect(output).toBe(
        [
          "username: dedup_user",
          "",
          "WTR: ✅ | RECEIPTS: ❌ | CLEAN PREMIER: ✅",
          "",
          "List of owners",
          "1st owner: https://fb.com/prior.owner.one",
          `2nd owner (current): ${configuredUrl}`,
        ].join("\n")
      );
    }

    // English ordinal edge cases: 1st, 2nd, 3rd, 4th, 11th, 12th, 13th, 21st, 22nd, 23rd
    const twentyTwoOwners = Array.from({ length: 22 }, (_, i) => ({
      id: `ord-${i + 1}`,
      position: i + 1,
      ownerName: `Owner ${i + 1}`,
      fbProfileUrl: `https://fb.com/owner.${i + 1}`,
    }));
    const ordinalOutput = buildMmHandover(
      {
        loginUsername: "chain_22",
        flags: { wtr: true, receipts: true, cleanPremier: false },
        ownerChain: twentyTwoOwners,
      },
      configuredUrl
    );
    const ordinalLines = ordinalOutput.split("\n").slice(5);
    expect(ordinalLines[0]).toBe("1st owner: https://fb.com/owner.1");
    expect(ordinalLines[1]).toBe("2nd owner: https://fb.com/owner.2");
    expect(ordinalLines[2]).toBe("3rd owner: https://fb.com/owner.3");
    expect(ordinalLines[3]).toBe("4th owner: https://fb.com/owner.4");
    expect(ordinalLines[10]).toBe("11th owner: https://fb.com/owner.11");
    expect(ordinalLines[11]).toBe("12th owner: https://fb.com/owner.12");
    expect(ordinalLines[12]).toBe("13th owner: https://fb.com/owner.13");
    expect(ordinalLines[20]).toBe("21st owner: https://fb.com/owner.21");
    expect(ordinalLines[21]).toBe("22nd owner: https://fb.com/owner.22");
    expect(ordinalLines[22]).toBe(`23rd owner (current): ${configuredUrl}`);

    // Minimal FB caption uses emoji flags without seller URL; ZIP summary.txt stays Yes/No
    const snapshot = createDemoSeedSnapshot(FIXED_NOW);
    const fv013 = snapshot.deals.find((d) => d.dealCode === "FV-013")!;
    const fbCaption = buildFbCaption(fv013);
    expect(fbCaption).toBe(
      [
        "FS ₱1,650 / FT",
        "",
        "WTR: ✅ | RECEIPTS: ✅ | CLEAN PREMIER: ❌",
        "",
        "Via Group Admin MIDMAN Only",
      ].join("\n")
    );
    expect(fbCaption).not.toContain("seller.demo");
    expect(fbCaption).not.toContain("Diamond 2");
    expect(fbCaption).not.toContain("Champions 2023");

    for (const [wtr, receipts, cleanPremier, expectedLine] of flagCases) {
      expect(
        buildFbCaption({
          targetSellPrice: 0,
          flags: { wtr, receipts, cleanPremier },
        })
      ).toBe(
        [
          "FS ₱0 / FT",
          "",
          expectedLine,
          "",
          "Via Group Admin MIDMAN Only",
        ].join("\n")
      );
    }

    const summaryTxt = buildProofSummaryTxt(fv013);
    expect(summaryTxt).toContain("WTR: Yes | Receipts: Yes | Clean Premier: No");
    expect(summaryTxt).toContain("1. OG Owner (Demo) — https://fb.com/og.owner.demo");
    expect(summaryTxt).not.toContain("seller.demo");
    expect(summaryTxt).not.toContain("(current)");
  });

  it("validates Current Owner FB URL with https:// guard and supports backward-compatible demo snapshots", () => {
    expect(
      assertHttpsUrl("", "Current Owner FB URL", { allowEmpty: true })
    ).toBe("");
    expect(
      assertHttpsUrl("   ", "Current Owner FB URL", { allowEmpty: true })
    ).toBe("");
    expect(
      assertHttpsUrl("  https://fb.com/my.profile  ", "Current Owner FB URL", {
        allowEmpty: true,
      })
    ).toBe("https://fb.com/my.profile");

    for (const invalid of [
      "http://fb.com/my.profile",
      "javascript:alert(1)",
      "not-a-url",
    ]) {
      expect(() =>
        assertHttpsUrl(invalid, "Current Owner FB URL", { allowEmpty: true })
      ).toThrow("Current Owner FB URL must be a valid https:// URL.");
    }

    const store = new Map<string, string>();
    const memoryStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
    };

    // Simulate an older localStorage snapshot missing currentOwnerFbUrl
    const legacySnapshot = createDemoSeedSnapshot(FIXED_NOW);
    const legacySettings = { ...legacySnapshot.settings } as Record<
      string,
      unknown
    >;
    delete legacySettings.currentOwnerFbUrl;
    store.set(
      DEMO_WORKSPACE_STORAGE_KEY,
      JSON.stringify({ ...legacySnapshot, settings: legacySettings })
    );

    const repo = createDemoWorkspaceRepository({
      storage: memoryStorage,
      now: () => FIXED_NOW,
    });
    expect(repo.loadSnapshot().settings.currentOwnerFbUrl).toBe(
      DEMO_DEFAULT_CURRENT_OWNER_FB_URL
    );

    // Updating with valid HTTPS URL persists; clearing to "" persists; invalid URL throws
    repo.updateSettings({
      currentOwnerFbUrl: "  https://www.facebook.com/updated.seller  ",
    });
    expect(repo.loadSnapshot().settings.currentOwnerFbUrl).toBe(
      "https://www.facebook.com/updated.seller"
    );

    repo.updateSettings({ currentOwnerFbUrl: "" });
    expect(repo.loadSnapshot().settings.currentOwnerFbUrl).toBe("");

    expect(() =>
      repo.updateSettings({ currentOwnerFbUrl: "http://fb.com/insecure" })
    ).toThrow("Current Owner FB URL must be a valid https:// URL.");

    // Reset demo restores synthetic default
    repo.resetDemo();
    expect(repo.loadSnapshot().settings.currentOwnerFbUrl).toBe(
      DEMO_DEFAULT_CURRENT_OWNER_FB_URL
    );
  });

  it("includes Unchecked in VALORANT_RANKS while preserving Unranked and ranked tiers", () => {
    expect(VALORANT_RANKS).toContain("Unchecked");
    expect(VALORANT_RANKS).toContain("Unranked");
    expect(VALORANT_RANKS).toContain("Iron 1");
    expect(VALORANT_RANKS).toContain("Radiant");
  });
});
