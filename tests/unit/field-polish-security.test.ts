import { getTableConfig } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";
import { isValidAuthProxyPath } from "@/lib/auth/owner-guard";
import {
  ownerChainEntries,
  proofFiles,
  shareLinks,
  tradeLegs,
} from "@/lib/db/schema";
import { assertHttpsUrl } from "@/lib/domain/format";
import { createDemoSeedSnapshot } from "@/lib/domain/seed";
import {
  assertValidProofStorageKey,
  isValidProofStorageKey,
} from "@/lib/domain/storage-validation";
import { buildWorkspaceCsv, escapeCsvCell } from "@/lib/domain/templates";
import { createDemoWorkspaceRepository } from "@/lib/repository/demo-repository";
import {
  addNeonProofFile,
  quickAddNeonDeal,
  recordNeonTrade,
  updateNeonOwnerChain,
} from "@/lib/repository/neon-repository";
import type { FlipVaultDb } from "@/lib/db";

describe("Field Polish #04: Security boundaries & hygiene", () => {
  it("restricts auth proxy paths to FlipVault's exact Better Auth allowlist", () => {
    expect(isValidAuthProxyPath(["get-session"])).toBe(true);
    expect(isValidAuthProxyPath(["sign-in", "social"])).toBe(true);
    expect(isValidAuthProxyPath(["sign-out"])).toBe(true);
    expect(isValidAuthProxyPath(["callback", "google"])).toBe(true);

    // Unused Better Auth endpoints must be rejected
    expect(isValidAuthProxyPath(["sign-up", "email"])).toBe(false);
    expect(isValidAuthProxyPath(["organization", "create"])).toBe(false);
    expect(isValidAuthProxyPath(["forget-password"])).toBe(false);
    expect(isValidAuthProxyPath(["sign-in", "email"])).toBe(false);
    expect(isValidAuthProxyPath(["callback"])).toBe(false);
    expect(isValidAuthProxyPath(["callback", "google", "extra"])).toBe(false);
    expect(isValidAuthProxyPath(["callback", ".."])).toBe(false);
    expect(isValidAuthProxyPath(["callback", "bad.provider"])).toBe(false);
    expect(isValidAuthProxyPath([])).toBe(false);
  });

  it("neutralizes spreadsheet formula prefixes in CSV string cells while preserving negative numbers", () => {
    expect(escapeCsvCell("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(escapeCsvCell("+1+1")).toBe("'+1+1");
    expect(escapeCsvCell("-1+1")).toBe("'-1+1");
    expect(escapeCsvCell("@SUM(1+1)")).toBe("'@SUM(1+1)");
    expect(escapeCsvCell('=HYPERLINK("https://evil.test","x")')).toBe(
      `"'=HYPERLINK(""https://evil.test"",""x"")"`
    );
    expect(escapeCsvCell(-250)).toBe("-250");
    expect(escapeCsvCell("Kuronami Bundle")).toBe("Kuronami Bundle");

    const seed = createDemoSeedSnapshot(new Date("2026-04-10T12:00:00.000Z"));
    const injectedDeal = {
      ...seed.deals[0],
      highlightNote: "=SUM(A1:A2)",
      tradeNote: "@IMPORTXML()",
    };
    const csv = buildWorkspaceCsv([injectedDeal]);
    expect(csv).toContain("'=SUM(A1:A2)");
    expect(csv).toContain("'@IMPORTXML()");
  });

  it("enforces https:// URLs on driveBackupUrl and fbProfileUrl writes", async () => {
    expect(assertHttpsUrl("https://fb.com/seller.one", "FB profile URL")).toBe(
      "https://fb.com/seller.one"
    );
    expect(assertHttpsUrl("  ", "Drive backup URL", { allowEmpty: true })).toBe(
      ""
    );
    expect(() =>
      assertHttpsUrl("javascript:alert(1)", "FB profile URL")
    ).toThrow(/https:\/\//i);
    expect(() =>
      assertHttpsUrl("http://fb.com/insecure", "FB profile URL")
    ).toThrow(/https:\/\//i);
    expect(() =>
      assertHttpsUrl("not-a-url", "Drive backup URL", { allowEmpty: true })
    ).toThrow(/https:\/\//i);

    const repo = createDemoWorkspaceRepository();
    const snapshot = repo.loadSnapshot();
    const targetDealId = snapshot.deals[0].id;

    expect(() =>
      repo.updateDeal(targetDealId, { driveBackupUrl: "javascript:void(0)" })
    ).toThrow(/https:\/\//i);
    expect(() =>
      repo.updateOwnerChain(targetDealId, [
        {
          id: "own-bad",
          position: 1,
          ownerName: "Bad",
          fbProfileUrl: "javascript:alert(1)",
        },
      ])
    ).toThrow(/https:\/\//i);

    const unusedDb = {} as FlipVaultDb;
    await expect(
      updateNeonOwnerChain(
        targetDealId,
        [
          {
            id: "own-bad",
            position: 1,
            ownerName: "Bad",
            fbProfileUrl: "http://fb.com/plain-http",
          },
        ],
        unusedDb
      )
    ).rejects.toThrow(/https:\/\//i);
  });

  it("enforces proofs/ storage-key prefix and rejects path traversal on upload confirmation paths", async () => {
    expect(isValidProofStorageKey("proofs/fv-001/abc-skin.png")).toBe(true);
    expect(isValidProofStorageKey("other/fv-001/skin.png")).toBe(false);
    expect(isValidProofStorageKey("proofs/")).toBe(false);
    expect(isValidProofStorageKey("proofs/../secrets.txt")).toBe(false);
    expect(isValidProofStorageKey("proofs/fv-001\\skin.png")).toBe(false);
    expect(() => assertValidProofStorageKey("uploads/evil.png")).toThrow(
      /invalid proof storage key/i
    );

    const unusedDb = {} as FlipVaultDb;
    const badProof = {
      category: "skin_image" as const,
      displayName: "skin.png",
      mimeType: "image/png",
      fileSizeBytes: 1024,
      storageKey: "other/evil.png",
    };

    await expect(
      addNeonProofFile("deal-1", badProof, unusedDb)
    ).rejects.toThrow(/invalid proof storage key/i);

    await expect(
      quickAddNeonDeal(
        "owner@flipvault.app",
        {
          loginUsername: "val_test99",
          currentRank: "Gold 1",
          peakRank: "Gold 2",
          highlightNote: "Test",
          buyPrice: 1000,
          targetSellPrice: 1500,
          mmFeeBuy: 50,
          transferFeeOut: 10,
          transferFeeIn: 10,
          flags: { wtr: false, receipts: false, cleanPremier: false },
          initialSkinProof: badProof,
        },
        unusedDb
      )
    ).rejects.toThrow(/invalid proof storage key/i);

    await expect(
      recordNeonTrade(
        "owner@flipvault.app",
        "deal-1",
        {
          incomingUsername: "val_trade99",
          incomingCurrentRank: "Gold 1",
          incomingPeakRank: "Gold 2",
          incomingHighlightNote: "Trade",
          incomingTargetSellPrice: 1600,
          incomingFlags: { wtr: false, receipts: false, cleanPremier: false },
          cashDirection: "straight",
          cashAmount: 0,
          tradeMmFee: 50,
          tradeTransferFee: 10,
          incomingSkinProof: badProof,
        },
        unusedDb
      )
    ).rejects.toThrow(/invalid proof storage key/i);
  });

  it("declares B-tree indexes on all foreign-key columns in Drizzle schema", () => {
    const indexNames = (table: Parameters<typeof getTableConfig>[0]) =>
      getTableConfig(table).indexes.map((idx) => idx.config.name);

    expect(indexNames(proofFiles)).toContain("proof_files_deal_id_idx");
    expect(indexNames(ownerChainEntries)).toContain(
      "owner_chain_entries_deal_id_idx"
    );
    expect(indexNames(tradeLegs)).toContain("trade_legs_trade_id_idx");
    expect(indexNames(tradeLegs)).toContain("trade_legs_deal_id_idx");
    expect(indexNames(shareLinks)).toContain("share_links_deal_id_idx");
  });

  it("configures defense-in-depth HTTP security headers in next.config.ts", async () => {
    expect(typeof nextConfig.headers).toBe("function");
    const rules = await nextConfig.headers!();
    const globalRule = rules.find((rule) => rule.source === "/(.*)");
    expect(globalRule).toBeDefined();
    const byKey = new Map(
      (globalRule?.headers ?? []).map((h) => [h.key.toLowerCase(), h.value])
    );

    expect(byKey.get("referrer-policy")).toBe("no-referrer");
    expect(byKey.get("x-frame-options")).toBe("DENY");
    expect(byKey.get("x-content-type-options")).toBe("nosniff");
    expect(byKey.get("permissions-policy")).toContain("camera=()");
    const csp = byKey.get("content-security-policy") ?? "";
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("img-src 'self' data: blob: https:");
    expect(csp).toContain("connect-src 'self' https:");
  });
});
