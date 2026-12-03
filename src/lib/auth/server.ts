import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isDatabaseConfigured } from "@/lib/db";
import {
  evaluateOwnerSession,
  hasAuthCookie,
  type AuthSessionLike,
  type OwnerGuardResult,
} from "./owner-guard";

// shortcut: direct Neon Auth Better Auth HTTP calls instead of @neondatabase/auth beta SDK (requires Next >=16 peer); swap to @neondatabase/auth/next/server once upgrading Next to 16.
export function getNeonAuthBaseUrl(): string | null {
  const url = process.env.NEON_AUTH_BASE_URL?.trim();
  return url ? url.replace(/\/+$/, "") : null;
}

export function isNeonAuthConfigured(): boolean {
  return Boolean(getNeonAuthBaseUrl() && process.env.OWNER_EMAIL?.trim());
}

export async function getServerSession(): Promise<AuthSessionLike | null> {
  const baseUrl = getNeonAuthBaseUrl();
  if (!baseUrl) return null;

  const cookieStore = await cookies();
  const allCookies = cookieStore.getAll();
  // Skip upstream auth fetch for unauthenticated visitors without a session cookie.
  if (!hasAuthCookie(allCookies)) return null;

  const cookieHeader = allCookies
    .map((c) => `${c.name}=${c.value}`)
    .join("; ");

  try {
    const response = await fetch(`${baseUrl}/get-session`, {
      method: "GET",
      headers: {
        cookie: cookieHeader,
        accept: "application/json",
      },
      cache: "no-store",
    });

    if (!response.ok) return null;
    const data = (await response.json()) as {
      session?: unknown;
      user?: { email?: string | null; name?: string | null } | null;
      data?: {
        user?: { email?: string | null; name?: string | null } | null;
      } | null;
    };
    const user = data.user ?? data.data?.user ?? null;
    if (!user?.email) return null;
    return { user };
  } catch {
    return null;
  }
}

export async function requireOwnerSession(): Promise<OwnerGuardResult> {
  if (!getNeonAuthBaseUrl() || !process.env.OWNER_EMAIL?.trim()) {
    return { ok: false, reason: "unconfigured" };
  }
  const session = await getServerSession();
  return evaluateOwnerSession(session, process.env.OWNER_EMAIL);
}

export async function redirectIfAuthenticatedOwner(deps?: {
  isDbConfigured?: () => boolean;
  getGuard?: () => Promise<OwnerGuardResult>;
  redirectTo?: (url: string) => void;
}): Promise<void> {
  if (!(deps?.isDbConfigured ?? isDatabaseConfigured)()) return;
  const guard = await (deps?.getGuard ?? requireOwnerSession)();
  if (guard.ok) {
    (deps?.redirectTo ?? redirect)("/app");
  }
}
