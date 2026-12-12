import { describe, expect, it } from "vitest";
import {
  filterClosedDeals,
  filterInStockSummaries,
  isClosedDeal,
  summarizeDeal,
} from "@/lib/domain/calculations";
import { formatPublicAccountNumber } from "@/lib/domain/format";
import { createDemoSeedSnapshot } from "@/lib/domain/seed";
import {
  buildFbCaption,
  buildMultiFbCaption,
  buildProofSummaryTxt,
} from "@/lib/domain/templates";
import { loadPublicProofPack, type PublicProofDbRecord } from "@/lib/proof/public-proof";

const FIXED_NOW = new Date("2026-03-11T10:00:00.000Z");

describe("Public Account Number, multi-FB captions, and #N search", () => {
  it("derives buyer-friendly Public Account Numbers from internal deal codes", () => {
    expect(formatPublicAccountNumber("FV-012")).toBe("Account #12");
    expect(formatPublicAccountNumber("FV-004")).toBe("Account #4");
    expect(formatPublicAccountNumber("FV-105")).toBe("Account #105");
    expect(formatPublicAccountNumber("FV-000")).toBe("Account #0");
    expect(formatPublicAccountNumber("  CUSTOM-CODE  ")).toBe("CUSTOM-CODE");
    expect(formatPublicAccountNumber("")).toBe("");
  });

  it("prefixes single-account FB captions with Account #<n> and preserves field-visibility boundary", () => {
    const snapshot = createDemoSeedSnapshot(FIXED_NOW);
    const fv012 = snapshot.deals.find((d) => d.dealCode === "FV-012")!;

    const caption = buildFbCaption({
      ...fv012,
      acquisitionMmFbUrl: "https://fb.com/private.mm.secret",
    } as typeof fv012);

    expect(caption).toBe(
      [
        "Account #12",
        "FS ₱2,150 / FT",
        "",
        "WTR: ✅ | RECEIPTS: ✅ | CLEAN PREMIER: ✅",
        "",
        "Via Group Admin MIDMAN Only",
      ].join("\n")
    );
    expect(caption).not.toContain("FV-012");
    expect(caption).not.toContain("val_kuro92");
    expect(caption).not.toContain("ken.hold03@gmail.com");
    expect(caption).not.toContain("1,560");
    expect(caption).not.toContain("private.mm.secret");
    expect(caption).not.toContain("owner.first.demo");
    expect(caption).not.toContain("Ascendant 1");
    expect(caption).not.toContain("Kuronami Bundle");
  });

  it("builds multi-account FB captions for 0, 1, and 2+ deals in exact tap order without leaking private fields", () => {
    const snapshot = createDemoSeedSnapshot(FIXED_NOW);
    const fv012 = snapshot.deals.find((d) => d.dealCode === "FV-012")!;
    const fv013 = snapshot.deals.find((d) => d.dealCode === "FV-013")!;
    const fv004 = snapshot.deals.find((d) => d.dealCode === "FV-004")!;

    expect(buildMultiFbCaption([])).toBe("");
    expect(buildMultiFbCaption([fv012])).toBe(buildFbCaption(fv012));

    // Custom tap order: FV-013 first, then FV-012, then FV-004
    const multi = buildMultiFbCaption([fv013, fv012, fv004]);
    expect(multi).toBe(
      [
        "FS / FT",
        "",
        "Account #13 — ₱1,650",
        "WTR: ✅ | RECEIPTS: ✅ | CLEAN PREMIER: ❌",
        "",
        "Account #12 — ₱2,150",
        "WTR: ✅ | RECEIPTS: ✅ | CLEAN PREMIER: ✅",
        "",
        "Account #4 — ₱1,950",
        "WTR: ❌ | RECEIPTS: ✅ | CLEAN PREMIER: ✅",
        "",
        "Via Group Admin MIDMAN Only",
      ].join("\n")
    );

    // Strict field-visibility boundary
    expect(multi).not.toContain("FV-012");
    expect(multi).not.toContain("FV-013");
    expect(multi).not.toContain("val_kuro92");
    expect(multi).not.toContain("val_reina77");
    expect(multi).not.toContain("ken.hold03@gmail.com");
    expect(multi).not.toContain("mm.marco.demo");
    expect(multi).not.toContain("owner.first.demo");
    expect(multi).not.toContain("Ascendant 1");
    expect(multi).not.toContain("Kuronami Bundle");
  });

  it("keeps internal FV-012 code in ZIP summary.txt and /p/[token] public proof payloads", async () => {
    const snapshot = createDemoSeedSnapshot(FIXED_NOW);
    const fv012 = snapshot.deals.find((d) => d.dealCode === "FV-012")!;

    const summaryTxt = buildProofSummaryTxt(fv012);
    expect(summaryTxt).toContain("FlipVault Proof Pack Summary — FV-012");
    expect(summaryTxt).not.toContain("Account #12");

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
        }) as PublicProofDbRecord,
      storageProvider: {
        createPresignedGetUrl: async (key) => `https://s3.example/${key}`,
      },
      now: () => FIXED_NOW,
    });
    expect(publicResult.ok).toBe(true);
    if (publicResult.ok) {
      expect(publicResult.payload.dealCode).toBe("FV-012");
    }
  });

  it("matches #12, Account #12, acc #12, account 12, and #4 in both In Stock and History search", () => {
    const snapshot = createDemoSeedSnapshot(FIXED_NOW);
    const inStockSummaries = snapshot.deals
      .filter((d) => d.status === "in_stock")
      .map((d) => summarizeDeal(d, FIXED_NOW, snapshot.settings));
    const closedDeals = snapshot.deals.filter(isClosedDeal);

    for (const query of ["#12", "Account #12", "acc #12", "account 12", "12"]) {
      const matched = filterInStockSummaries(inStockSummaries, query, "all");
      expect(matched.map((item) => item.deal.dealCode)).toEqual(["FV-012"]);
    }

    for (const query of ["#4", "Account #4", "acc #4", "account 4", "#04"]) {
      const matched = filterClosedDeals(closedDeals, query, "all", "all", FIXED_NOW);
      expect(matched.map((deal) => deal.dealCode)).toEqual(["FV-004"]);
    }

    // #4 must not match FV-014
    const extraSummaries = [
      ...inStockSummaries,
      summarizeDeal(
        {
          ...inStockSummaries[0].deal,
          id: "deal-014",
          dealCode: "FV-014",
          loginUsername: "val_other14",
          boundEmail: "other14@gmail.com",
          highlightNote: "Prime Vandal",
        },
        FIXED_NOW,
        snapshot.settings
      ),
    ];
    expect(
      filterInStockSummaries(extraSummaries, "#4", "all").map(
        (item) => item.deal.dealCode
      )
    ).toEqual([]);
    // Partial substrings of "account" or "#1" must not falsely match FV-012
    expect(filterInStockSummaries(inStockSummaries, "#1", "all")).toEqual([]);
    expect(filterInStockSummaries(inStockSummaries, "ount", "all")).toEqual([]);
  });
});
