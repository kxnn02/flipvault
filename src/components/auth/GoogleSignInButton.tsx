"use client";

import { useState } from "react";
import { LogIn } from "lucide-react";

interface GoogleSignInButtonProps {
  configured: boolean;
}

export function GoogleSignInButton({ configured }: GoogleSignInButtonProps) {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleGoogleSignIn() {
    if (!configured) {
      setErrorMsg(
        "Neon Auth is not configured on this preview. Launch the Demo Sandbox below."
      );
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      // Absolute callbackURL is mandatory for Neon Auth social redirects
      const callbackURL = new URL("/app", window.location.origin).href;
      const response = await fetch("/api/auth/sign-in/social", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          provider: "google",
          callbackURL,
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        url?: string;
        error?: string;
        message?: string;
      } | null;

      if (!response.ok || !payload?.url) {
        setErrorMsg(
          payload?.message ??
            payload?.error ??
            "Could not start Google Sign-In. Check your connection and try again."
        );
        return;
      }

      window.location.assign(payload.url);
    } catch {
      setErrorMsg(
        "Network error starting Google Sign-In. Check your connection and try again."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-2.5">
      <button
        type="button"
        onClick={() => void handleGoogleSignIn()}
        disabled={loading}
        className="w-full min-h-[48px] px-5 rounded-full fv-btn-primary text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60"
      >
        <LogIn className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
        <span>
          {loading ? "Connecting to Google…" : "Continue with Google"}
        </span>
      </button>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl p-3 text-xs font-medium fv-subtle"
        >
          {errorMsg}
        </div>
      )}
    </div>
  );
}
