"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Check, Info, Upload } from "lucide-react";
import {
  calculateProjectedProfit,
  calculateTotalCost,
  checkUsernameHistory,
} from "@/lib/domain/calculations";
import { formatPhp, formatSignedPhp } from "@/lib/domain/format";
import { validateProofUpload } from "@/lib/domain/storage-validation";
import {
  VALORANT_RANKS,
  type Deal,
  type QuickAddDealInput,
  type VerificationFlags,
  type WorkspaceSettings,
} from "@/lib/domain/types";
import { DraggableSheet } from "./DraggableSheet";

interface QuickAddSheetProps {
  open: boolean;
  onClose: () => void;
  deals: Deal[];
  settings: WorkspaceSettings;
  onSubmit: (
    input: Omit<QuickAddDealInput, "initialSkinProof">,
    skinFile?: File | null
  ) => Promise<void>;
}

function parseIntField(raw: string): number {
  const digits = raw.replace(/[^\d]/g, "");
  return digits ? Number.parseInt(digits, 10) : 0;
}

export function QuickAddSheet({
  open,
  onClose,
  deals,
  settings,
  onSubmit,
}: QuickAddSheetProps) {
  const [loginUsername, setLoginUsername] = useState("");
  const [buyPrice, setBuyPrice] = useState("1000");
  const [targetSellPrice, setTargetSellPrice] = useState("1500");
  const [mmFeeBuy, setMmFeeBuy] = useState(String(settings.defaultMmFeeBuy));
  const [transferFeeOut, setTransferFeeOut] = useState(
    String(settings.defaultTransferFeeOut)
  );
  const [transferFeeIn, setTransferFeeIn] = useState(
    String(settings.defaultTransferFeeIn)
  );
  const [currentRank, setCurrentRank] = useState<string>("Diamond 2");
  const [peakRank, setPeakRank] = useState<string>("Ascendant 1");
  const [highlightNote, setHighlightNote] = useState("");
  const [flags, setFlags] = useState<VerificationFlags>({
    wtr: true,
    receipts: true,
    cleanPremier: true,
  });
  const [skinFile, setSkinFile] = useState<File | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoginUsername("");
    setBuyPrice("1000");
    setTargetSellPrice("1500");
    setMmFeeBuy(String(settings.defaultMmFeeBuy));
    setTransferFeeOut(String(settings.defaultTransferFeeOut));
    setTransferFeeIn(String(settings.defaultTransferFeeIn));
    setCurrentRank("Diamond 2");
    setPeakRank("Ascendant 1");
    setHighlightNote("");
    setFlags({ wtr: true, receipts: true, cleanPremier: true });
    setSkinFile(null);
    setErrorMsg(null);
    setSubmitting(false);
  }, [open, settings]);

  const usernameHistory = checkUsernameHistory(deals, loginUsername);
  const buyNum = parseIntField(buyPrice);
  const targetNum = parseIntField(targetSellPrice);
  const mmBuyNum = parseIntField(mmFeeBuy);
  const outNum = parseIntField(transferFeeOut);
  const inNum = parseIntField(transferFeeIn);

  const totalCost = calculateTotalCost({
    buyPrice: buyNum,
    mmFeeBuy: mmBuyNum,
    transferFeeOut: outNum,
    otherFees: 0,
  });
  const projectedProfit = calculateProjectedProfit({
    buyPrice: buyNum,
    mmFeeBuy: mmBuyNum,
    transferFeeOut: outNum,
    otherFees: 0,
    mmFeeSell: 0,
    transferFeeIn: inNum,
    targetSellPrice: targetNum,
  });

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      setSkinFile(null);
      return;
    }
    const validation = validateProofUpload({
      mimeType: file.type,
      fileSizeBytes: file.size,
    });
    if (!validation.ok) {
      setErrorMsg(validation.error);
      setSkinFile(null);
      return;
    }
    setErrorMsg(null);
    setSkinFile(file);
  }

  async function handleFormSubmit(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = loginUsername.trim();
    if (!trimmed) {
      setErrorMsg("Riot login username is required.");
      return;
    }
    if (usernameHistory.status === "duplicate_active") {
      setErrorMsg(
        `Already in stock as ${usernameHistory.dealCode}. Close it before re-adding.`
      );
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      await onSubmit(
        {
          loginUsername: trimmed,
          buyPrice: buyNum,
          targetSellPrice: targetNum,
          mmFeeBuy: mmBuyNum,
          transferFeeOut: outNum,
          transferFeeIn: inNum,
          currentRank,
          peakRank,
          highlightNote: highlightNote.trim(),
          flags,
        },
        skinFile
      );
      onClose();
    } catch (error) {
      setErrorMsg(
        error instanceof Error ? error.message : "Could not save deal."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <DraggableSheet
      open={open}
      onClose={onClose}
      title="Quick Add Deal"
      subtitle="15-second acquisition entry · zero passwords stored"
      testId="quick-add-sheet"
      footer={
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-xs fv-muted">
              Projected net (cost {formatPhp(totalCost)})
            </div>
            <div
              data-testid="quick-add-projected-profit"
              className="text-base font-bold fv-tabular"
              style={{
                color:
                  projectedProfit >= 0 ? "var(--fv-green)" : "var(--fv-red)",
              }}
            >
              {formatSignedPhp(projectedProfit)}
            </div>
          </div>
          <button
            type="submit"
            form="fv-quick-add-form"
            disabled={
              submitting || usernameHistory.status === "duplicate_active"
            }
            className="min-h-[48px] px-6 rounded-full fv-btn-primary text-sm font-bold disabled:opacity-50"
          >
            {submitting ? "Saving…" : "Save Deal"}
          </button>
        </div>
      }
    >
      <form
        id="fv-quick-add-form"
        onSubmit={handleFormSubmit}
        className="space-y-4"
      >
        <div className="space-y-1.5">
          <label
            htmlFor="qa-username"
            className="block text-xs font-semibold fv-muted"
          >
            Riot Login Username (no passwords)
          </label>
          <input
            id="qa-username"
            type="text"
            required
            spellCheck={false}
            autoCapitalize="none"
            autoCorrect="off"
            autoComplete="off"
            value={loginUsername}
            onChange={(e) => {
              setLoginUsername(e.target.value);
              setErrorMsg(null);
            }}
            placeholder="e.g. val_kuro92"
            className="w-full min-h-[44px] px-3.5 rounded-xl fv-subtle text-sm fv-mono font-medium"
          />

          {usernameHistory.status === "duplicate_active" && (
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
                Blocked: {loginUsername.trim()} is already In Stock as{" "}
                {usernameHistory.dealCode}.
              </span>
            </div>
          )}

          {usernameHistory.status === "prior_refunded" && (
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
                <div>
                  Pullback warning: previously Refunded on{" "}
                  {usernameHistory.dealCode}!
                </div>
                {usernameHistory.refundNote && (
                  <div className="font-medium mt-0.5">
                    {usernameHistory.refundNote}
                  </div>
                )}
              </div>
            </div>
          )}

          {usernameHistory.status === "prior_closed" && (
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
                Previously {usernameHistory.priorStatus} as{" "}
                {usernameHistory.dealCode}. Re-buy allowed.
              </span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label
              htmlFor="qa-buy-price"
              className="block text-xs font-semibold fv-muted"
            >
              Buy Price (₱)
            </label>
            <input
              id="qa-buy-price"
              type="text"
              inputMode="numeric"
              value={buyPrice}
              onChange={(e) => setBuyPrice(e.target.value.replace(/[^\d]/g, ""))}
              className="w-full min-h-[44px] px-3.5 rounded-xl fv-subtle text-sm font-bold fv-tabular"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="qa-target-price"
              className="block text-xs font-semibold fv-muted"
            >
              Target Sell (₱)
            </label>
            <input
              id="qa-target-price"
              type="text"
              inputMode="numeric"
              value={targetSellPrice}
              onChange={(e) =>
                setTargetSellPrice(e.target.value.replace(/[^\d]/g, ""))
              }
              className="w-full min-h-[44px] px-3.5 rounded-xl fv-subtle text-sm font-bold fv-tabular"
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="space-y-1">
            <label
              htmlFor="qa-mm-buy"
              className="block text-xs font-semibold fv-muted"
            >
              MM Buy (₱)
            </label>
            <input
              id="qa-mm-buy"
              type="text"
              inputMode="numeric"
              value={mmFeeBuy}
              onChange={(e) => setMmFeeBuy(e.target.value.replace(/[^\d]/g, ""))}
              className="w-full min-h-[44px] px-3 rounded-xl fv-subtle text-sm font-semibold fv-tabular"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="qa-fee-out"
              className="block text-xs font-semibold fv-muted"
            >
              Out Fee (₱)
            </label>
            <input
              id="qa-fee-out"
              type="text"
              inputMode="numeric"
              value={transferFeeOut}
              onChange={(e) =>
                setTransferFeeOut(e.target.value.replace(/[^\d]/g, ""))
              }
              className="w-full min-h-[44px] px-3 rounded-xl fv-subtle text-sm font-semibold fv-tabular"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="qa-fee-in"
              className="block text-xs font-semibold fv-muted"
            >
              In Fee (₱)
            </label>
            <input
              id="qa-fee-in"
              type="text"
              inputMode="numeric"
              value={transferFeeIn}
              onChange={(e) =>
                setTransferFeeIn(e.target.value.replace(/[^\d]/g, ""))
              }
              className="w-full min-h-[44px] px-3 rounded-xl fv-subtle text-sm font-semibold fv-tabular"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label
              htmlFor="qa-current-rank"
              className="block text-xs font-semibold fv-muted"
            >
              Current Rank
            </label>
            <select
              id="qa-current-rank"
              value={currentRank}
              onChange={(e) => setCurrentRank(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl fv-subtle text-sm font-medium"
            >
              {VALORANT_RANKS.map((rank) => (
                <option key={rank} value={rank}>
                  {rank}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="qa-peak-rank"
              className="block text-xs font-semibold fv-muted"
            >
              Peak Rank
            </label>
            <select
              id="qa-peak-rank"
              value={peakRank}
              onChange={(e) => setPeakRank(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl fv-subtle text-sm font-medium"
            >
              {VALORANT_RANKS.map((rank) => (
                <option key={rank} value={rank}>
                  {rank}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-semibold fv-muted">
            Verification Flags
          </span>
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
                  onClick={() =>
                    setFlags((prev) => ({ ...prev, [key]: !prev[key] }))
                  }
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
        </div>

        <div className="space-y-1">
          <label
            htmlFor="qa-highlight"
            className="block text-xs font-semibold fv-muted"
          >
            Highlight Note (optional)
          </label>
          <input
            id="qa-highlight"
            type="text"
            value={highlightNote}
            onChange={(e) => setHighlightNote(e.target.value)}
            placeholder="e.g. Kuronami Vandal, Xenohunter"
            className="w-full min-h-[44px] px-3.5 rounded-xl fv-subtle text-sm"
          />
        </div>

        <div className="space-y-1">
          <label
            htmlFor="qa-skin-image"
            className="block text-xs font-semibold fv-muted"
          >
            Canva Skin Image (optional · untouched PNG/JPG/WebP)
          </label>
          <label
            htmlFor="qa-skin-image"
            className="w-full min-h-[44px] px-3.5 rounded-xl fv-subtle text-xs font-semibold inline-flex items-center justify-between gap-2 cursor-pointer fv-press"
          >
            <span className="truncate">
              {skinFile ? skinFile.name : "Choose skin showcase image…"}
            </span>
            <Upload
              className="w-4 h-4 shrink-0 fv-muted"
              strokeWidth={1.8}
              aria-hidden="true"
            />
          </label>
          <input
            id="qa-skin-image"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleFileChange}
            className="sr-only"
          />
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl p-3 text-xs font-semibold"
            style={{
              backgroundColor: "var(--fv-red-soft)",
              color: "var(--fv-red)",
            }}
          >
            {errorMsg}
          </div>
        )}
      </form>
    </DraggableSheet>
  );
}
