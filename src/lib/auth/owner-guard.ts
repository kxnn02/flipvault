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

export function isValidAuthProxyPath(segments: string[]): boolean {
  if (!Array.isArray(segments) || segments.length === 0) {
    return false;
  }
  return segments.every(
    (segment) =>
      segment.length > 0 &&
      segment !== "." &&
      segment !== ".." &&
      /^[a-zA-Z0-9._-]+$/.test(segment)
  );
}

export function hasAuthCookie(
  cookies: ReadonlyArray<{ name: string }>
): boolean {
  return cookies.some((cookie) =>
    /neon-auth|better-auth|session_token/i.test(cookie.name)
  );
}

export function shouldRedirectOwnerToApp(
  guard: OwnerGuardResult,
  dbConfigured: boolean
): boolean {
  return guard.ok && dbConfigured;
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
