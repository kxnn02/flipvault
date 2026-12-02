import type {
  AgingInfo,
  AgingSeverity,
  Deal,
  DealSummary,
  OverviewMetrics,
  WorkspaceSettings,
} from "./types";
import { maskUsername } from "./format";

const MS_PER_DAY = 86_400_000;

export function calculateTotalCost(deal: Pick<Deal, "buyPrice" | "mmFeeBuy" | "transferFeeOut" | "otherFees">): number {
  return (
    Math.trunc(deal.buyPrice) +
    Math.trunc(deal.mmFeeBuy) +
    Math.trunc(deal.transferFeeOut) +
    Math.trunc(deal.otherFees)
  );
}

export function calculateSellFees(deal: Pick<Deal, "mmFeeSell" | "transferFeeIn">): number {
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
    return deal.realizedTradeSurplus > 0 ? Math.trunc(deal.realizedTradeSurplus) : null;
  }

  if (deal.status === "refunded") {
    const saleInflow =
      deal.priorStatus === "sold" && deal.actualSellPrice !== null
        ? Math.trunc(deal.actualSellPrice) - sellFees
        : 0;
    return (
      saleInflow +
      Math.trunc(deal.refundRecovered) -
      (totalCost + Math.trunc(deal.refundPaidBack) + Math.trunc(deal.refundTransferFee))
    );
  }

  return null;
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
  deal: Pick<Deal, "boundEmail" | "ownerChain" | "proofFiles" | "flags">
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
  if (deal.flags.wtr && !deal.proofFiles.some((file) => file.category === "wtr_email")) {
    missing.push("WTR proof");
  }
  if (!deal.proofFiles.some((file) => file.category === "prior_mm_gc")) {
    missing.push("MM GC proof");
  }

  return missing;
}

export function summarizeDeal(
  deal: Deal,
  now: Date,
  settings: WorkspaceSettings
): DealSummary {
  return {
    deal,
    maskedUsername: maskUsername(deal.loginUsername),
    totalCost: calculateTotalCost(deal),
    sellFees: calculateSellFees(deal),
    projectedProfit: calculateProjectedProfit(deal),
    aging: calculateAging(deal, now, settings),
    missingSetup: calculateMissingSetup(deal),
  };
}

export function calculateOverviewMetrics(
  inStockSummaries: DealSummary[],
  settings: WorkspaceSettings
): OverviewMetrics {
  const cashTiedUp = inStockSummaries.reduce(
    (sum, item) => sum + item.totalCost,
    0
  );
  const budgetCap = Math.trunc(settings.budgetCap);
  const budgetRemaining = Math.max(0, budgetCap - cashTiedUp);
  const budgetUsagePercent =
    budgetCap > 0 ? Math.min(100, Math.round((cashTiedUp / budgetCap) * 100)) : 0;
  const attentionCount = inStockSummaries.filter(
    (item) => item.aging.severity !== "fresh" || item.missingSetup.length > 0
  ).length;

  return {
    activeCount: inStockSummaries.length,
    cashTiedUp,
    budgetCap,
    budgetRemaining,
    budgetUsagePercent,
    attentionCount,
  };
}
