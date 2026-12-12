import type {
  AgingInfo,
  AgingSeverity,
  CapitalCycleLineage,
  CapitalCycleLineageHop,
  CapitalCycleTradeTransition,
  ClosedDeal,
  Deal,
  DealSummary,
  HistoryFilter,
  HistoryMonthKey,
  HistoryPeriodFilter,
  HistoryRollup,
  MonthlyEarningsBucket,
  OverviewMetrics,
  StockFilter,
  StockSort,
  TradeCashDirection,
  TradeRecord,
  UsernameCheckResult,
  WorkspaceSettings,
} from "./types";
import { extractPublicAccountDigits, maskUsername } from "./format";

const MS_PER_DAY = 86_400_000;
const PHT_OFFSET_MS = 8 * 3_600_000;
const MONTH_SHORT_LABELS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const MONTH_FULL_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export function calculateMonthlyEarningsSeries(
  deals: Deal[],
  now: Date = new Date(),
  months = 6
): MonthlyEarningsBucket[] {
  const safeMonths = Math.max(1, Math.trunc(months));
  const phtNow = new Date(now.getTime() + PHT_OFFSET_MS);
  const currentYear = phtNow.getUTCFullYear();
  const currentMonthIndex = phtNow.getUTCMonth();

  const buckets: MonthlyEarningsBucket[] = [];
  const byKey = new Map<string, MonthlyEarningsBucket>();

  for (let offset = safeMonths - 1; offset >= 0; offset -= 1) {
    const totalMonths = currentYear * 12 + currentMonthIndex - offset;
    const year = Math.floor(totalMonths / 12);
    const monthIndex = ((totalMonths % 12) + 12) % 12;
    const monthKey = `${year}-${String(monthIndex + 1).padStart(2, "0")}` as HistoryMonthKey;
    const bucket: MonthlyEarningsBucket = {
      monthKey,
      shortLabel: MONTH_SHORT_LABELS[monthIndex],
      monthName: MONTH_FULL_NAMES[monthIndex],
      netProfit: 0,
      closedCashExitCount: 0,
    };
    buckets.push(bucket);
    byKey.set(monthKey, bucket);
  }

  for (const deal of deals) {
    if (deal.status === "in_stock" || !deal.closedAt) continue;
    const key = toPhtMonthKey(deal.closedAt);
    if (!key) continue;
    const bucket = byKey.get(key);
    if (!bucket) continue;

    const realized = calculateRealizedProfit(deal);
    if (realized !== null) {
      bucket.netProfit += realized;
    }
    if (deal.status === "sold" || deal.status === "refunded") {
      bucket.closedCashExitCount += 1;
    }
  }

  return buckets;
}

