import {
  calculateRealizedProfit,
  calculateSellFees,
  calculateTotalCost,
} from "./calculations";
import {
  formatPhp,
  formatPublicAccountNumber,
  normalizeFbProfileUrl,
} from "./format";
import type { Deal, OwnerChainEntry, WorkspaceSnapshot } from "./types";

function formatFlagsLine(deal: Pick<Deal, "flags">): string {
  return [
    `WTR: ${deal.flags.wtr ? "Yes" : "No"}`,
    `Receipts: ${deal.flags.receipts ? "Yes" : "No"}`,
    `Clean Premier: ${deal.flags.cleanPremier ? "Yes" : "No"}`,
  ].join(" | ");
}

function formatEmojiFlagsLine(deal: Pick<Deal, "flags">): string {
  return [
    `WTR: ${deal.flags.wtr ? "✅" : "❌"}`,
    `RECEIPTS: ${deal.flags.receipts ? "✅" : "❌"}`,
    `CLEAN PREMIER: ${deal.flags.cleanPremier ? "✅" : "❌"}`,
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
 * Public-safe minimal Facebook listing caption.
 * Strictly omits Riot username, bound email, buy price, fees, profit, owner chain,
 * acquisition middleman, Drive URL, ranks, highlight notes, and internal notes.
 */
export function buildFbCaption(
  deal: Pick<Deal, "dealCode" | "flags" | "targetSellPrice">
): string {
  return [
    formatPublicAccountNumber(deal.dealCode),
    `FS ${formatPhp(deal.targetSellPrice)} / FT`,
    ``,
    formatEmojiFlagsLine(deal),
    ``,
    `Via Group Admin MIDMAN Only`,
  ].join("\n");
}

/**
 * Public-safe multi-account Facebook listing caption in exact input order.
 * Delegates to single-account `buildFbCaption` when given 1 deal, and returns `""` for 0 deals.
 */
export function buildMultiFbCaption(
  deals: ReadonlyArray<Pick<Deal, "dealCode" | "flags" | "targetSellPrice">>
): string {
  if (deals.length === 0) return "";
  if (deals.length === 1) return buildFbCaption(deals[0]);
  const blocks = deals.map((deal) =>
    [
      `${formatPublicAccountNumber(deal.dealCode)} — ${formatPhp(deal.targetSellPrice)}`,
      formatEmojiFlagsLine(deal),
    ].join("\n")
  );
  return [`FS / FT`, ...blocks, `Via Group Admin MIDMAN Only`].join("\n\n");
}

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

/**
 * Messenger Middleman GC handover block (Clean Provenance format).
 * Blank-line-separated blocks: Riot login username, ordinal Facebook-link-only owners
 * (with configured seller profile URL auto-appended as final owner when set), and
 * `mm used: <url>` when an acquisition middleman is recorded.
 * Strictly omits flags, `List of owners` heading, `(current)`, Deal Code, Bound Email,
 * ranks, pricing, fees, profit, Drive links, owner names, and notes.
 */
export function buildMmHandover(
  deal: Pick<Deal, "loginUsername" | "ownerChain"> & {
    acquisitionMmFbUrl?: string;
  },
  currentOwnerFbUrl?: string
): string {
  const trimmedCurrentOwner = (currentOwnerFbUrl ?? "").trim();
  const normalizedCurrentOwner = trimmedCurrentOwner
    ? normalizeFbProfileUrl(trimmedCurrentOwner)
    : "";

  const priorOwnerUrls = [...deal.ownerChain]
    .sort((a, b) => a.position - b.position)
    .map((entry) => entry.fbProfileUrl.trim())
    .filter(
      (url) =>
        Boolean(url) &&
        (!normalizedCurrentOwner ||
          normalizeFbProfileUrl(url) !== normalizedCurrentOwner)
    );

  const allOwnerUrls = trimmedCurrentOwner
    ? [...priorOwnerUrls, trimmedCurrentOwner]
    : priorOwnerUrls;

  const ownerBlocks =
    allOwnerUrls.length > 0
      ? allOwnerUrls.map(
          (url, index) => `${formatOrdinal(index + 1)} owner: ${url}`
        )
      : ["(No owners recorded yet)"];

  const trimmedMmUrl = (deal.acquisitionMmFbUrl ?? "").trim();

  return [
    `username: ${deal.loginUsername.trim()}`,
    ...ownerBlocks,
    ...(trimmedMmUrl ? [`mm used: ${trimmedMmUrl}`] : []),
  ].join("\n\n");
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
