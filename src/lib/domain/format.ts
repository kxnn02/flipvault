const phpCurrencyFormatter = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  maximumFractionDigits: 0,
});

export function formatPhp(amount: number): string {
  const whole = Math.trunc(amount);
  return phpCurrencyFormatter.format(whole);
}

export function formatSignedPhp(amount: number): string {
  const whole = Math.trunc(amount);
  if (whole > 0) {
    return `+${formatPhp(whole)}`;
  }
  if (whole < 0) {
    return `-${formatPhp(Math.abs(whole))}`;
  }
  return formatPhp(0);
}

export function maskUsername(username: string): string {
  const trimmed = username.trim();
  if (trimmed.length <= 4) {
    return "••••";
  }
  return `${trimmed.slice(0, 2)}••••${trimmed.slice(-2)}`;
}

export function parseWholePhp(raw: string): number {
  const digits = raw.replace(/[^\d]/g, "");
  return digits ? Number.parseInt(digits, 10) : 0;
}

export function sanitizeInt(value: number, min = 0): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.trunc(value));
}

export function formatDealCode(seq: number): string {
  return `FV-${String(seq).padStart(3, "0")}`;
}

export function formatSoldToastMessage(
  dealCode: string,
  realizedProfit: number
): string {
  return `Sold ${dealCode} · ${formatSignedPhp(realizedProfit)} net`;
}

export type WorkspaceUrlTab = "stock" | "overview" | "history" | "settings";

const WORKSPACE_TABS = new Set<WorkspaceUrlTab>([
  "stock",
  "overview",
  "history",
  "settings",
]);

export function parseWorkspaceUrlState(search: string): {
  tab: WorkspaceUrlTab;
  dealId: string | null;
} {
  const params = new URLSearchParams(search);
  const rawTab = params.get("tab") as WorkspaceUrlTab | null;
  const tab: WorkspaceUrlTab =
    rawTab && WORKSPACE_TABS.has(rawTab) ? rawTab : "stock";
  const rawDeal = params.get("deal")?.trim() ?? "";
  return { tab, dealId: rawDeal || null };
}

const WORKSPACE_TAB_TITLES: Record<WorkspaceUrlTab, string> = {
  overview: "Overview",
  stock: "In Stock",
  history: "History",
  settings: "Settings",
};

export function buildWorkspacePageTitle(
  tab: WorkspaceUrlTab,
  dealCode?: string | null
): string {
  const prefix = dealCode?.trim() || WORKSPACE_TAB_TITLES[tab];
  return `${prefix} — FlipVault`;
}

export function buildWorkspaceUrl(
  pathname: string,
  tab: WorkspaceUrlTab,
  dealId: string | null
): string {
  const params = new URLSearchParams();
  if (dealId) {
    params.set("tab", tab);
    params.set("deal", dealId);
  } else if (tab !== "stock") {
    params.set("tab", tab);
  }
  const qs = params.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

export function formatProofRemainingTime(
  expiresAtIso: string,
  now: Date = new Date()
): string {
  const diffMs = new Date(expiresAtIso).getTime() - now.getTime();
  if (!Number.isFinite(diffMs) || diffMs <= 0) {
    return "Expired";
  }
  const hours = Math.floor(diffMs / 3_600_000);
  if (hours < 1) {
    return "<1h left";
  }
  return `Expires in ${hours}h`;
}

export function safeExternalHref(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function assertHttpsUrl(
  rawUrl: string,
  fieldLabel: string,
  options?: { allowEmpty?: boolean }
): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    if (options?.allowEmpty) return "";
    throw new Error(`${fieldLabel} must be a valid https:// URL.`);
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`${fieldLabel} must be a valid https:// URL.`);
  }
  if (parsed.protocol !== "https:" || !parsed.hostname) {
    throw new Error(`${fieldLabel} must be a valid https:// URL.`);
  }
  return trimmed;
}

export type QuickAddInvalidField = "username" | "buyPrice";

export function validateQuickAddForm(input: {
  loginUsername: string;
  buyPrice: string;
  isDuplicateActive: boolean;
  duplicateDealCode?: string;
}): { field: QuickAddInvalidField; error: string } | null {
  const trimmed = input.loginUsername.trim();
  if (!trimmed) {
    return { field: "username", error: "Riot login username is required." };
  }
  if (input.isDuplicateActive) {
    return {
      field: "username",
      error: `Already in stock as ${input.duplicateDealCode ?? "another deal"}. Close it before re-adding.`,
    };
  }
  const buyTrimmed = input.buyPrice.trim();
  if (!buyTrimmed || !/^\d+$/.test(buyTrimmed) || parseWholePhp(buyTrimmed) <= 0) {
    return {
      field: "buyPrice",
      error: "Buy price is required and must be greater than ₱0.",
    };
  }
  return null;
}

export function validateMarkSoldPrice(rawActualSellPrice: string): string | null {
  if (!rawActualSellPrice.trim()) {
    return "Actual sell price is required. Enter 0 explicitly if intentionally sold for ₱0.";
  }
  return null;
}

export type DealDetailsField = "boundEmail" | "driveBackupUrl" | "loginUsername";

export interface DealDetailsErrors {
  boundEmail?: string;
  loginUsername?: string;
  driveBackupUrl?: string;
}

export function validateDealDetailsForm(input: {
  loginUsername: string;
  boundEmail: string;
  driveBackupUrl: string;
}): {
  errors: DealDetailsErrors;
  firstInvalid: DealDetailsField | null;
  validatedDriveUrl: string;
} {
  const errors: DealDetailsErrors = {};

  if (!input.loginUsername.trim()) {
    errors.loginUsername = "Riot login username cannot be empty.";
  }

  const trimmedEmail = input.boundEmail.trim();
  if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    errors.boundEmail = "Enter a valid holding email address.";
  }

  let validatedDriveUrl = "";
  try {
    validatedDriveUrl = assertHttpsUrl(
      input.driveBackupUrl,
      "Consolidated Proofs Link",
      { allowEmpty: true }
    );
  } catch (error) {
    errors.driveBackupUrl =
      error instanceof Error
        ? error.message
        : "Consolidated Proofs Link must be a valid https:// URL.";
  }

  const firstInvalid: DealDetailsField | null = errors.boundEmail
    ? "boundEmail"
    : errors.driveBackupUrl
      ? "driveBackupUrl"
      : errors.loginUsername
        ? "loginUsername"
        : null;

  return { errors, firstInvalid, validatedDriveUrl };
}
