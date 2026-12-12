import type { SavedMiddleman } from "./types";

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

export function extractPublicAccountDigits(dealCode: string): string | null {
  const trimmed = dealCode.trim();
  const match = /^\D*(\d+)$/.exec(trimmed);
  if (!match) return null;
  return match[1].replace(/^0+(?=\d)/, "");
}

export function formatPublicAccountNumber(dealCode: string): string {
  const digits = extractPublicAccountDigits(dealCode);
  return digits !== null ? `Account #${digits}` : dealCode.trim();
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

export function normalizeFbProfileUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(
      /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
    );
    const host = parsed.hostname
      .toLowerCase()
      .replace(/^(www|m)\./, "")
      .replace(/^fb\.com$/, "facebook.com");
    const path = parsed.pathname.toLowerCase().replace(/\/+$/, "");
    if (path.endsWith("/profile.php")) {
      const profileId = parsed.searchParams.get("id")?.trim().toLowerCase();
      if (profileId) {
        return `${host}${path}?id=${profileId}`;
      }
    }
    return `${host}${path}`;
  } catch {
    return trimmed.toLowerCase();
  }
}

function normalizeSavedMiddlemanEntry(raw: unknown): SavedMiddleman {
  const entry =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  const id = typeof entry?.id === "string" ? entry.id.trim() : "";
  if (!id) {
    throw new Error("Middleman ID is required.");
  }
  const name = typeof entry?.name === "string" ? entry.name.trim() : "";
  if (!name) {
    throw new Error("Middleman name is required.");
  }
  const fbProfileUrl = assertHttpsUrl(
    typeof entry?.fbProfileUrl === "string" ? entry.fbProfileUrl : "",
    "Middleman FB profile URL"
  );
  return { id, name, fbProfileUrl };
}

export function normalizeSavedMiddlemen(
  entries: ReadonlyArray<SavedMiddleman>
): SavedMiddleman[] {
  if (!Array.isArray(entries)) {
    throw new Error("Saved middlemen must be a list.");
  }
  const seenIds = new Set<string>();
  return entries.map((entry) => {
    const normalized = normalizeSavedMiddlemanEntry(entry);
    if (seenIds.has(normalized.id)) {
      throw new Error(`Duplicate middleman ID: ${normalized.id}.`);
    }
    seenIds.add(normalized.id);
    return normalized;
  });
}

export function hydrateSavedMiddlemen(
  raw: unknown,
  fallback: ReadonlyArray<SavedMiddleman> = []
): SavedMiddleman[] {
  if (!Array.isArray(raw)) {
    return fallback.map((entry) => ({ ...entry }));
  }
  const hydrated: SavedMiddleman[] = [];
  const seenIds = new Set<string>();
  for (const item of raw) {
    try {
      const normalized = normalizeSavedMiddlemanEntry(item);
      if (seenIds.has(normalized.id)) continue;
      seenIds.add(normalized.id);
      hydrated.push(normalized);
    } catch {
      continue;
    }
  }
  return hydrated;
}
