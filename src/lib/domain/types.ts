export type DealStatus = "in_stock" | "sold" | "traded" | "refunded";

export type ClosedDealStatus = Exclude<DealStatus, "in_stock">;

export type PriorDealStatus = "in_stock" | "sold" | "traded" | null;

export type StockViewMode = "cards" | "compact";

export type StockFilter = "all" | "aging_3d" | "missing_proof";

export type StockSort = "default" | "oldest" | "projected_net" | "buy_cost";

export type HistoryFilter = "all" | "sold" | "traded" | "refunded";

export type HistoryMonthKey = `${number}-${string}`;

export type HistoryPeriodFilter =
  | "all"
  | "this_month"
  | "last_30d"
  | HistoryMonthKey;

export interface HistoryRollup {
  count: number;
  totalRealizedProfit: number;
  soldCount: number;
  tradedCount: number;
  refundedCount: number;
  totalRefundImpact: number;
  totalFees: number;
}

export type ThemeMode = "light" | "dark";

export const VALORANT_RANKS = [
  "Unchecked",
  "Unranked",
  "Iron 1",
  "Iron 2",
  "Iron 3",
  "Bronze 1",
  "Bronze 2",
  "Bronze 3",
  "Silver 1",
  "Silver 2",
  "Silver 3",
  "Gold 1",
  "Gold 2",
  "Gold 3",
  "Platinum 1",
  "Platinum 2",
  "Platinum 3",
  "Diamond 1",
  "Diamond 2",
  "Diamond 3",
  "Ascendant 1",
  "Ascendant 2",
  "Ascendant 3",
  "Immortal 1",
  "Immortal 2",
  "Immortal 3",
  "Radiant",
] as const;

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
  storageKey?: string;
  dataUrl?: string;
  previewUrl?: string;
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
  tradedToCode?: string | null;
  tradeNote: string | null;
  realizedTradeSurplus: number;
  driveBackupUrl?: string;
  acquisitionMmFbUrl: string;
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

export type TradeCashDirection = "straight" | "you_added" | "they_added";

export interface TradeLegRecord {
  id: string;
  tradeId: string;
  dealId: string;
  dealCode: string;
  direction: "out" | "in";
}

export interface TradeRecord {
  id: string;
  cashDirection: TradeCashDirection;
  cashAmount: number;
  tradeMmFee: number;
  tradeTransferFee: number;
  realizedSurplus: number;
  tradedAt: string;
  legs: TradeLegRecord[];
}

export interface CapitalCycleTradeTransition {
  fromDealCode: string;
  toDealCode: string;
  cashDirection: TradeCashDirection | null;
  cashAmount: number | null;
  tradeFees: number | null;
  realizedSurplus: number;
  tradeNote: string | null;
}

export interface CapitalCycleLineageHop {
  deal: Deal;
  index: number;
  isCurrent: boolean;
  outgoingTrade: CapitalCycleTradeTransition | null;
}

export interface CapitalCycleLineage {
  hops: CapitalCycleLineageHop[];
  currentIndex: number;
}

export interface ShareLinkRecord {
  id: string;
  dealId: string;
  token: string;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
}

export interface SavedMiddleman {
  id: string;
  name: string;
  fbProfileUrl: string;
}

export interface WorkspaceSettings {
  budgetCap: number;
  defaultMmFeeBuy: number;
  defaultTransferFeeOut: number;
  defaultTransferFeeIn: number;
  agingWarnDays: number;
  agingUrgentDays: number;
  nextDealSeq: number;
  currentOwnerFbUrl: string;
  savedMiddlemen: SavedMiddleman[];
}

export interface WorkspaceUiPreferences {
  stockViewMode: StockViewMode;
}