export function toPhtMonthKey(isoTimestamp: string): string | null {
  const ms = new Date(isoTimestamp).getTime();
  if (Number.isNaN(ms)) return null;
  const pht = new Date(ms + PHT_OFFSET_MS);
  const year = pht.getUTCFullYear();
  const month = String(pht.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export function formatPhtMonthLabel(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  if (monthIndex < 0 || monthIndex > 11) return monthKey;
  return `${MONTH_SHORT_LABELS[monthIndex]} ${year}`;
}

function matchesOwnerChainOrEmail(
  deal: Pick<Deal, "boundEmail" | "ownerChain">,
  q: string
): boolean {
  if (deal.boundEmail.toLowerCase().includes(q)) return true;
  return deal.ownerChain.some(
    (entry) =>
      entry.ownerName.toLowerCase().includes(q) ||
      entry.fbProfileUrl.toLowerCase().includes(q)
  );
}

function matchesDealCodeOrPublicAccount(dealCode: string, q: string): boolean {
  if (dealCode.toLowerCase().includes(q)) return true;
  const digits = extractPublicAccountDigits(dealCode);
  if (digits === null) return false;
  if (`account #${digits}`.includes(q)) return true;
  const accountQuery = /^(?:(?:account|acc)\s*)?#?\s*0*(\d+)$/.exec(q);
  return accountQuery !== null && accountQuery[1] === digits;
}

export function matchesHistoryPeriod(
  deal: Pick<ClosedDeal, "closedAt">,
  period: HistoryPeriodFilter,
  now: Date = new Date()
): boolean {
  if (period === "all") return true;
  if (!deal.closedAt) return false;
  const closedMs = new Date(deal.closedAt).getTime();
  if (Number.isNaN(closedMs)) return false;

  if (period === "this_month") {
    return toPhtMonthKey(deal.closedAt) === toPhtMonthKey(now.toISOString());
  }
  if (period === "last_30d") {
    return closedMs >= now.getTime() - 30 * MS_PER_DAY;
  }
  return toPhtMonthKey(deal.closedAt) === period;
}

export function calculateHistoryRollup(deals: ClosedDeal[]): HistoryRollup {
  let totalRealizedProfit = 0;
  let soldCount = 0;
  let tradedCount = 0;
  let refundedCount = 0;
  let totalRefundImpact = 0;
  let totalFees = 0;

  for (const deal of deals) {
    const realized = calculateRealizedProfit(deal) ?? 0;
    totalRealizedProfit += realized;
    const buyFees =
      Math.trunc(deal.mmFeeBuy) +
      Math.trunc(deal.transferFeeOut) +
      Math.trunc(deal.otherFees);
    const sellFees =
      deal.status === "sold" ||
      (deal.status === "refunded" &&
        deal.priorStatus === "sold" &&
        deal.actualSellPrice !== null)
        ? calculateSellFees(deal)
        : 0;
    const refundFees =
      deal.status === "refunded" ? Math.trunc(deal.refundTransferFee) : 0;
    totalFees += buyFees + sellFees + refundFees;

    if (deal.status === "sold") {
      soldCount += 1;
    } else if (deal.status === "traded") {
      tradedCount += 1;
    } else if (deal.status === "refunded") {
      refundedCount += 1;
      totalRefundImpact += realized;
    }
  }

  return {
    count: deals.length,
    totalRealizedProfit,
    soldCount,
    tradedCount,
    refundedCount,
    totalRefundImpact,
    totalFees,
  };
}

export function isClosedDeal(deal: Deal): deal is ClosedDeal {
  return deal.status !== "in_stock";
}

export function needsAttention(
  summary: Pick<DealSummary, "aging" | "missingSetup">
): boolean {
  return (
    summary.aging.severity !== "fresh" || summary.missingSetup.length > 0
  );
}

export function calculateTotalCost(
  deal: Pick<Deal, "buyPrice" | "mmFeeBuy" | "transferFeeOut" | "otherFees">
): number {
  return (
    Math.trunc(deal.buyPrice) +
    Math.trunc(deal.mmFeeBuy) +
    Math.trunc(deal.transferFeeOut) +
    Math.trunc(deal.otherFees)
  );
}

export function calculateSellFees(
  deal: Pick<Deal, "mmFeeSell" | "transferFeeIn">
): number {
  return Math.trunc(deal.mmFeeSell) + Math.trunc(deal.transferFeeIn);
}

export function calculateProjectedProfit(
  deal: Pick<
    Deal,
    | "buyPrice"
    | "mmFeeBuy"
    | "transferFeeOut"
    | "otherFees"
    | "mmFeeSell"
    | "transferFeeIn"
    | "targetSellPrice"
  >
): number {
  return (
    Math.trunc(deal.targetSellPrice) -
    calculateTotalCost(deal) -
    calculateSellFees(deal)
  );
}

export function calculateRealizedProfit(deal: Deal): number | null {
  const totalCost = calculateTotalCost(deal);
  const sellFees = calculateSellFees(deal);

  if (deal.status === "sold" && deal.actualSellPrice !== null) {
    return Math.trunc(deal.actualSellPrice) - totalCost - sellFees;
  }

  if (deal.status === "traded") {
    return Math.trunc(deal.realizedTradeSurplus);
  }

  if (deal.status === "refunded") {
    const saleInflow =
      deal.priorStatus === "sold" && deal.actualSellPrice !== null
        ? Math.trunc(deal.actualSellPrice) - sellFees
        : 0;
    return (
      saleInflow +
      Math.trunc(deal.refundRecovered) -
      (totalCost +
        Math.trunc(deal.refundPaidBack) +
        Math.trunc(deal.refundTransferFee))
    );
  }

  return null;
}

export function calculateTradeCarryover(
  outgoingTotalCost: number,
  cashDirection: TradeCashDirection,
  cashAmount: number,
  tradeMmFee: number,
  tradeTransferFee: number
): {
  rawBasis: number;
  incomingBuyPrice: number;
  realizedTradeSurplus: number;
} {
  const safeCost = Math.trunc(outgoingTotalCost);
  const safeCash = Math.max(0, Math.trunc(cashAmount));
  const cashDelta =
    cashDirection === "you_added"
      ? safeCash
      : cashDirection === "they_added"
        ? -safeCash
        : 0;
  const rawBasis =
    safeCost +
    cashDelta +
    Math.max(0, Math.trunc(tradeMmFee)) +
    Math.max(0, Math.trunc(tradeTransferFee));

  return {
    rawBasis,
    incomingBuyPrice: Math.max(0, rawBasis),
    realizedTradeSurplus: Math.max(0, -rawBasis),
  };
}

export function checkUsernameHistory(
  deals: Deal[],
  username: string,
  excludeDealId?: string
): UsernameCheckResult {
  const normalized = username.trim().toLowerCase();
  if (!normalized) {
    return { status: "clear" };
  }

  const matches = deals.filter(
    (deal) =>
      deal.id !== excludeDealId &&
      deal.loginUsername.trim().toLowerCase() === normalized
  );

  const active = matches.find((deal) => deal.status === "in_stock");
  if (active) {
    return {
      status: "duplicate_active",
      dealId: active.id,
      dealCode: active.dealCode,
    };
  }

  const refunded = matches.find((deal) => deal.status === "refunded");
  if (refunded) {
    return {
      status: "prior_refunded",
      dealId: refunded.id,
      dealCode: refunded.dealCode,
      refundNote: refunded.refundNote,
    };
  }

  const closed = matches.find(
    (deal): deal is Deal & { status: "sold" | "traded" } =>
      deal.status === "sold" || deal.status === "traded"
  );
  if (closed) {
    return {
      status: "prior_closed",
      dealId: closed.id,
      dealCode: closed.dealCode,
      priorStatus: closed.status,
    };
  }

  return { status: "clear" };
}

export function calculateDealTurnDays(
  deal: Pick<Deal, "capitalOriginAt" | "closedAt">
): number | null {
  if (!deal.closedAt) return null;
  const originMs = new Date(deal.capitalOriginAt).getTime();
  const closedMs = new Date(deal.closedAt).getTime();
  return Math.max(0, Math.floor((closedMs - originMs) / MS_PER_DAY));
}

export function calculateAging(
  deal: Pick<Deal, "acquiredAt" | "capitalOriginAt" | "tradedFromCode">,
  now: Date,
  settings: Pick<WorkspaceSettings, "agingWarnDays" | "agingUrgentDays">
): AgingInfo {
  const nowMs = now.getTime();
  const acquiredMs = new Date(deal.acquiredAt).getTime();
  const originMs = new Date(deal.capitalOriginAt).getTime();

  const heldDays = Math.max(0, Math.floor((nowMs - acquiredMs) / MS_PER_DAY));
  const cashLockedDays = Math.max(0, Math.floor((nowMs - originMs) / MS_PER_DAY));

  let severity: AgingSeverity = "fresh";
  if (cashLockedDays >= settings.agingUrgentDays) {
    severity = "urgent";
  } else if (cashLockedDays >= settings.agingWarnDays) {
    severity = "warn";
  }

  let label: string;
  if (deal.tradedFromCode) {
    label = `Held ${heldDays}d, locked ${cashLockedDays}d`;
  } else if (cashLockedDays === 0) {
    label = "Added today";
  } else {
    label = `${cashLockedDays}d in stock`;
  }

  return {
    heldDays,
    cashLockedDays,
    severity,
    label,
  };
}

export function calculateMissingSetup(
  deal: Pick<Deal, "boundEmail" | "ownerChain" | "proofFiles">
): string[] {
  const missing: string[] = [];

  if (!deal.boundEmail.trim()) {
    missing.push("Bound email");
  }
  if (deal.ownerChain.length === 0) {
    missing.push("Owner chain");
  }
  if (!deal.proofFiles.some((file) => file.category === "skin_image")) {
    missing.push("Skin image");
  }

  return missing;
}

export function summarizeDeal(
  deal: Deal,
  now: Date,
  settings: WorkspaceSettings
): DealSummary {
  const aging = calculateAging(deal, now, settings);
  const missingSetup = calculateMissingSetup(deal);
  return {
    deal,
    maskedUsername: maskUsername(deal.loginUsername),
    totalCost: calculateTotalCost(deal),
    sellFees: calculateSellFees(deal),
    projectedProfit: calculateProjectedProfit(deal),
    aging,
    missingSetup,
    needsAttention: needsAttention({ aging, missingSetup }),
  };
}

const ATTENTION_TIER_RANK: Record<AgingSeverity, number> = {
  urgent: 0,
  warn: 1,
  fresh: 2,
};

function compareAttentionItems(a: DealSummary, b: DealSummary): number {
  const tierDiff =
    ATTENTION_TIER_RANK[a.aging.severity] -
    ATTENTION_TIER_RANK[b.aging.severity];
  if (tierDiff !== 0) return tierDiff;

  if (a.aging.severity !== "fresh") {
    const daysDiff = b.aging.cashLockedDays - a.aging.cashLockedDays;
    if (daysDiff !== 0) return daysDiff;
  } else {
    const missingDiff = b.missingSetup.length - a.missingSetup.length;
    if (missingDiff !== 0) return missingDiff;
  }

  return (
    new Date(a.deal.capitalOriginAt).getTime() -
    new Date(b.deal.capitalOriginAt).getTime()
  );
}

function walkTradedAncestors(
  startDeal: Deal,
  dealsByCode: Map<string, Deal>,
  visited: Set<string> = new Set([startDeal.dealCode])
): Deal[] {
  const ancestors: Deal[] = [];
  let parentCode = startDeal.tradedFromCode ?? null;

  while (parentCode && !visited.has(parentCode)) {
    visited.add(parentCode);
    const ancestor = dealsByCode.get(parentCode);
    if (!ancestor) break;
    ancestors.push(ancestor);
    parentCode = ancestor.tradedFromCode ?? null;
  }

  return ancestors;
}

function calculateCompletedCycleNet(
  exitDeal: Deal,
  dealsByCode: Map<string, Deal>
): number {
  let cycleNet = calculateRealizedProfit(exitDeal) ?? 0;
  for (const ancestor of walkTradedAncestors(exitDeal, dealsByCode)) {
    if (ancestor.status === "traded") {
      cycleNet += Math.trunc(ancestor.realizedTradeSurplus);
    }
  }
  return cycleNet;
}

export function calculateOverviewMetrics(
  inStockSummaries: DealSummary[],
  settings: WorkspaceSettings,
  allDeals: Deal[] = [],
  now: Date = new Date()
): OverviewMetrics {
  const cashTiedUp = inStockSummaries.reduce(
    (sum, item) => sum + item.totalCost,
    0
  );
  const activePipelineProfit = inStockSummaries.reduce(
    (sum, item) => sum + item.projectedProfit,
    0
  );
  const budgetCap = Math.trunc(settings.budgetCap);
  const budgetRemaining = Math.max(0, budgetCap - cashTiedUp);
  const budgetUsagePercent =
    budgetCap > 0 ? Math.min(100, Math.round((cashTiedUp / budgetCap) * 100)) : 0;
  const attentionItems = inStockSummaries
    .filter((item) => item.needsAttention)
    .sort(compareAttentionItems);

  const nowMonthKey = toPhtMonthKey(now.toISOString());
  const dealsByCode = new Map<string, Deal>();
  for (const deal of allDeals) {
    dealsByCode.set(deal.dealCode, deal);
  }

  let allTimeNetProfit = 0;
  let thisMonthNetProfit = 0;
  let completedCycleCount = 0;
  let totalCompletedCycleNet = 0;
  let soldTurnSum = 0;
  let soldTurnCount = 0;

  for (const deal of allDeals) {
    if (deal.status === "in_stock") continue;
    const realized = calculateRealizedProfit(deal);
    if (realized !== null) {
      allTimeNetProfit += realized;
      if (deal.closedAt && toPhtMonthKey(deal.closedAt) === nowMonthKey) {
        thisMonthNetProfit += realized;
      }
    }

    if (deal.status === "sold" || deal.status === "refunded") {
      completedCycleCount += 1;
      totalCompletedCycleNet += calculateCompletedCycleNet(deal, dealsByCode);
    }

    if (deal.status === "sold") {
      const turnDays = calculateDealTurnDays(deal);
      if (turnDays !== null) {
        soldTurnSum += turnDays;
        soldTurnCount += 1;
      }
    }
  }

  return {
    activeCount: inStockSummaries.length,
    cashTiedUp,
    activePipelineProfit,
    budgetCap,
    budgetRemaining,
    budgetUsagePercent,
    attentionCount: attentionItems.length,
    attentionItems,
    thisMonthNetProfit,
    allTimeNetProfit,
    completedCycleCount,
    avgNetPerCycle:
      completedCycleCount > 0
        ? Math.round(totalCompletedCycleNet / completedCycleCount)
        : null,
    avgTurnDays:
      soldTurnCount > 0 ? Math.round(soldTurnSum / soldTurnCount) : null,
    monthlyEarnings: calculateMonthlyEarningsSeries(allDeals, now, 6),
  };
}

export function filterInStockSummaries(
  summaries: DealSummary[],
  query: string,
  filter: StockFilter
): DealSummary[] {
  const q = query.trim().toLowerCase();
  return summaries.filter((summary) => {
    if (filter === "aging_3d" && summary.aging.severity === "fresh") {
      return false;
    }
    if (filter === "missing_proof" && summary.missingSetup.length === 0) {
      return false;
    }
    if (!q) return true;

    const { deal } = summary;
    return (
      matchesDealCodeOrPublicAccount(deal.dealCode, q) ||
      deal.currentRank.toLowerCase().includes(q) ||
      deal.peakRank.toLowerCase().includes(q) ||
      deal.highlightNote.toLowerCase().includes(q) ||
      deal.loginUsername.toLowerCase().includes(q) ||
      matchesOwnerChainOrEmail(deal, q)
    );
  });
}

export function sortInStockSummaries(
  summaries: DealSummary[],
  sort: StockSort
): DealSummary[] {
  const copy = [...summaries];
  if (sort === "default") return copy;
  return copy.sort((a, b) => {
    if (sort === "oldest") {
      const daysDiff = b.aging.cashLockedDays - a.aging.cashLockedDays;
      if (daysDiff !== 0) return daysDiff;
      return (
        new Date(a.deal.capitalOriginAt).getTime() -
        new Date(b.deal.capitalOriginAt).getTime()
      );
    }
    if (sort === "projected_net") {
      return b.projectedProfit - a.projectedProfit;
    }
    return b.totalCost - a.totalCost;
  });
}

export function filterClosedDeals(
  deals: ClosedDeal[],
  query: string,
  filter: HistoryFilter,
  period: HistoryPeriodFilter = "all",
  now: Date = new Date()
): ClosedDeal[] {
  const q = query.trim().toLowerCase();
  return deals.filter((deal) => {
    if (filter !== "all" && deal.status !== filter) {
      return false;
    }
    if (!matchesHistoryPeriod(deal, period, now)) {
      return false;
    }
    if (!q) return true;

    return (
      matchesDealCodeOrPublicAccount(deal.dealCode, q) ||
      deal.currentRank.toLowerCase().includes(q) ||
      deal.peakRank.toLowerCase().includes(q) ||
      deal.highlightNote.toLowerCase().includes(q) ||
      deal.loginUsername.toLowerCase().includes(q) ||
      (deal.tradeNote ?? "").toLowerCase().includes(q) ||
      (deal.refundNote ?? "").toLowerCase().includes(q) ||
      matchesOwnerChainOrEmail(deal, q)
    );
  });
}

export function collectBoundEmailSuggestions(deals: Deal[]): string[] {
  const seen = new Set<string>();
  const suggestions: string[] = [];
  for (const deal of deals) {
    const email = deal.boundEmail.trim();
    if (!email) continue;
    const key = email.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      suggestions.push(email);
    }
  }
  return suggestions;
}

export function calculateStorageUsedBytes(deals: Deal[]): number {
  let total = 0;
  for (const deal of deals) {
    for (const file of deal.proofFiles) {
      total += Math.max(0, Math.trunc(file.fileSizeBytes));
    }
  }
  return total;
}

function findTradeBetweenDeals(
  trades: TradeRecord[],
  fromDeal: Deal,
  toDeal: Deal
): TradeRecord | null {
  for (const trade of trades) {
    const hasOut = trade.legs.some(
      (leg) =>
        leg.direction === "out" &&
        (leg.dealId === fromDeal.id || leg.dealCode === fromDeal.dealCode)
    );
    const hasIn = trade.legs.some(
      (leg) =>
        leg.direction === "in" &&
        (leg.dealId === toDeal.id || leg.dealCode === toDeal.dealCode)
    );
    if (hasOut && hasIn) {
      return trade;
    }
  }
  return null;
}

export function resolveCapitalCycleLineage(
  allDeals: Deal[],
  targetDealId: string,
  trades: TradeRecord[] = []
): CapitalCycleLineage {
  const targetDeal = allDeals.find((deal) => deal.id === targetDealId);
  if (!targetDeal) {
    return { hops: [], currentIndex: -1 };
  }

  const dealsByCode = new Map<string, Deal>();
  const childByParentCode = new Map<string, Deal>();
  for (const deal of allDeals) {
    dealsByCode.set(deal.dealCode, deal);
    if (deal.tradedFromCode && !childByParentCode.has(deal.tradedFromCode)) {
      childByParentCode.set(deal.tradedFromCode, deal);
    }
  }

  const visited = new Set<string>([targetDeal.dealCode]);
  const ancestors = walkTradedAncestors(targetDeal, dealsByCode, visited).reverse();

  const descendants: Deal[] = [];
  let nextCode =
    targetDeal.tradedToCode ??
    childByParentCode.get(targetDeal.dealCode)?.dealCode ??
    null;
  while (nextCode && !visited.has(nextCode)) {
    visited.add(nextCode);
    const nextDeal = dealsByCode.get(nextCode);
    if (!nextDeal) break;
    descendants.push(nextDeal);
    nextCode =
      nextDeal.tradedToCode ??
      childByParentCode.get(nextDeal.dealCode)?.dealCode ??
      null;
  }

  const orderedDeals = [...ancestors, targetDeal, ...descendants];
  const currentIndex = ancestors.length;

  const hops: CapitalCycleLineageHop[] = orderedDeals.map((deal, index) => {
    const nextDeal = orderedDeals[index + 1];
    let outgoingTrade: CapitalCycleTradeTransition | null = null;

    if (nextDeal) {
      const matchedTrade = findTradeBetweenDeals(trades, deal, nextDeal);
      outgoingTrade = {
        fromDealCode: deal.dealCode,
        toDealCode: nextDeal.dealCode,
        cashDirection: matchedTrade ? matchedTrade.cashDirection : null,
        cashAmount: matchedTrade ? Math.trunc(matchedTrade.cashAmount) : null,
        tradeFees: matchedTrade
          ? Math.trunc(matchedTrade.tradeMmFee) +
            Math.trunc(matchedTrade.tradeTransferFee)
          : null,
        realizedSurplus: matchedTrade
          ? Math.trunc(matchedTrade.realizedSurplus)
          : Math.trunc(deal.realizedTradeSurplus),
        tradeNote: deal.tradeNote ?? null,
      };
    }

    return {
      deal,
      index,
      isCurrent: index === currentIndex,
      outgoingTrade,
    };
  });

  return { hops, currentIndex };
}
