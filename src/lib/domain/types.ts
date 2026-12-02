export type DealStatus = "in_stock" | "sold" | "traded" | "refunded";

export type ClosedDealStatus = Exclude<DealStatus, "in_stock">;

export type PriorDealStatus = "in_stock" | "sold" | "traded" | null;

export type StockViewMode = "cards" | "compact";

export type ThemeMode = "light" | "dark";

export type ProofCategory =
  | "skin_image"
  | "wtr_email"
  | "receipt"
  | "prior_mm_gc"
  | "other";

export type SkinBannerVariant = "skin-1" | "skin-2" | "skin-3";

export interface VerificationFlags {
  wtr: boolean;
  receipts: boolean;
  cleanPremier: boolean;
}

export interface OwnerChainEntry {
  id: string;
  position: number;
  ownerName: string;
  fbProfileUrl: string;
  note?: string;
}

export interface ProofFileRecord {
  id: string;
  category: ProofCategory;
  displayName: string;
  mimeType: string;
  fileSizeBytes: number;
}

/**
 * Core FlipVault deal record.
 * Invariant: NEVER stores account passwords (loginUsername only).
 * All Philippine Peso amounts are stored as whole integers (PHP).
 */
export interface Deal {
  id: string;
  dealCode: string;
  loginUsername: string;
  boundEmail: string;
  currentRank: string;
  peakRank: string;
  highlightNote: string;
  bannerVariant: SkinBannerVariant;
  status: DealStatus;
  priorStatus: PriorDealStatus;
  buyPrice: number;
  targetSellPrice: number;
  actualSellPrice: number | null;
  mmFeeBuy: number;
  mmFeeSell: number;
  transferFeeOut: number;
  transferFeeIn: number;
  otherFees: number;
  refundPaidBack: number;
  refundRecovered: number;
  refundTransferFee: number;
  refundNote: string | null;
  tradedFromCode: string | null;
  tradeNote: string | null;
  realizedTradeSurplus: number;
  flags: VerificationFlags;
  ownerChain: OwnerChainEntry[];
  proofFiles: ProofFileRecord[];
  acquiredAt: string;
  capitalOriginAt: string;
  closedAt: string | null;
}

export interface ClosedDeal extends Deal {
  status: ClosedDealStatus;
}

export interface WorkspaceSettings {
  budgetCap: number;
  defaultMmFeeBuy: number;
  defaultTransferFeeOut: number;
  defaultTransferFeeIn: number;
  agingWarnDays: number;
  agingUrgentDays: number;
  nextDealSeq: number;
}

export interface WorkspaceUiPreferences {
  stockViewMode: StockViewMode;
}

export interface WorkspaceSnapshot {
  version: 1;
  settings: WorkspaceSettings;
  preferences: WorkspaceUiPreferences;
  deals: Deal[];
}

export type AgingSeverity = "fresh" | "warn" | "urgent";

export interface AgingInfo {
  heldDays: number;
  cashLockedDays: number;
  severity: AgingSeverity;
  label: string;
}

export interface DealSummary {
  deal: Deal;
  maskedUsername: string;
  totalCost: number;
  sellFees: number;
  projectedProfit: number;
  aging: AgingInfo;
  missingSetup: string[];
  needsAttention: boolean;
}

export interface OverviewMetrics {
  activeCount: number;
  cashTiedUp: number;
  budgetCap: number;
  budgetRemaining: number;
  budgetUsagePercent: number;
  attentionCount: number;
  attentionItems: DealSummary[];
}
