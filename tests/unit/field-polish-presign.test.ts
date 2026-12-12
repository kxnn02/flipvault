import { describe, expect, it } from "vitest";
import type { FlipVaultDb } from "@/lib/db";
import {
  deals,
  ownerChainEntries,
  proofFiles,
  shareLinks,
  tradeLegs,
  trades,
  workspaceSettings,
} from "@/lib/db/schema";
import { loadNeonSnapshot } from "@/lib/repository/neon-repository";
import {
  PRESIGN_REFRESH_MS,
  resolveProofPreviewMap,
} from "@/lib/repository/workspace-adapter";
import { createInMemoryStorageProvider } from "@/lib/storage/storage-provider";

const NOW = new Date("2026-04-10T12:00:00.000Z");

function createFakeSnapshotDb(): FlipVaultDb {
  const settingsRow = {
    id: "ws-1",
    ownerEmail: "owner@flipvault.app",
    budgetCap: 15000,
    defaultMmFeeBuy: 30,
    defaultTransferFeeOut: 20,
    defaultTransferFeeIn: 20,
    agingWarnDays: 3,
    agingUrgentDays: 5,
    nextDealSeq: 4,
    stockViewMode: "cards",
    currentOwnerFbUrl: "",
    savedMiddlemen: [],
    updatedAt: NOW,
  };

  const dealRows = [
    {
      id: "deal-1",
      dealCode: "FV-001",
      loginUsername: "alpha_01",
      boundEmail: "a@example.com",
      currentRank: "Ascendant 1",
      peakRank: "Immortal 1",
      highlightNote: "Kuronami",
      bannerVariant: "skin-1",
      status: "in_stock",
      priorStatus: null,
      buyPrice: 1500,
      targetSellPrice: 2100,
      actualSellPrice: null,
      mmFeeBuy: 30,
      mmFeeSell: 0,
      transferFeeOut: 20,
      transferFeeIn: 0,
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
      hasWtr: true,
      hasReceipts: true,
      cleanPremier: true,
      acquiredAt: NOW,
      capitalOriginAt: NOW,
      closedAt: null,
    },
    {
      id: "deal-2",
      dealCode: "FV-002",
      loginUsername: "bravo_02",
      boundEmail: "b@example.com",
      currentRank: "Diamond 2",
      peakRank: "Ascendant 1",
      highlightNote: "Prelude",
      bannerVariant: "skin-2",
      status: "in_stock",
      priorStatus: null,
      buyPrice: 1200,
      targetSellPrice: 1700,
      actualSellPrice: null,
      mmFeeBuy: 30,
      mmFeeSell: 0,
      transferFeeOut: 20,
      transferFeeIn: 0,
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
      hasWtr: false,
      hasReceipts: true,
      cleanPremier: true,
      acquiredAt: NOW,
      capitalOriginAt: NOW,
      closedAt: null,
    },
    {
      id: "deal-3",
      dealCode: "FV-003",
      loginUsername: "charlie_03",
      boundEmail: "c@example.com",
      currentRank: "Gold 3",
      peakRank: "Platinum 2",
      highlightNote: "Reaver",
      bannerVariant: "skin-3",
      status: "sold",
      priorStatus: null,
      buyPrice: 900,
      targetSellPrice: 1300,
      actualSellPrice: 1300,
      mmFeeBuy: 30,
      mmFeeSell: 30,
      transferFeeOut: 20,
      transferFeeIn: 20,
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
      hasWtr: true,
      hasReceipts: true,
      cleanPremier: true,
      acquiredAt: NOW,
      capitalOriginAt: NOW,
      closedAt: NOW,
    },
  ];

  const proofRows = [
    {
      id: "pf-1",
      dealId: "deal-1",
      category: "skin_image",
      displayName: "skin-1.png",
      mimeType: "image/png",
      fileSizeBytes: 120_000,
      storageKey: "proofs/deal-1/skin.png",
      createdAt: NOW,
    },
    {
      id: "pf-2",
      dealId: "deal-1",
      category: "wtr_email",
      displayName: "wtr.png",
      mimeType: "image/png",
      fileSizeBytes: 80_000,
      storageKey: "proofs/deal-1/wtr.png",
      createdAt: NOW,
    },
    {
      id: "pf-3",
      dealId: "deal-2",
      category: "skin_image",
      displayName: "skin-2.png",
      mimeType: "image/png",
      fileSizeBytes: 140_000,
      storageKey: "proofs/deal-2/skin.png",
      createdAt: NOW,
    },
    {
      id: "pf-4",
      dealId: "deal-3",
      category: "skin_image",
      displayName: "skin-3.png",
      mimeType: "image/png",
      fileSizeBytes: 110_000,
      storageKey: "proofs/deal-3/skin.png",
      createdAt: NOW,
    },
  ];

  const rowsByTable = new Map<unknown, unknown[]>([
    [deals, dealRows],
    [ownerChainEntries, []],
    [proofFiles, proofRows],
    [trades, []],
    [tradeLegs, []],
    [shareLinks, []],
  ]);

  return {
    select() {
      return {
        from(table: unknown) {
          if (table === workspaceSettings) {
            return {
              where() {
                return {
                  limit: () => Promise.resolve([settingsRow]),
                };
              },
            };
          }
          return {
            orderBy() {
              return Promise.resolve(rowsByTable.get(table) ?? []);
            },
            then(
              resolve: (rows: unknown[]) => unknown,
              reject?: (err: unknown) => unknown
            ) {
              return Promise.resolve(rowsByTable.get(table) ?? []).then(
                resolve,
                reject
              );
            },
          };
        },
      };
    },
  } as unknown as FlipVaultDb;
}

