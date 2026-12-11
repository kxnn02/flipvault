import {
  isValidProofCategory,
  renderDemoProofSvg,
} from "@/lib/domain/demo-proof-svg";
import { createDemoSeedSnapshot } from "@/lib/domain/seed";

export const dynamic = "force-static";

const DEAL_CODE_PATTERN = /^FV-\d{3}$/;

export async function GET(
  _request: Request,
  context: { params: Promise<{ dealCode: string; category: string }> }
): Promise<Response> {
  const { dealCode, category } = await context.params;

  if (!DEAL_CODE_PATTERN.test(dealCode) || !isValidProofCategory(category)) {
    return new Response("Not Found", {
      status: 404,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  const seed = createDemoSeedSnapshot(new Date(0));
  const deal = seed.deals.find((d) => d.dealCode === dealCode);
  if (!deal) {
    return new Response("Not Found", {
      status: 404,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  // Strict field allowlist: never pass loginUsername, boundEmail, pricing, fees, profit, or internal notes.
  const svg = renderDemoProofSvg(
    {
      dealCode: deal.dealCode,
      currentRank: deal.currentRank,
      peakRank: deal.peakRank,
      highlightNote: deal.highlightNote,
      bannerVariant: deal.bannerVariant,
      flags: {
        wtr: Boolean(deal.flags.wtr),
        receipts: Boolean(deal.flags.receipts),
        cleanPremier: Boolean(deal.flags.cleanPremier),
      },
      ownerChainCount: deal.ownerChain.length,
    },
    category
  );

  return new Response(svg, {
    status: 200,
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Content-Security-Policy": "sandbox",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
