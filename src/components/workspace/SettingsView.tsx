"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Download, LogOut, RotateCcw, Save } from "lucide-react";
import { assertHttpsUrl, parseWholePhp } from "@/lib/domain/format";
import {
  formatBytes,
  STORAGE_QUOTA_BYTES,
} from "@/lib/domain/storage-validation";
import { buildWorkspaceCsv, buildWorkspaceJson } from "@/lib/domain/templates";
import type {
  UpdateSettingsInput,
  WorkspaceSnapshot,
} from "@/lib/domain/types";
import { type ToastTone } from "@/components/shell/AppShell";
import { triggerBlobDownload } from "./shared";

interface SettingsViewProps {
  mode: "demo" | "live";
  snapshot: WorkspaceSnapshot;
  storageUsedBytes: number;
  onSaveSettings: (patch: UpdateSettingsInput) => Promise<void>;
  onNotify: (message: string, haptic?: boolean, tone?: ToastTone) => void;
  onResetDemo?: () => Promise<void>;
  onSignOut?: () => Promise<void>;
}

export function SettingsView({
  mode,
  snapshot,
  storageUsedBytes,
  onSaveSettings,
  onNotify,
  onResetDemo,
  onSignOut,
}: SettingsViewProps) {
  const { settings } = snapshot;
  const [budgetCap, setBudgetCap] = useState(String(settings.budgetCap));
  const [defaultMmFeeBuy, setDefaultMmFeeBuy] = useState(
    String(settings.defaultMmFeeBuy)
  );
  const [defaultTransferFeeOut, setDefaultTransferFeeOut] = useState(
    String(settings.defaultTransferFeeOut)
  );
  const [defaultTransferFeeIn, setDefaultTransferFeeIn] = useState(
    String(settings.defaultTransferFeeIn)
  );
  const [agingWarnDays, setAgingWarnDays] = useState(
    String(settings.agingWarnDays)
  );
  const [agingUrgentDays, setAgingUrgentDays] = useState(
    String(settings.agingUrgentDays)
  );
  const [currentOwnerFbUrl, setCurrentOwnerFbUrl] = useState(
    settings.currentOwnerFbUrl
  );
  const [currentOwnerFbUrlError, setCurrentOwnerFbUrlError] = useState<
    string | null
  >(null);
  const [saving, setSaving] = useState(false);
  const [confirmingReset, setConfirmingReset] = useState(false);

  useEffect(() => {
    setBudgetCap(String(settings.budgetCap));
    setDefaultMmFeeBuy(String(settings.defaultMmFeeBuy));
    setDefaultTransferFeeOut(String(settings.defaultTransferFeeOut));
    setDefaultTransferFeeIn(String(settings.defaultTransferFeeIn));
    setAgingWarnDays(String(settings.agingWarnDays));
    setAgingUrgentDays(String(settings.agingUrgentDays));
    setCurrentOwnerFbUrl(settings.currentOwnerFbUrl);
    setCurrentOwnerFbUrlError(null);
  }, [settings]);

  const storagePercent = Math.min(
    100,
    Math.max(
      storageUsedBytes > 0 ? 1 : 0,
      Math.round((storageUsedBytes / STORAGE_QUOTA_BYTES) * 100)
    )
  );

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    let validatedCurrentOwnerFbUrl = "";
    try {
      validatedCurrentOwnerFbUrl = assertHttpsUrl(
        currentOwnerFbUrl,
        "Current Owner FB URL",
        { allowEmpty: true }
      );
      setCurrentOwnerFbUrlError(null);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Current Owner FB URL must be a valid https:// URL.";
      setCurrentOwnerFbUrlError(message);
      return;
    }

    setSaving(true);
    try {
      const warn = Math.max(1, parseWholePhp(agingWarnDays));
      const urgent = Math.max(warn, parseWholePhp(agingUrgentDays));
      await onSaveSettings({
        budgetCap: parseWholePhp(budgetCap),
        defaultMmFeeBuy: parseWholePhp(defaultMmFeeBuy),
        defaultTransferFeeOut: parseWholePhp(defaultTransferFeeOut),
        defaultTransferFeeIn: parseWholePhp(defaultTransferFeeIn),
        agingWarnDays: warn,
        agingUrgentDays: urgent,
        currentOwnerFbUrl: validatedCurrentOwnerFbUrl,
      });
      onNotify("Settings saved", true);
    } catch (error) {
      onNotify(
        error instanceof Error
          ? error.message
          : "Could not save settings. Check your connection and try again.",
        false,
        "error"
      );
    } finally {
      setSaving(false);
    }
  }

  function handleExportJson() {
    const content = buildWorkspaceJson(snapshot, new Date());
    triggerBlobDownload("flipvault-backup.json", content, "application/json");
    onNotify("Exported JSON backup", true);
  }

  function handleExportCsv() {
    const content = buildWorkspaceCsv(snapshot.deals);
    triggerBlobDownload("flipvault-deals.csv", content, "text/csv;charset=utf-8");
    onNotify("Exported CSV ledger", true);
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="fv-h1 font-bold">Settings</h1>
        <p className="text-xs fv-muted mt-1">
          {mode === "demo"
            ? "Editable demo defaults, storage meter, and backup exports."
            : "Live workspace defaults, Neon S3 quota, and data exports."}
        </p>
      </div>

      {/* Editable Defaults */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl fv-surface p-4 sm:p-5 space-y-4"
      >
        <h2 className="text-sm font-bold tracking-tight">
          Fees, Capital & Aging Thresholds
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label
              htmlFor="set-budget-cap"
              className="block text-xs font-semibold fv-muted"
            >
              Budget Cap (₱)
            </label>
            <input
              id="set-budget-cap"
              type="text"
              inputMode="numeric"
              value={budgetCap}
              onChange={(e) => setBudgetCap(e.target.value.replace(/[^\d]/g, ""))}
              className="w-full min-h-[44px] px-3.5 rounded-xl fv-subtle text-sm font-bold fv-tabular"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="set-mm-buy"
              className="block text-xs font-semibold fv-muted"
            >
              Default Buy MM Fee (₱)
            </label>
            <input
              id="set-mm-buy"
              type="text"
              inputMode="numeric"
              value={defaultMmFeeBuy}
              onChange={(e) =>
                setDefaultMmFeeBuy(e.target.value.replace(/[^\d]/g, ""))
              }
              className="w-full min-h-[44px] px-3.5 rounded-xl fv-subtle text-sm font-semibold fv-tabular"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="set-out-fee"
              className="block text-xs font-semibold fv-muted"
            >
              Outgoing Transfer Fee (₱)
            </label>
            <input
              id="set-out-fee"
              type="text"
              inputMode="numeric"
              value={defaultTransferFeeOut}
              onChange={(e) =>
                setDefaultTransferFeeOut(e.target.value.replace(/[^\d]/g, ""))
              }
              className="w-full min-h-[44px] px-3.5 rounded-xl fv-subtle text-sm font-semibold fv-tabular"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="set-in-fee"
              className="block text-xs font-semibold fv-muted"
            >
              Incoming Transfer Fee (₱)
            </label>
            <input
              id="set-in-fee"
              type="text"
              inputMode="numeric"
              value={defaultTransferFeeIn}
              onChange={(e) =>
                setDefaultTransferFeeIn(e.target.value.replace(/[^\d]/g, ""))
              }
              className="w-full min-h-[44px] px-3.5 rounded-xl fv-subtle text-sm font-semibold fv-tabular"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="set-warn-days"
              className="block text-xs font-semibold fv-muted"
            >
              Aging Warning (days)
            </label>
            <input
              id="set-warn-days"
              type="text"
              inputMode="numeric"
              value={agingWarnDays}
              onChange={(e) =>
                setAgingWarnDays(e.target.value.replace(/[^\d]/g, ""))
              }
              className="w-full min-h-[44px] px-3.5 rounded-xl fv-subtle text-sm font-semibold fv-tabular"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="set-urgent-days"
              className="block text-xs font-semibold fv-muted"
            >
              Aging Urgent (days)
            </label>
            <input
              id="set-urgent-days"
              type="text"
              inputMode="numeric"
              value={agingUrgentDays}
              onChange={(e) =>
                setAgingUrgentDays(e.target.value.replace(/[^\d]/g, ""))
              }
              className="w-full min-h-[44px] px-3.5 rounded-xl fv-subtle text-sm font-semibold fv-tabular"
            />
          </div>

          <div className="space-y-1 sm:col-span-2">
            <label
              htmlFor="set-current-owner-fb-url"
              className="block text-xs font-semibold fv-muted"
            >
              Current Owner FB URL
            </label>
            <input
              id="set-current-owner-fb-url"
              type="text"
              inputMode="url"
              autoComplete="url"
              placeholder="https://www.facebook.com/your.profile"
              value={currentOwnerFbUrl}
              onChange={(e) => {
                setCurrentOwnerFbUrl(e.target.value);
                if (currentOwnerFbUrlError) {
                  setCurrentOwnerFbUrlError(null);
                }
              }}
              aria-invalid={Boolean(currentOwnerFbUrlError)}
              aria-describedby={
                currentOwnerFbUrlError
                  ? "set-current-owner-fb-url-error set-current-owner-fb-url-hint"
                  : "set-current-owner-fb-url-hint"
              }
              className="w-full min-h-[44px] px-3.5 rounded-xl fv-subtle text-sm font-medium"
            />
            {currentOwnerFbUrlError && (
              <p
                id="set-current-owner-fb-url-error"
                role="alert"
                className="text-xs font-semibold"
                style={{ color: "var(--fv-red)" }}
              >
                {currentOwnerFbUrlError}
              </p>
            )}
            <p
              id="set-current-owner-fb-url-hint"
              className="text-xs fv-muted"
            >
              Auto-appended as (current) in MM text handover. Leave blank to
              omit.
            </p>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] px-5 rounded-full fv-btn-primary text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Save className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
            <span>{saving ? "Saving…" : "Save settings"}</span>
          </button>
        </div>
      </form>

      {/* Storage Usage Meter */}
      <section className="rounded-2xl fv-surface p-4 sm:p-5 space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <h2 className="font-bold text-sm">Proof Storage Meter</h2>
          <span data-testid="settings-storage-meter" className="fv-tabular font-semibold">
            {formatBytes(storageUsedBytes)} / 5 GB
          </span>
        </div>
        <div
          role="progressbar"
          aria-label="Proof storage usage"
          aria-valuenow={storagePercent}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-2 rounded-full overflow-hidden fv-subtle"
        >
          <div
            className="h-full rounded-full"
            style={{
              width: `${storagePercent}%`,
              backgroundColor: "var(--fv-green)",
            }}
          />
        </div>
        <p className="text-xs fv-muted">
          Untouched Canva PNGs, receipts, WTR emails, and MM GC proofs. Deleting
          files frees quota immediately.
        </p>
      </section>

      {/* Backups */}
      <section className="rounded-2xl fv-surface p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-bold">Data Portability & Backups</h2>
          <p className="text-xs fv-muted mt-0.5">
            Download a complete JSON backup or spreadsheet-ready CSV deal ledger.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExportJson}
            className="min-h-[44px] px-4 rounded-full fv-btn-secondary text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
            <span>Export JSON</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="min-h-[44px] px-4 rounded-full fv-btn-secondary text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        </div>
      </section>

      {onResetDemo && (
        <section className="rounded-2xl fv-surface p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-bold">Demo Sandbox</h2>
            <p className="text-xs fv-muted mt-0.5">
              Restore seeded Figma specimen deals or return to the entry screen.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {confirmingReset ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmingReset(false);
                    void onResetDemo();
                  }}
                  className="min-h-[44px] px-4 rounded-full text-xs font-bold fv-press"
                  style={{
                    backgroundColor: "var(--fv-red-soft)",
                    color: "var(--fv-red)",
                  }}
                >
                  Confirm reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingReset(false)}
                  className="min-h-[44px] px-3.5 rounded-full fv-btn-secondary text-xs font-semibold fv-press"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmingReset(true)}
                className="min-h-[44px] px-4 rounded-full fv-btn-secondary text-xs font-semibold inline-flex items-center gap-1.5 fv-press"
              >
                <RotateCcw className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
                <span>Reset demo</span>
              </button>
            )}
            <Link
              href="/"
              className="min-h-[44px] px-4 rounded-full fv-btn-secondary text-xs font-semibold inline-flex items-center"
            >
              Exit demo
            </Link>
          </div>
        </section>
      )}

      {onSignOut && (
        <section className="rounded-2xl fv-surface p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-bold">Owner Session</h2>
            <p className="text-xs fv-muted mt-0.5">
              Sign out of your live FlipVault workspace.
            </p>
          </div>
          <button
            type="button"
            onClick={async () => {
              try {
                await onSignOut();
              } catch (error) {
                onNotify(
                  error instanceof Error
                    ? error.message
                    : "Could not sign out. Check your connection and try again.",
                  false,
                  "error"
                );
              }
            }}
            className="min-h-[44px] px-4 rounded-full fv-btn-secondary text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <LogOut className="w-4 h-4" strokeWidth={1.8} aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </section>
      )}
    </div>
  );
}
