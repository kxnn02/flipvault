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
