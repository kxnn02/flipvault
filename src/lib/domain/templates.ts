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

/**
 * Messenger Middleman GC handover block.
 * Includes username, bound email, ranks, flags, and numbered Owner Chain.
 * Strictly omits buy price, target/sell prices, fees, and profit.
 */
export function buildMmHandover(
  deal: Pick<
    Deal,
    | "dealCode"
    | "loginUsername"
    | "boundEmail"
    | "currentRank"
    | "peakRank"
    | "flags"
    | "ownerChain"
  >
): string {
  const boundEmail = deal.boundEmail.trim() || "Not bound yet";
  return [
    `FLIPVAULT MM HANDOVER — ${deal.dealCode}`,
    `Riot Username: ${deal.loginUsername}`,
    `Bound Email: ${boundEmail}`,
    `Rank: ${deal.currentRank} (Peak: ${deal.peakRank})`,
    formatFlagsLine(deal),
    ``,
    `Owner Chain (1st -> Current):`,
    ...formatOwnerChainLines(deal.ownerChain),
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