describe("Ticket 01 — Server batch presigning", () => {
  it("presigns only active in_stock skin_image proofs in parallel inside loadNeonSnapshot", async () => {
    const fakeStorage = createInMemoryStorageProvider();
    const snapshot = await loadNeonSnapshot(
      "owner@flipvault.app",
      createFakeSnapshotDb(),
      fakeStorage
    );

    expect(fakeStorage.getCalls).toEqual([
      "proofs/deal-1/skin.png",
      "proofs/deal-2/skin.png",
    ]);

    const deal1 = snapshot.deals.find((d) => d.id === "deal-1");
    const deal2 = snapshot.deals.find((d) => d.id === "deal-2");
    const deal3 = snapshot.deals.find((d) => d.id === "deal-3");

    expect(deal1?.proofFiles.find((p) => p.id === "pf-1")?.previewUrl).toBe(
      "https://fake-s3.local/get/proofs%2Fdeal-1%2Fskin.png"
    );
    expect(
      deal1?.proofFiles.find((p) => p.id === "pf-2")?.previewUrl
    ).toBeUndefined();
    expect(deal2?.proofFiles.find((p) => p.id === "pf-3")?.previewUrl).toBe(
      "https://fake-s3.local/get/proofs%2Fdeal-2%2Fskin.png"
    );
    expect(
      deal3?.proofFiles.find((p) => p.id === "pf-4")?.previewUrl
    ).toBeUndefined();
  });

  it("handles null storageProvider and individual presign errors without failing snapshot load", async () => {
    const noStorageSnapshot = await loadNeonSnapshot(
      "owner@flipvault.app",
      createFakeSnapshotDb(),
      null
    );
    expect(
      noStorageSnapshot.deals[0].proofFiles[0].previewUrl
    ).toBeUndefined();

    const baseStorage = createInMemoryStorageProvider();
    const flakyStorage = {
      ...baseStorage,
      async createPresignedGetUrl(storageKey: string) {
        if (storageKey.includes("deal-1")) {
          throw new Error("Transient S3 sign failure");
        }
        return baseStorage.createPresignedGetUrl(storageKey);
      },
    };

    const flakySnapshot = await loadNeonSnapshot(
      "owner@flipvault.app",
      createFakeSnapshotDb(),
      flakyStorage
    );
    const deal1 = flakySnapshot.deals.find((d) => d.id === "deal-1");
    const deal2 = flakySnapshot.deals.find((d) => d.id === "deal-2");
    expect(
      deal1?.proofFiles.find((p) => p.id === "pf-1")?.previewUrl
    ).toBeUndefined();
    expect(deal2?.proofFiles.find((p) => p.id === "pf-3")?.previewUrl).toBe(
      "https://fake-s3.local/get/proofs%2Fdeal-2%2Fskin.png"
    );
  });
});

