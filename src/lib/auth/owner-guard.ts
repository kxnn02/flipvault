export interface AuthSessionLike {
  user?: {
    email?: string | null;
    name?: string | null;
  } | null;
}

export type OwnerGuardResult =
  | { ok: true; email: string }
  | {
      ok: false;
      reason: "unconfigured" | "unauthenticated" | "forbidden";
      email?: string;
    };

const ALLOWED_AUTH_PROXY_PATHS = new Set([
  "get-session",
  "sign-in/social",
  "sign-out",
]);

export function isValidAuthProxyPath(segments: string[]): boolean {
  if (!Array.isArray(segments) || segments.length === 0) {
    return false;
  }
  if (segments.length === 2 && segments[0] === "callback") {
    return /^[a-zA-Z0-9_-]+$/.test(segments[1]);
  }
  return ALLOWED_AUTH_PROXY_PATHS.has(segments.join("/"));
}

export function hasAuthCookie(
  cookies: ReadonlyArray<{ name: string }>
): boolean {
  return cookies.some((cookie) =>
    /neon-auth|better-auth|session_token/i.test(cookie.name)
  );
}

export function evaluateOwnerSession(
  session: AuthSessionLike | null | undefined,
  ownerEmail: string | undefined | null
): OwnerGuardResult {
  const allowed = ownerEmail?.trim().toLowerCase();
  if (!allowed) {
    return { ok: false, reason: "unconfigured" };
  }

  const sessionEmail = session?.user?.email?.trim().toLowerCase();
  if (!sessionEmail) {
    return { ok: false, reason: "unauthenticated" };
  }

  if (sessionEmail !== allowed) {
    return { ok: false, reason: "forbidden", email: sessionEmail };
  }

  return { ok: true, email: sessionEmail };
}

export function stripDomainFromSetCookie(headerValue: string): string {
  return headerValue.replace(/;\s*domain=[^;]+/gi, "");
}

export function extractForwardableSetCookies(headers: Headers): string[] {
  const getSetCookie = (
    headers as Headers & { getSetCookie?: () => string[] }
  ).getSetCookie;
  const setCookies =
    typeof getSetCookie === "function"
      ? getSetCookie.call(headers)
      : headers.get("set-cookie")
        ? [headers.get("set-cookie")!]
        : [];
  return setCookies.map(stripDomainFromSetCookie);
}
