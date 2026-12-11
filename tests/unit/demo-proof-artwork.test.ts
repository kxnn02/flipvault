import { describe, expect, it } from "vitest";
import { GET } from "@/app/api/demo-proof-artwork/[dealCode]/[category]/route";
import {
  buildDemoProofArtworkUrl,
  escapeXml,
  renderDemoProofSvg,
  VALID_PROOF_CATEGORIES,
} from "@/lib/domain/demo-proof-svg";
import { createDemoSeedSnapshot } from "@/lib/domain/seed";

function callArtworkRoute(dealCode: string, category: string) {
  return GET(
    new Request(
      `http://localhost:3000/api/demo-proof-artwork/${encodeURIComponent(dealCode)}/${encodeURIComponent(category)}`
    ),
    {
      params: Promise.resolve({ dealCode, category }),
    }
  );
}

describe("Demo public proof artwork endpoint & SVG generator", () => {
  const seed = createDemoSeedSnapshot(new Date("2026-12-10T00:00:00.000Z"));

  it("returns 200 image/svg+xml with strict hardening headers for every seeded deal and category", async () => {
    for (const deal of seed.deals) {
      for (const category of VALID_PROOF_CATEGORIES) {
        const res = await callArtworkRoute(deal.dealCode, category);
        expect(res.status).toBe(200);
        expect(res.headers.get("content-type")).toBe(
          "image/svg+xml; charset=utf-8"
        );
        expect(res.headers.get("content-security-policy")).toBe("sandbox");
        expect(res.headers.get("x-content-type-options")).toBe("nosniff");
        expect(res.headers.get("cache-control")).toContain("max-age=");

        const body = await res.text();
        expect(body).toContain("<svg ");
        expect(body).toContain(deal.dealCode);
        expect(body).not.toMatch(/<script/i);
        expect(body).not.toMatch(/\bonload\s*=/i);
        expect(body).not.toMatch(/\bhref\s*=\s*["']https?:/i);
      }
    }
  });

  it("renders distinct category-specific mockups for each proof category", async () => {
    const skin = await (await callArtworkRoute("FV-012", "skin_image")).text();
    const wtr = await (await callArtworkRoute("FV-012", "wtr_email")).text();
    const receipt = await (await callArtworkRoute("FV-012", "receipt")).text();
    const mm = await (await callArtworkRoute("FV-012", "prior_mm_gc")).text();
    const other = await (await callArtworkRoute("FV-012", "other")).text();

    expect(skin).toContain("SKIN SHOWCASE");
    expect(wtr).toContain("Welcome to Riot (WTR)");
    expect(receipt).toContain("Purchase Receipt Proof");
    expect(mm).toContain("Prior Middleman (MM) Escrow GC");
    expect(other).toContain("Verified Proof Attachment");

    const uniqueSvgs = new Set([skin, wtr, receipt, mm, other]);
    expect(uniqueSvgs.size).toBe(5);
  });

  it("returns 404 for unknown deal codes, malformed params, or unknown categories", async () => {
    const invalidCases: Array<[string, string]> = [
      ["FV-999", "skin_image"],
      ["fv-012", "skin_image"],
      ["demo-fv-012", "skin_image"],
      ["../FV-012", "skin_image"],
      ["FV-012", "unknown_category"],
      ["FV-012", ""],
      ["", "skin_image"],
    ];

    for (const [dealCode, category] of invalidCases) {
      const res = await callArtworkRoute(dealCode, category);
      expect(res.status).toBe(404);
      expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    }
  });

  it("strictly XML-escapes interpolated text with zero raw HTML/script injection", () => {
    expect(escapeXml(`<script>alert("x" & 'y')</script>`)).toBe(
      "&lt;script&gt;alert(&quot;x&quot; &amp; &#39;y&#39;)&lt;/script&gt;"
    );

    const svg = renderDemoProofSvg(
      {
        dealCode: "FV-012",
        currentRank: `<img onerror="alert(1)">`,
        peakRank: `Immortal & Radiant`,
        highlightNote: `<script>evil()</script> "Kuronami"`,
        bannerVariant: "skin-1",
        flags: { wtr: true, receipts: true, cleanPremier: true },
        ownerChainCount: 2,
      },
      "skin_image"
    );

    expect(svg).not.toContain("<script>");
    expect(svg).not.toContain("<img ");
    expect(svg).toContain("&lt;script&gt;evil()&lt;/script&gt;");
    expect(svg).toContain("&amp;");
  });

  it("enforces the Field-Visibility Boundary with zero private fields in any SVG response", async () => {
    for (const deal of seed.deals) {
      const forbiddenStrings = [
        deal.loginUsername,
        deal.boundEmail,
        deal.refundNote ?? "",
        deal.tradeNote ?? "",
        deal.driveBackupUrl ?? "",
      ].filter((v) => v.trim().length >= 3);

      const forbiddenPrices = [
        deal.buyPrice,
        deal.targetSellPrice,
        deal.actualSellPrice,
      ]
        .filter((v): v is number => typeof v === "number" && v > 0)
        .map((v) => String(v));

      for (const category of VALID_PROOF_CATEGORIES) {
        const res = await callArtworkRoute(deal.dealCode, category);
        const body = await res.text();
        const textContent = body.replace(/<[^>]+>/g, " ");

        for (const secret of forbiddenStrings) {
          expect(body).not.toContain(secret);
        }
        for (const price of forbiddenPrices) {
          expect(textContent).not.toContain(price);
        }
      }
    }
  });

  it("builds same-origin artwork URLs cleanly", () => {
    expect(buildDemoProofArtworkUrl("FV-012", "skin_image")).toBe(
      "/api/demo-proof-artwork/FV-012/skin_image"
    );
  });
});
