"use client";

import { useEffect, useRef, type MutableRefObject } from "react";
import { AlertTriangle, Check, Info } from "lucide-react";
import type {
  ProofCategory,
  ProofFileRecord,
  SkinBannerVariant,
  UsernameCheckResult,
  VerificationFlags,
} from "@/lib/domain/types";
import {
  PRESIGN_REFRESH_MS,
  resolveProofPreviewMap,
} from "@/lib/repository/workspace-adapter";

export const BANNER_CLASS: Record<SkinBannerVariant, string> = {
  "skin-1": "fv-skin-1",
  "skin-2": "fv-skin-2",
  "skin-3": "fv-skin-3",
};

export const CATEGORY_LABELS: Record<ProofCategory, string> = {
  skin_image: "Skin Showcase",
  wtr_email: "WTR Email",
  receipt: "Receipt",
  prior_mm_gc: "Prior MM GC",
  other: "Other Proof",
};

export function triggerBlobDownload(
  filename: string,
  content: BlobPart,
  mime: string
) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function FlagToggleStrip({
  flags,
  onChange,
}: {
  flags: VerificationFlags;
  onChange: (next: VerificationFlags) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {(
        [
          { key: "wtr", label: "WTR" },
          { key: "receipts", label: "Receipts" },
          { key: "cleanPremier", label: "Clean Premier" },
        ] as const
      ).map(({ key, label }) => {
        const active = flags[key];
        return (
          <button
            key={key}
            type="button"
            aria-pressed={active}
            onClick={() => onChange({ ...flags, [key]: !flags[key] })}
            className="min-h-[44px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 fv-press"
            style={
              active
                ? {
                    backgroundColor: "var(--fv-accent-bg)",
                    color: "var(--fv-accent-fg)",
                  }
                : {
                    backgroundColor: "var(--fv-subtle)",
                    color: "var(--fv-muted)",
                  }
            }
          >
            {active && (
              <Check
                className="w-3.5 h-3.5"
                strokeWidth={1.8}
                aria-hidden="true"
              />
            )}
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function UsernameHistoryBanner({
  username,
  history,
}: {
  username: string;
  history: UsernameCheckResult;
}) {
  if (history.status === "clear") return null;

  if (history.status === "duplicate_active") {
    return (
      <div
        role="alert"
        data-testid="quick-add-duplicate-error"
        className="rounded-xl p-3 text-xs font-semibold flex items-start gap-2"
        style={{
          backgroundColor: "var(--fv-red-soft)",
          color: "var(--fv-red)",
        }}
      >
        <AlertTriangle
          className="w-4 h-4 shrink-0 mt-0.5"
          strokeWidth={1.8}
          aria-hidden="true"
        />
        <span>
          Blocked: {username.trim()} is already In Stock as {history.dealCode}.
        </span>
      </div>
    );
  }

  if (history.status === "prior_refunded") {
    return (
      <div
        role="alert"
        data-testid="quick-add-pullback-warning"
        className="rounded-xl p-3 text-xs font-semibold flex items-start gap-2"
        style={{
          backgroundColor: "var(--fv-red-soft)",
          color: "var(--fv-red)",
        }}
      >
        <AlertTriangle
          className="w-4 h-4 shrink-0 mt-0.5"
          strokeWidth={1.8}
          aria-hidden="true"
        />
        <div>
          <div>Pullback warning: previously Refunded on {history.dealCode}!</div>
          {history.refundNote && (
            <div className="font-medium mt-0.5">{history.refundNote}</div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      data-testid="quick-add-history-notice"
      className="rounded-xl p-3 text-xs font-medium fv-subtle flex items-start gap-2"
    >
      <Info
        className="w-4 h-4 shrink-0 mt-0.5 fv-muted"
        strokeWidth={1.8}
        aria-hidden="true"
      />
      <span>
        Previously {history.priorStatus} as {history.dealCode}. Re-buy allowed.
      </span>
    </div>
  );
}

/**
 * Refreshes presigned S3 proof URLs after returning from >= 12m background idle.
 */
export function useVisibilityPreviewRefresh({
  enabled,
  entries,
  issuedAtRef,
  getPreviewUrl,
  onRefreshed,
}: {
  enabled: boolean;
  entries: ReadonlyArray<{ key: string; proof: ProofFileRecord }>;
  issuedAtRef: MutableRefObject<number>;
  getPreviewUrl: (proof: ProofFileRecord) => Promise<string | null>;
  onRefreshed: (urls: Record<string, string>) => void;
}) {
  const onRefreshedRef = useRef(onRefreshed);
  onRefreshedRef.current = onRefreshed;

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;

    function refreshIfStale() {
      if (Date.now() - issuedAtRef.current < PRESIGN_REFRESH_MS) return;
      const refreshable = entries.filter(
        ({ proof }) => !proof.dataUrl && Boolean(proof.storageKey)
      );
      if (refreshable.length === 0) return;

      void resolveProofPreviewMap(refreshable, getPreviewUrl, {
        forceRefresh: true,
      }).then((urls) => {
        if (!cancelled) {
          issuedAtRef.current = Date.now();
          onRefreshedRef.current(urls);
        }
      });
    }

    refreshIfStale();

    function handleVisibilityChange() {
      if (document.visibilityState === "visible") {
        refreshIfStale();
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [enabled, entries, getPreviewUrl, issuedAtRef]);
}
