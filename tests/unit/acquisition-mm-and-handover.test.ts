import { describe, expect, it } from "vitest";
import type { FlipVaultDb } from "@/lib/db";
import { deals } from "@/lib/db/schema";
import { calculateMissingSetup } from "@/lib/domain/calculations";
import { normalizeFbProfileUrl } from "@/lib/domain/format";
import {
  createDemoSeedSnapshot,
  DEMO_DEFAULT_CURRENT_OWNER_FB_URL,
  DEMO_DEFAULT_SAVED_MIDDLEMEN,
} from "@/lib/domain/seed";
import {
  buildFbCaption,
  buildMmHandover,
  buildProofSummaryTxt,
} from "@/lib/domain/templates";
import {
  loadPublicProofPack,
  type PublicProofDbRecord,
} from "@/lib/proof/public-proof";
import {
  createDemoWorkspaceRepository,
  DEMO_WORKSPACE_STORAGE_KEY,
} from "@/lib/repository/demo-repository";
import {
  loadNeonSnapshot,
  updateNeonDeal,
} from "@/lib/repository/neon-repository";
import { createMemoryStorage } from "@/lib/repository/storage-adapter";

const FIXED_NOW = new Date("2026-04-10T12:00:00.000Z");

describe("Acquisition Middleman (domain, seed, repositories, privacy)", () => {
  it("seeds synthetic acquisitionMmFbUrl on active demo deals, leaves at least one blank, and hydrates legacy snapshots as empty string", () => {
    const seed = createDemoSeedSnapshot(FIXED_NOW);
    const fv012 = seed.deals.find((d) => d.dealCode === "FV-012");
    expect(fv012?.acquisitionMmFbUrl).toBe(
      DEMO_DEFAULT_SAVED_MIDDLEMEN[0].fbProfileUrl
    );
    expect(seed.deals.some((d) => d.acquisitionMmFbUrl === "")).toBe(true);

    // Legacy localStorage snapshot without acquisitionMmFbUrl hydrates safely to ""
    const storage = createMemoryStorage();
    const legacySnapshot = {
      ...seed,
      deals: seed.deals.map((deal) => {
        const clone = { ...deal } as Record<string, unknown>;
        delete clone.acquisitionMmFbUrl;
        return clone;
      }),
    };
    storage.setItem(DEMO_WORKSPACE_STORAGE_KEY, JSON.stringify(legacySnapshot));

    const repo = createDemoWorkspaceRepository({
      storage,
      now: () => FIXED_NOW,
    });
    const hydrated = repo.loadSnapshot();
    expect(hydrated.deals.every((d) => d.acquisitionMmFbUrl === "")).toBe(true);
  });

  it("validates https:// on acquisitionMmFbUrl writes, allows clearing to empty, and persists across demo reloads", () => {
    const storage = createMemoryStorage();
    const repo = createDemoWorkspaceRepository({
      storage,
      now: () => FIXED_NOW,
    });

    const updated = repo.updateDeal("fv-012", {
      acquisitionMmFbUrl: "  https://www.facebook.com/share/1EvFQpsZbt/  ",
    });
    expect(updated.acquisitionMmFbUrl).toBe(
      "https://www.facebook.com/share/1EvFQpsZbt/"
    );

    const reloaded = createDemoWorkspaceRepository({
      storage,
      now: () => FIXED_NOW,
    });
    expect(reloaded.getDealById("fv-012")?.acquisitionMmFbUrl).toBe(
      "https://www.facebook.com/share/1EvFQpsZbt/"
    );

    expect(() =>
      reloaded.updateDeal("fv-012", {
        acquisitionMmFbUrl: "http://facebook.com/insecure.mm",
      })
    ).toThrow(/https:\/\//i);

    expect(() =>
      reloaded.updateDeal("fv-012", {
        acquisitionMmFbUrl: "javascript:alert(1)",
      })
    ).toThrow(/https:\/\//i);

    const cleared = reloaded.updateDeal("fv-012", {
      acquisitionMmFbUrl: "   ",
    });
    expect(cleared.acquisitionMmFbUrl).toBe("");
    expect(reloaded.getDealById("fv-012")?.acquisitionMmFbUrl).toBe("");
  });

  it("validates and persists acquisitionMmFbUrl in Neon repository and maps acquisition_mm_fb_url on load", async () => {
    const updatedPayloads: Array<Record<string, unknown>> = [];
    const nowDate = new Date("2026-04-10T12:00:00.000Z");

    const dealRow = {
      id: "deal-1",
      dealCode: "FV-001",
      loginUsername: "neon_user01",
      boundEmail: "hold@example.com",
      currentRank: "Diamond 1",
      peakRank: "Ascendant 1",
      highlightNote: "Kuronami",
      bannerVariant: "skin-1",
      status: "in_stock",
      priorStatus: null,
      buyPrice: 1200,
      targetSellPrice: 1800,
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
      acquisitionMmFbUrl: "https://fb.com/mm.marco.demo",
      hasWtr: true,
      hasReceipts: true,
      cleanPremier: true,
      acquiredAt: nowDate,
      capitalOriginAt: nowDate,
      closedAt: null,
    };

    const settingsRow = {
      id: "settings-1",
      ownerEmail: "owner@example.com",
      budgetCap: 5000,
      defaultMmFeeBuy: 50,
      defaultTransferFeeOut: 10,
      defaultTransferFeeIn: 10,
      agingWarnDays: 3,
      agingUrgentDays: 5,
      nextDealSeq: 2,
      stockViewMode: "cards",
      currentOwnerFbUrl: "https://fb.com/seller.demo",
      savedMiddlemen: [],
      updatedAt: nowDate,
    };

    const fakeDb = {
      select: () => ({
        from: (table: unknown) => {
          if (table === deals) {
            return {
              where: () => ({
                limit: async () => [{ id: "deal-1", status: "in_stock" }],
              }),
              orderBy: async () => [dealRow],
            };
          }
          return {
            where: () => ({
              limit: async () => [settingsRow],
            }),
            orderBy: async () => [],
            then: (resolve: (v: unknown[]) => unknown) =>
              Promise.resolve([]).then(resolve),
          };
        },
      }),
      update: () => ({
        set: (values: Record<string, unknown>) => ({
          where: async () => {
            updatedPayloads.push(values);
          },
        }),
      }),
    } as unknown as FlipVaultDb;

    const loaded = await loadNeonSnapshot("owner@example.com", fakeDb, null);
    expect(loaded.deals[0].acquisitionMmFbUrl).toBe(
      "https://fb.com/mm.marco.demo"
    );

    await updateNeonDeal(
      "deal-1",
      { acquisitionMmFbUrl: "  https://fb.com/mm.trixie.demo  " },
      fakeDb
    );
    expect(updatedPayloads.at(-1)?.acquisitionMmFbUrl).toBe(
      "https://fb.com/mm.trixie.demo"
    );

    await updateNeonDeal("deal-1", { acquisitionMmFbUrl: "" }, fakeDb);
    expect(updatedPayloads.at(-1)?.acquisitionMmFbUrl).toBe("");

    await expect(
      updateNeonDeal(
        "deal-1",
        { acquisitionMmFbUrl: "http://fb.com/not-https" },
        fakeDb
      )
    ).rejects.toThrow(/https:\/\//i);
  });

  it("never triggers Missing Setup when acquisitionMmFbUrl is blank and never leaks it into FB caption, ZIP summary.txt, or /p/[token]", async () => {
    const seed = createDemoSeedSnapshot(FIXED_NOW);
    const secretMmUrl = "https://fb.com/private.mm.boundary.test";
    const fv012 = {
      ...seed.deals.find((d) => d.dealCode === "FV-012")!,
      acquisitionMmFbUrl: secretMmUrl,
    };

    const blankMmDeal = { ...fv012, acquisitionMmFbUrl: "" };
    expect(calculateMissingSetup(blankMmDeal)).toEqual([]);

    expect(buildFbCaption(fv012)).not.toContain(secretMmUrl);
    expect(buildProofSummaryTxt(fv012)).not.toContain(secretMmUrl);

    const publicResult = await loadPublicProofPack("demo-fv-012", {
      findByToken: async () =>
        ({
          dealCode: fv012.dealCode,
          currentRank: fv012.currentRank,
          peakRank: fv012.peakRank,
          highlightNote: fv012.highlightNote,
          bannerVariant: fv012.bannerVariant,
          flags: fv012.flags,
          ownerChain: fv012.ownerChain,
          proofFiles: [],
          expiresAt: new Date(FIXED_NOW.getTime() + 3_600_000).toISOString(),
          revokedAt: null,
          acquisitionMmFbUrl: secretMmUrl,
        }) as PublicProofDbRecord,
      storageProvider: {
        createPresignedGetUrl: async (key) => `https://s3.example/${key}`,
      },
      now: () => FIXED_NOW,
    });
    expect(publicResult.ok).toBe(true);
    if (publicResult.ok) {
      expect(JSON.stringify(publicResult.payload)).not.toContain(secretMmUrl);
      expect("acquisitionMmFbUrl" in publicResult.payload).toBe(false);
    }
  });

  it("normalizes Facebook profile URL variants consistently for 1-tap chip matching and preserves profile.php?id=", () => {
    const canonical = normalizeFbProfileUrl("https://fb.com/mm.marco.demo");
    expect(canonical).toBe("facebook.com/mm.marco.demo");
    expect(
      normalizeFbProfileUrl("https://www.facebook.com/mm.marco.demo/")
    ).toBe(canonical);
    expect(
      normalizeFbProfileUrl(
        "https://m.facebook.com/MM.MARCO.DEMO?mibextid=wwXIfr#profile"
      )
    ).toBe(canonical);
    expect(normalizeFbProfileUrl("   ")).toBe("");

    // Distinct numeric profile.php?id= profiles must never collide
    const profile111 = normalizeFbProfileUrl(
      "https://www.facebook.com/profile.php?id=111&mibextid=wwXIfr"
    );
    const profile111Mobile = normalizeFbProfileUrl(
      "https://m.facebook.com/PROFILE.PHP?id=111#about"
    );
    const profile222 = normalizeFbProfileUrl(
      "https://www.facebook.com/profile.php?id=222"
    );
    expect(profile111).toBe("facebook.com/profile.php?id=111");
    expect(profile111Mobile).toBe(profile111);
    expect(profile222).toBe("facebook.com/profile.php?id=222");
    expect(profile111).not.toBe(profile222);
  });
});

describe("Clean Provenance Middleman Handover (buildMmHandover)", () => {
  it("formats blank-line-separated Clean Provenance with username, ordinal owners without (current), and mm used when set", () => {
    const output = buildMmHandover(
      {
        loginUsername: "  kriskikicecececevcrvrev  ",
        ownerChain: [
          {
            id: "o-2",
            position: 2,
            ownerName: "Second Owner",
            fbProfileUrl:
              "https://www.facebook.com/share/1DrTXZYi27/?mibextid=wwXIfr",
            note: "Internal note should not appear",
          },
          {
            id: "o-1",
            position: 1,
            ownerName: "First Owner",
            fbProfileUrl:
              "https://www.facebook.com/share/1MhWVB6nph/?mibextid=wwXIfr",
          },
        ],
        acquisitionMmFbUrl:
          "  https://www.facebook.com/share/1EvFQpsZbt/  ",
      },
      "https://www.facebook.com/share/1CjopWgH4J/"
    );

    expect(output).toBe(
      [
        "username: kriskikicecececevcrvrev",
        "1st owner: https://www.facebook.com/share/1MhWVB6nph/?mibextid=wwXIfr",
        "2nd owner: https://www.facebook.com/share/1DrTXZYi27/?mibextid=wwXIfr",
        "3rd owner: https://www.facebook.com/share/1CjopWgH4J/",
        "mm used: https://www.facebook.com/share/1EvFQpsZbt/",
      ].join("\n\n")
    );
    expect(output).not.toContain("WTR:");
    expect(output).not.toContain("RECEIPTS:");
    expect(output).not.toContain("CLEAN PREMIER:");
    expect(output).not.toContain("List of owners");
    expect(output).not.toContain("(current)");
    expect(output).not.toContain("First Owner");
    expect(output).not.toContain("Internal note");
  });

  it("omits mm used completely when acquisitionMmFbUrl is blank or whitespace", () => {
    const output = buildMmHandover(
      {
        loginUsername: "direct_buy_user",
        ownerChain: [
          {
            id: "o-1",
            position: 1,
            ownerName: "OG Owner",
            fbProfileUrl: "https://fb.com/og.owner.demo",
          },
        ],
        acquisitionMmFbUrl: "   ",
      },
      DEMO_DEFAULT_CURRENT_OWNER_FB_URL
    );

    expect(output).toBe(
      [
        "username: direct_buy_user",
        "1st owner: https://fb.com/og.owner.demo",
        `2nd owner: ${DEMO_DEFAULT_CURRENT_OWNER_FB_URL}`,
      ].join("\n\n")
    );
    expect(output).not.toContain("mm used:");
  });

  it("handles zero prior owners with configured seller URL and falls back to (No owners recorded yet) when both are empty", () => {
    expect(
      buildMmHandover(
        {
          loginUsername: "og_seller_main",
          ownerChain: [],
          acquisitionMmFbUrl: "",
        },
        "https://www.facebook.com/configured.seller"
      )
    ).toBe(
      [
        "username: og_seller_main",
        "1st owner: https://www.facebook.com/configured.seller",
      ].join("\n\n")
    );

    expect(
      buildMmHandover(
        {
          loginUsername: "empty_chain_user",
          ownerChain: [],
          acquisitionMmFbUrl: "https://fb.com/mm.marco.demo",
        },
        ""
      )
    ).toBe(
      [
        "username: empty_chain_user",
        "(No owners recorded yet)",
        "mm used: https://fb.com/mm.marco.demo",
      ].join("\n\n")
    );
  });

  it("deduplicates normalized currentOwnerFbUrl variants and formats English teen ordinals accurately", () => {
    const configuredUrl = "https://www.facebook.com/configured.seller";
    const dedupOutput = buildMmHandover(
      {
        loginUsername: "dedup_user",
        ownerChain: [
          {
            id: "o-2",
            position: 2,
            ownerName: "Duplicate Seller",
            fbProfileUrl: "https://m.facebook.com/CONFIGURED.SELLER?ref=share",
          },
          {
            id: "o-1",
            position: 1,
            ownerName: "Prior Owner",
            fbProfileUrl: "https://fb.com/prior.owner.one",
          },
        ],
        acquisitionMmFbUrl: "",
      },
      configuredUrl
    );
    expect(dedupOutput).toBe(
      [
        "username: dedup_user",
        "1st owner: https://fb.com/prior.owner.one",
        `2nd owner: ${configuredUrl}`,
      ].join("\n\n")
    );

    const twentyTwoOwners = Array.from({ length: 22 }, (_, i) => ({
      id: `ord-${i + 1}`,
      position: i + 1,
      ownerName: `Owner ${i + 1}`,
      fbProfileUrl: `https://fb.com/owner.${i + 1}`,
    }));
    const ordinalBlocks = buildMmHandover(
      {
        loginUsername: "chain_22",
        ownerChain: twentyTwoOwners,
        acquisitionMmFbUrl: "https://fb.com/mm.marco.demo",
      },
      configuredUrl
    ).split("\n\n");

    expect(ordinalBlocks[0]).toBe("username: chain_22");
    expect(ordinalBlocks[1]).toBe("1st owner: https://fb.com/owner.1");
    expect(ordinalBlocks[2]).toBe("2nd owner: https://fb.com/owner.2");
    expect(ordinalBlocks[3]).toBe("3rd owner: https://fb.com/owner.3");
    expect(ordinalBlocks[4]).toBe("4th owner: https://fb.com/owner.4");
    expect(ordinalBlocks[11]).toBe("11th owner: https://fb.com/owner.11");
    expect(ordinalBlocks[12]).toBe("12th owner: https://fb.com/owner.12");
    expect(ordinalBlocks[13]).toBe("13th owner: https://fb.com/owner.13");
    expect(ordinalBlocks[21]).toBe("21st owner: https://fb.com/owner.21");
    expect(ordinalBlocks[22]).toBe("22nd owner: https://fb.com/owner.22");
    expect(ordinalBlocks[23]).toBe(`23rd owner: ${configuredUrl}`);
    expect(ordinalBlocks[24]).toBe("mm used: https://fb.com/mm.marco.demo");
  });

  it("keeps distinct profile.php?id= owners separate while deduplicating matching profile.php?id= seller URLs", () => {
    const output = buildMmHandover(
      {
        loginUsername: "profile_id_user",
        ownerChain: [
          {
            id: "o-1",
            position: 1,
            ownerName: "Prior Owner",
            fbProfileUrl: "https://www.facebook.com/profile.php?id=111",
          },
          {
            id: "o-2",
            position: 2,
            ownerName: "Duplicate Current Seller",
            fbProfileUrl:
              "https://m.facebook.com/profile.php?id=222&mibextid=abc",
          },
        ],
        acquisitionMmFbUrl: "",
      },
      "https://www.facebook.com/profile.php?id=222"
    );

    expect(output).toBe(
      [
        "username: profile_id_user",
        "1st owner: https://www.facebook.com/profile.php?id=111",
        "2nd owner: https://www.facebook.com/profile.php?id=222",
      ].join("\n\n")
    );
  });
});
