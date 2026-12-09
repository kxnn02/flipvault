import {
  calculateRealizedProfit,
  calculateSellFees,
  calculateTotalCost,
} from "./calculations";
import { formatPhp } from "./format";
import type { Deal, OwnerChainEntry, WorkspaceSnapshot } from "./types";

function formatFlagsLine(deal: Pick<Deal, "flags">): string {
  return [
    `WTR: ${deal.flags.wtr ? "Yes" : "No"}`,
    `Receipts: ${deal.flags.receipts ? "Yes" : "No"}`,
    `Clean Premier: ${deal.flags.cleanPremier ? "Yes" : "No"}`,
  ].join(" | ");
}

function formatOwnerChainLines(ownerChain: OwnerChainEntry[]): string[] {
  if (ownerChain.length === 0) {
    return ["(No owner chain entries yet)"];
  }
  return [...ownerChain]
    .sort((a, b) => a.position - b.position)
    .map((entry, index) => {
      const label = entry.ownerName.trim() || `Owner ${index + 1}`;
      const notePart = entry.note?.trim() ? ` (${entry.note.trim()})` : "";
      return `${index + 1}. ${label} — ${entry.fbProfileUrl}${notePart}`;
    });
}

/**
 * Public-safe Facebook listing caption.
 * Strictly omits Riot username, bound email, buy price, fees, profit, owner chain, Drive URL, and internal notes.
 */
export function buildFbCaption(
  deal: Pick<
    Deal,
    "currentRank" | "peakRank" | "highlightNote" | "flags" | "targetSellPrice"
  >
): string {
  const lines = [
    `VALORANT ACCOUNT FOR SALE`,
    `Rank: ${deal.currentRank} (Peak: ${deal.peakRank})`,
  ];

  if (deal.highlightNote.trim()) {
    lines.push(`Highlights: ${deal.highlightNote.trim()}`);
  }

  lines.push(formatFlagsLine(deal));
  lines.push(`Price: ${formatPhp(deal.targetSellPrice)} (Via Admin MM)`);
  lines.push(`Full proof pack ready on request.`);
  return lines.join("\n");
}

export const DEFAULT_CURRENT_OWNER_FB_URL =
  "https://www.facebook.com/KennethClein02";

function formatOrdinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) {
    return `${n}th`;
  }
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

function normalizeFbProfileUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().toLowerCase();
  if (!trimmed) return "";
  const withoutScheme = trimmed.replace(/^https?:\/\//, "");
  const withoutQueryOrHash = withoutScheme.split(/[?#]/)[0] ?? "";
  const withoutTrailingSlash = withoutQueryOrHash.replace(/\/+$/, "");
  const slashIdx = withoutTrailingSlash.indexOf("/");
  const host =
    slashIdx === -1
      ? withoutTrailingSlash
      : withoutTrailingSlash.slice(0, slashIdx);
  const path = slashIdx === -1 ? "" : withoutTrailingSlash.slice(slashIdx);
  const canonicalHost = host
    .replace(/^(www|m)\./, "")
    .replace(/^fb\.com$/, "facebook.com");
  return `${canonicalHost}${path}`;
}

const NORMALIZED_CURRENT_OWNER_FB_URL = normalizeFbProfileUrl(
  DEFAULT_CURRENT_OWNER_FB_URL
);

/**
 * Messenger Middleman GC handover block.
 * Minimal format: Riot login username, emoji verification flags, and ordinal Facebook-link-only List of owners
 * with the seller appended as the final (current) owner.
 * Strictly omits Deal Code, Bound Email, ranks, pricing, fees, profit, Drive links, owner names, and notes.
 */
export function buildMmHandover(
  deal: Pick<Deal, "loginUsername" | "flags" | "ownerChain">
): string {
  const flagsLine = [
    `WTR: ${deal.flags.wtr ? "✅" : "❌"}`,
    `RECEIPTS: ${deal.flags.receipts ? "✅" : "❌"}`,
    `CLEAN PREMIER: ${deal.flags.cleanPremier ? "✅" : "❌"}`,
  ].join(" | ");

  const priorOwnerUrls = [...deal.ownerChain]
    .sort((a, b) => a.position - b.position)
    .map((entry) => entry.fbProfileUrl.trim())
    .filter(
      (url) =>
        Boolean(url) &&
        normalizeFbProfileUrl(url) !== NORMALIZED_CURRENT_OWNER_FB_URL
    );

  const ownerLines = [
    ...priorOwnerUrls.map(
      (url, index) => `${formatOrdinal(index + 1)} owner: ${url}`
    ),
    `${formatOrdinal(priorOwnerUrls.length + 1)} owner (current): ${DEFAULT_CURRENT_OWNER_FB_URL}`,
  ];

  return [
    `username: ${deal.loginUsername.trim()}`,
    ``,
    flagsLine,
    ``,
    `List of owners`,
    ...ownerLines,
  ].join("\n");
}

/**
 * Privacy-safe ZIP summary.txt.
 * Strictly omits Riot username, bound email, all pricing/fees/profit, Drive URL, and internal notes.
 */
export function buildProofSummaryTxt(
  deal: Pick<
    Deal,
    | "dealCode"
    | "currentRank"
    | "peakRank"
    | "highlightNote"
    | "flags"
    | "ownerChain"
    | "proofFiles"
  >
): string {
  const fileLines =
    deal.proofFiles.length === 0
      ? ["(No proof files attached)"]
      : deal.proofFiles.map(
          (file, idx) => `${idx + 1}. [${file.category}] ${file.displayName}`
        );

  return [
    `FlipVault Proof Pack Summary — ${deal.dealCode}`,
    `Current Rank: ${deal.currentRank}`,
    `Peak Rank: ${deal.peakRank}`,
    `Highlights: ${deal.highlightNote.trim() || "None"}`,
    formatFlagsLine(deal),
    ``,
    `Owner Chain (1st -> Current):`,
    ...formatOwnerChainLines(deal.ownerChain),
    ``,
    `Attached Proof Files:`,
    ...fileLines,
  ].join("\n");
}

export function buildWorkspaceJson(
  snapshot: WorkspaceSnapshot,
  exportedAt: Date = new Date()
): string {
  return JSON.stringify(
    {
      ...snapshot,
      exportedAt: exportedAt.toISOString(),
    },
    null,
    2
  );
}

export function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const safe =
    typeof value === "string" && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildWorkspaceCsv(deals: Deal[]): string {
  const header = [
    "Deal Code",
    "Status",
    "Current Rank",
    "Peak Rank",
    "Highlight",
    "Buy Price (PHP)",
    "Total Cost (PHP)",
    "Target Sell (PHP)",
    "Actual Sell (PHP)",
    "Sell Fees (PHP)",
    "Realized Profit (PHP)",
    "Traded From",
    "Acquired At",
    "Closed At",
    "Notes",
  ];

  const rows = deals.map((deal) => {
    const totalCost = calculateTotalCost(deal);
    const sellFees = calculateSellFees(deal);
    const realized = calculateRealizedProfit(deal);
    const notes = deal.refundNote ?? deal.tradeNote ?? "";

    return [
      deal.dealCode,
      deal.status,
      deal.currentRank,
      deal.peakRank,
      deal.highlightNote,
      Math.trunc(deal.buyPrice),
      totalCost,
      Math.trunc(deal.targetSellPrice),
      deal.actualSellPrice === null ? "" : Math.trunc(deal.actualSellPrice),
      sellFees,
      realized === null ? "" : realized,
      deal.tradedFromCode ?? "",
      deal.acquiredAt,
      deal.closedAt ?? "",
      notes,
    ]
      .map(escapeCsvCell)
      .join(",");
  });

  return [header.map(escapeCsvCell).join(","), ...rows].join("\r\n");
}