describe("Ticket 01 — Parallel proof preview resolution & stale refresh", () => {
  it("skips preloaded previewUrl/dataUrl, resolves remaining storageKey proofs concurrently, and refreshes on forceRefresh", async () => {
    expect(PRESIGN_REFRESH_MS).toBe(12 * 60 * 1000);

    const started: string[] = [];
    let releaseBatch!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseBatch = resolve;
    });

    const getPreviewUrl = async (proof: {
      id: string;
      storageKey?: string;
    }) => {
      started.push(proof.id);
      if (proof.id === "pf-fail") {
        throw new Error("presign failed");
      }
      await gate;
      return `https://fresh.local/${proof.storageKey}`;
    };

    const entries = [
      {
        key: "pf-data",
        proof: {
          id: "pf-data",
          category: "skin_image" as const,
          displayName: "data.png",
          mimeType: "image/png",
          fileSizeBytes: 100,
          dataUrl: "data:image/png;base64,AAA",
        },
      },
      {
        key: "pf-preloaded",
        proof: {
          id: "pf-preloaded",
          category: "skin_image" as const,
          displayName: "pre.png",
          mimeType: "image/png",
          fileSizeBytes: 100,
          storageKey: "proofs/d1/pre.png",
          previewUrl: "https://preloaded.local/skin.png",
        },
      },
      {
        key: "pf-wtr",
        proof: {
          id: "pf-wtr",
          category: "wtr_email" as const,
          displayName: "wtr.png",
          mimeType: "image/png",
          fileSizeBytes: 100,
          storageKey: "proofs/d1/wtr.png",
        },
      },
      {
        key: "pf-receipt",
        proof: {
          id: "pf-receipt",
          category: "receipt" as const,
          displayName: "rec.png",
          mimeType: "image/png",
          fileSizeBytes: 100,
          storageKey: "proofs/d1/rec.png",
        },
      },
      {
        key: "pf-fail",
        proof: {
          id: "pf-fail",
          category: "other" as const,
          displayName: "fail.png",
          mimeType: "image/png",
          fileSizeBytes: 100,
          storageKey: "proofs/d1/fail.png",
        },
      },
    ];

    const pendingPromise = resolveProofPreviewMap(entries, getPreviewUrl);
    // Allow microtasks to kick off all parallel calls before releasing the gate
    await Promise.resolve();
    expect(started).toEqual(["pf-wtr", "pf-receipt", "pf-fail"]);
    releaseBatch();

    const resolved = await pendingPromise;
    expect(resolved).toEqual({
      "pf-data": "data:image/png;base64,AAA",
      "pf-preloaded": "https://preloaded.local/skin.png",
      "pf-wtr": "https://fresh.local/proofs/d1/wtr.png",
      "pf-receipt": "https://fresh.local/proofs/d1/rec.png",
    });

    // Stale refresh (>12 min idle) forces re-signing of preloaded storageKey proofs
    started.length = 0;
    const refreshed = await resolveProofPreviewMap(entries, getPreviewUrl, {
      forceRefresh: true,
    });
    expect(started).toEqual([
      "pf-preloaded",
      "pf-wtr",
      "pf-receipt",
      "pf-fail",
    ]);
    expect(refreshed["pf-preloaded"]).toBe(
      "https://fresh.local/proofs/d1/pre.png"
    );
    expect(refreshed["pf-data"]).toBe("data:image/png;base64,AAA");
  });
});