export interface WorkspaceSnapshot {
  version: 1;
  settings: WorkspaceSettings;
  preferences: WorkspaceUiPreferences;
  deals: Deal[];
  trades?: TradeRecord[];
  shareLinks?: ShareLinkRecord[];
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

export interface MonthlyEarningsBucket {
  monthKey: HistoryMonthKey;
  shortLabel: string;
  monthName: string;
  netProfit: number;
  closedCashExitCount: number;
}

export interface OverviewMetrics {
  activeCount: number;
  cashTiedUp: number;
  activePipelineProfit: number;
  budgetCap: number;
  budgetRemaining: number;
  budgetUsagePercent: number;
  attentionCount: number;
  attentionItems: DealSummary[];
  thisMonthNetProfit: number;
  allTimeNetProfit: number;
  completedCycleCount: number;
  avgNetPerCycle: number | null;
  avgTurnDays: number | null;
  monthlyEarnings: MonthlyEarningsBucket[];
}

export type UsernameCheckResult =
  | { status: "clear" }
  | { status: "duplicate_active"; dealId: string; dealCode: string }
  | {
      status: "prior_refunded";
      dealId: string;
      dealCode: string;
      refundNote: string | null;
    }
  | {
      status: "prior_closed";
      dealId: string;
      dealCode: string;
      priorStatus: "sold" | "traded";
    };

export interface ProofFileUploadInput {
  category: ProofCategory;
  displayName: string;
  mimeType: string;
  fileSizeBytes: number;
  storageKey?: string;
  dataUrl?: string;
}

export interface QuickAddDealInput {
  loginUsername: string;
  buyPrice: number;
  targetSellPrice: number;
  mmFeeBuy: number;
  transferFeeOut: number;
  transferFeeIn: number;
  currentRank: string;
  peakRank: string;
  highlightNote: string;
  flags: VerificationFlags;
  bannerVariant?: SkinBannerVariant;
  initialSkinProof?: ProofFileUploadInput | null;
}

export interface UpdateDealInput {
  loginUsername?: string;
  boundEmail?: string;
  currentRank?: string;
  peakRank?: string;
  highlightNote?: string;
  buyPrice?: number;
  mmFeeBuy?: number;
  transferFeeOut?: number;
  transferFeeIn?: number;
  targetSellPrice?: number;
  actualSellPrice?: number;
  mmFeeSell?: number;
  otherFees?: number;
  driveBackupUrl?: string;
  acquisitionMmFbUrl?: string;
  flags?: VerificationFlags;
}

export interface MarkSoldInput {
  actualSellPrice: number;
  mmFeeSell: number;
  transferFeeIn: number;
}

export interface RecordTradeInput {
  cashDirection: TradeCashDirection;
  cashAmount: number;
  tradeMmFee: number;
  tradeTransferFee: number;
  incomingUsername: string;
  incomingTargetSellPrice: number;
  incomingCurrentRank: string;
  incomingPeakRank: string;
  incomingHighlightNote: string;
  incomingFlags: VerificationFlags;
  incomingBannerVariant?: SkinBannerVariant;
  incomingSkinProof?: ProofFileUploadInput | null;
}

export interface MarkRefundedInput {
  refundPaidBack: number;
  refundRecovered: number;
  refundTransferFee: number;
  refundNote: string;
}

export interface UpdateRefundInput {
  refundPaidBack: number;
  refundRecovered: number;
  refundTransferFee: number;
  refundNote: string;
}

export type UpdateSettingsInput = Partial<Omit<WorkspaceSettings, "nextDealSeq">>;

export interface PublicProofFile {
  id: string;
  category: ProofCategory;
  displayName: string;
  mimeType: string;
  fileSizeBytes: number;
  url: string;
}

export interface PublicOwnerChainEntry {
  id: string;
  position: number;
  ownerName: string;
  fbProfileUrl: string;
  note?: string;
}

/** Strictly redacted public DTO for /p/[token]. Never includes username, email, pricing, or internal notes. */
export interface PublicProofPayload {
  dealCode: string;
  currentRank: string;
  peakRank: string;
  highlightNote: string;
  bannerVariant: SkinBannerVariant;
  flags: VerificationFlags;
  ownerChain: PublicOwnerChainEntry[];
  proofFiles: PublicProofFile[];
  expiresAt: string;
}
