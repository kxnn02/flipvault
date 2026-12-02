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
import { createDemoSeedSnapshot } from "@/lib/domain/seed";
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
import { createStoreZip } from "@/lib/domain/zip";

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

    // FV-010 (+720) + FV-008 (0) + FV-004 (-70) = 650, all closed in April 2026
    expect(metrics.thisMonthNetProfit).toBe(650);
    expect(metrics.allTimeNetProfit).toBe(650);
    // FV-010 acquired 5d ago, closed 3d ago -> 2 turn days
    expect(metrics.avgTurnDays).toBe(2);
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
    expect(fbCaption).toContain("Ascendant 1");
    expect(fbCaption).toContain("Immortal 1");
    expect(fbCaption).toContain("Kuronami Bundle, Reaver Vandal, 4 knives");
    expect(fbCaption).toContain("₱2,150");
    expect(fbCaption).toContain("Via Admin MM");
    expect(fbCaption).not.toContain("val_kuro92");
    expect(fbCaption).not.toContain("ken.hold03@gmail.com");
    expect(fbCaption).not.toContain("1,560");
    expect(fbCaption).not.toContain("580");
    expect(fbCaption).not.toContain("drive.google.com");

    const mmHandover = buildMmHandover(dealWithDriveAndNotes);
    expect(mmHandover).toContain("FV-012");
    expect(mmHandover).toContain("val_kuro92");
    expect(mmHandover).toContain("ken.hold03@gmail.com");
    expect(mmHandover).toContain("1. First Owner (Demo) — https://fb.com/owner.first.demo");
    expect(mmHandover).toContain("2. Second Seller (Demo) — https://fb.com/seller.second.demo");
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
    expect(parsed.deals).toHaveLength(6);
  });
});
