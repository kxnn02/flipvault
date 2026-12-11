"use client";

import { ArrowLeftRight, ShieldAlert, ShieldCheck, Sparkles, X } from "lucide-react";
import { DEMO_WALKTHROUGH_DISMISSED_STORAGE_KEY } from "@/lib/repository/demo-repository";
import {
  getBrowserLocalStorage,
  type KeyValueStorage,
} from "@/lib/repository/storage-adapter";

export const DEMO_WALKTHROUGH_DISMISSED_KEY =
  DEMO_WALKTHROUGH_DISMISSED_STORAGE_KEY;

export function isDemoWalkthroughDismissed(
  storage: KeyValueStorage = getBrowserLocalStorage()
): boolean {
  return storage.getItem(DEMO_WALKTHROUGH_DISMISSED_KEY) === "1";
}

export function setDemoWalkthroughDismissed(
  dismissed: boolean,
  storage: KeyValueStorage = getBrowserLocalStorage()
): void {
  if (dismissed) {
    storage.setItem(DEMO_WALKTHROUGH_DISMISSED_KEY, "1");
  } else {
    storage.removeItem(DEMO_WALKTHROUGH_DISMISSED_KEY);
  }
}

interface DemoWalkthroughStripProps {
  onTryPrivacyBoundary: () => void;
  onTryTradeCarryover: () => void;
  onTryPriorRefundGuard: () => void;
  onDismiss: () => void;
}

export function DemoWalkthroughStrip({
  onTryPrivacyBoundary,
  onTryTradeCarryover,
  onTryPriorRefundGuard,
  onDismiss,
}: DemoWalkthroughStripProps) {
  return (
    <section
      aria-label="Try FlipVault in 60 seconds"
      data-testid="demo-walkthrough-strip"
      className="rounded-2xl fv-surface p-3.5 sm:p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold shrink-0"
            style={{
              backgroundColor: "var(--fv-accent-bg)",
              color: "var(--fv-accent-fg)",
            }}
          >
            <Sparkles className="w-3.5 h-3.5" strokeWidth={1.9} aria-hidden="true" />
            <span>Try in 60s</span>
          </span>
          <p className="text-xs fv-muted truncate">
            3 engineering flows to inspect in this sandbox
          </p>
        </div>

        <button
          type="button"
          data-testid="demo-walkthrough-dismiss"
          aria-label="Dismiss Try in 60s walkthrough"
          onClick={onDismiss}
          className="min-w-[44px] min-h-[44px] -mr-1.5 -my-1.5 rounded-full inline-flex items-center justify-center fv-muted fv-press"
        >
          <X className="w-4 h-4" strokeWidth={1.9} aria-hidden="true" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <button
          type="button"
          data-testid="walkthrough-privacy-boundary"
          onClick={onTryPrivacyBoundary}
          className="min-h-[44px] rounded-xl fv-subtle px-3 py-2.5 text-left flex items-start gap-2.5 fv-press"
        >
          <ShieldCheck
            className="w-4 h-4 shrink-0 mt-0.5"
            strokeWidth={1.9}
            style={{ color: "var(--fv-green)" }}
            aria-hidden="true"
          />
          <span className="min-w-0">
            <span className="block text-xs font-bold tracking-tight">
              Privacy Boundary
            </span>
            <span className="block text-xs fv-muted mt-0.5 leading-snug">
              Inspect FV-012: compare FB Caption, MM Handover &amp; 24h Link
            </span>
          </span>
        </button>

        <button
          type="button"
          data-testid="walkthrough-trade-carryover"
          onClick={onTryTradeCarryover}
          className="min-h-[44px] rounded-xl fv-subtle px-3 py-2.5 text-left flex items-start gap-2.5 fv-press"
        >
          <ArrowLeftRight
            className="w-4 h-4 shrink-0 mt-0.5"
            strokeWidth={1.9}
            style={{ color: "var(--fv-amber)" }}
            aria-hidden="true"
          />
          <span className="min-w-0">
            <span className="block text-xs font-bold tracking-tight">
              Trade Carryover
            </span>
            <span className="block text-xs fv-muted mt-0.5 leading-snug">
              Inspect Held 2d, locked 6d &amp; FV-008 → FV-012 lineage
            </span>
          </span>
        </button>

        <button
          type="button"
          data-testid="walkthrough-prior-refund"
          onClick={onTryPriorRefundGuard}
          className="min-h-[44px] rounded-xl fv-subtle px-3 py-2.5 text-left flex items-start gap-2.5 fv-press"
        >
          <ShieldAlert
            className="w-4 h-4 shrink-0 mt-0.5"
            strokeWidth={1.9}
            style={{ color: "var(--fv-red)" }}
            aria-hidden="true"
          />
          <span className="min-w-0">
            <span className="block text-xs font-bold tracking-tight">
              Prior-Refund Guard
            </span>
            <span className="block text-xs fv-muted mt-0.5 leading-snug">
              Launch Quick Add &amp; enter <span className="fv-mono">fv004_old</span>
            </span>
          </span>
        </button>
      </div>
    </section>
  );
}
