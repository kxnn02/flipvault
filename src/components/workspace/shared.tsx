"use client";

import { useEffect, useRef, type MutableRefObject, type RefObject } from "react";
import { AlertTriangle, Check, Info } from "lucide-react";
import { DUPLICATE_ACTIVE_RECOVERY_GUIDANCE } from "@/lib/domain/form-validation";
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
import { JargonTooltip, type JargonTerm } from "./JargonTooltip";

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
  showHints = false,
}: {
  flags: VerificationFlags;
  onChange: (next: VerificationFlags) => void;
  showHints?: boolean;
}) {
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {(
          [
            { key: "wtr", label: "WTR", tooltip: "wtr" as JargonTerm, align: "left" as const },
            { key: "receipts", label: "Receipts", tooltip: null, align: "left" as const },
            {
              key: "cleanPremier",
              label: "Clean Premier",
              tooltip: "cleanPremier" as JargonTerm,
              align: "right" as const,
            },
          ] as const
        ).map(({ key, label, tooltip, align }) => {
          const active = flags[key];
          return (
            <div key={key} className="inline-flex items-center gap-0.5">
              <button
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
              {tooltip && <JargonTooltip term={tooltip} align={align} />}
            </div>
          );
        })}
      </div>
      {showHints && (
        <p className="text-xs fv-muted mt-1.5">
          WTR = Welcome to Riot email · Clean Premier = no phone linked
        </p>
      )}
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
          Blocked: {username.trim()} is already In Stock as {history.dealCode}.{" "}
          {DUPLICATE_ACTIVE_RECOVERY_GUIDANCE}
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
          <div>Pullback warning: previously refunded on {history.dealCode}.</div>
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

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  'input:not([disabled]):not([type="hidden"])',
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(", ");

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
  ).filter((el) => {
    if (
      el.getAttribute("aria-hidden") === "true" ||
      el.closest('[aria-hidden="true"]')
    ) {
      return false;
    }
    const style = window.getComputedStyle(el);
    return style.display !== "none" && style.visibility !== "hidden";
  });
}

let activeDialogCount = 0;
let prevBodyOverflow = "";

function setWorkspaceShellInert(inert: boolean) {
  const shell = document.getElementById("workspace-shell");
  if (shell) {
    shell.inert = inert;
  }
}

/**
 * Locks body scroll, marks the background workspace shell inert, moves focus
 * into an open dialog, traps Tab navigation, handles Escape dismissal, and
 * restores focus to the triggering element on close.
 */
export function useDialogFocus(
  open: boolean,
  containerRef: RefObject<HTMLElement | null>,
  onEscape: () => void
) {
  const onEscapeRef = useRef(onEscape);
  onEscapeRef.current = onEscape;

  useEffect(() => {
    if (!open) return;

    const previouslyFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    if (activeDialogCount === 0) {
      prevBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      setWorkspaceShellInert(true);
    }
    activeDialogCount += 1;

    const container = containerRef.current;
    if (container) {
      const focusables = getFocusableElements(container);
      (focusables[0] ?? container).focus({ preventScroll: true });
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onEscapeRef.current();
        return;
      }

      if (event.key !== "Tab") return;
      const activeContainer = containerRef.current;
      if (!activeContainer) return;

      const focusables = getFocusableElements(activeContainer);
      if (focusables.length === 0) {
        event.preventDefault();
        activeContainer.focus({ preventScroll: true });
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const current = document.activeElement;

      if (event.shiftKey) {
        if (current === first || !activeContainer.contains(current)) {
          event.preventDefault();
          last.focus();
        }
      } else if (current === last || !activeContainer.contains(current)) {
        event.preventDefault();
        first.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      activeDialogCount = Math.max(0, activeDialogCount - 1);
      if (activeDialogCount === 0) {
        document.body.style.overflow = prevBodyOverflow;
        setWorkspaceShellInert(false);
      }
      window.removeEventListener("keydown", handleKeyDown);
      if (previouslyFocused && previouslyFocused.isConnected) {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
  }, [open, containerRef]);
}
