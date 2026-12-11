"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Upload } from "lucide-react";
import {
  calculateProjectedProfit,
  calculateTotalCost,
  checkUsernameHistory,
} from "@/lib/domain/calculations";
import { formatPhp, formatSignedPhp, parseWholePhp } from "@/lib/domain/format";
import {
  validateQuickAddForm,
  type QuickAddInvalidField,
} from "@/lib/domain/form-validation";
import { validateProofUpload } from "@/lib/domain/storage-validation";
import {
  VALORANT_RANKS,
  type Deal,
  type QuickAddDealInput,
  type VerificationFlags,
  type WorkspaceSettings,
} from "@/lib/domain/types";
import { DraggableSheet } from "./DraggableSheet";
import { JargonTooltip } from "./JargonTooltip";
import { FlagToggleStrip, UsernameHistoryBanner } from "./shared";

interface QuickAddSheetProps {
  open: boolean;
  onClose: () => void;
  deals: Deal[];
  settings: WorkspaceSettings;
  guidedHint?: string | null;
  onSubmit: (
    input: Omit<QuickAddDealInput, "initialSkinProof">,
    skinFile?: File | null
  ) => Promise<void>;
}

export function QuickAddSheet({
  open,
  onClose,
  deals,
  settings,
  guidedHint,
  onSubmit,
}: QuickAddSheetProps) {
  const [loginUsername, setLoginUsername] = useState("");
  const [buyPrice, setBuyPrice] = useState("");
  const [targetSellPrice, setTargetSellPrice] = useState("");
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
    wtr: false,
    receipts: false,
    cleanPremier: false,
  });
  const [skinFile, setSkinFile] = useState<File | null>(null);
  const [showMore, setShowMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [invalidField, setInvalidField] = useState<QuickAddInvalidField | null>(
    null
  );
  const [submitting, setSubmitting] = useState(false);
  const usernameInputRef = useRef<HTMLInputElement | null>(null);
  const buyPriceInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setLoginUsername("");
    setBuyPrice("");
    setTargetSellPrice("");
    setMmFeeBuy(String(settings.defaultMmFeeBuy));
    setTransferFeeOut(String(settings.defaultTransferFeeOut));
    setTransferFeeIn(String(settings.defaultTransferFeeIn));
    setCurrentRank("Diamond 2");
    setPeakRank("Ascendant 1");
    setHighlightNote("");
    setFlags({ wtr: false, receipts: false, cleanPremier: false });
    setSkinFile(null);
    setShowMore(false);
    setErrorMsg(null);
    setInvalidField(null);
    setSubmitting(false);
  }, [open, settings]);

  const usernameHistory = checkUsernameHistory(deals, loginUsername);
  const buyNum = parseWholePhp(buyPrice);
  const targetNum = parseWholePhp(targetSellPrice);
  const mmBuyNum = parseWholePhp(mmFeeBuy);
  const outNum = parseWholePhp(transferFeeOut);
  const inNum = parseWholePhp(transferFeeIn);
  const totalFees = mmBuyNum + outNum + inNum;
  const feesMatchDefaults =
    mmFeeBuy === String(settings.defaultMmFeeBuy) &&
    transferFeeOut === String(settings.defaultTransferFeeOut) &&
    transferFeeIn === String(settings.defaultTransferFeeIn);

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
      setInvalidField(null);
      setErrorMsg(validation.error);
      setSkinFile(null);
      return;
    }
    setInvalidField(null);
    setErrorMsg(null);
    setSkinFile(file);
  }

  async function handleFormSubmit(event: React.FormEvent) {
    event.preventDefault();
    const validation = validateQuickAddForm({
      loginUsername,
      buyPrice,
      isDuplicateActive: usernameHistory.status === "duplicate_active",
      duplicateDealCode:
        usernameHistory.status === "duplicate_active"
          ? usernameHistory.dealCode
          : undefined,
    });
    if (validation) {
      setInvalidField(validation.field);
      setErrorMsg(validation.error);
      if (validation.field === "username") {
        usernameInputRef.current?.focus();
      } else {
        buyPriceInputRef.current?.focus();
      }
      return;
    }
    const trimmed = loginUsername.trim();

    setSubmitting(true);
    setInvalidField(null);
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
        error instanceof Error
          ? error.message
          : "Could not save deal. Check your connection and try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const isDirty =
    loginUsername.trim() !== "" ||
    buyPrice !== "" ||
    targetSellPrice !== "" ||
    mmFeeBuy !== String(settings.defaultMmFeeBuy) ||
    transferFeeOut !== String(settings.defaultTransferFeeOut) ||
    transferFeeIn !== String(settings.defaultTransferFeeIn) ||
    currentRank !== "Diamond 2" ||
    peakRank !== "Ascendant 1" ||
    highlightNote.trim() !== "" ||
    flags.wtr ||
    flags.receipts ||
    flags.cleanPremier ||
    skinFile !== null;

  return (
    <DraggableSheet
      open={open}
      onClose={onClose}
      title="Quick Add Deal"
      subtitle="15-second acquisition entry · zero passwords stored"
      testId="quick-add-sheet"
      isDirty={isDirty}
      footer={
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-xs fv-muted fv-tabular">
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
            disabled={submitting}
            className="min-h-[48px] px-6 rounded-full fv-btn-primary text-sm font-bold disabled:opacity-50"
          >
            {submitting ? "Saving…" : "Save deal"}
          </button>
        </div>
      }
    >
      <form
        id="fv-quick-add-form"
        onSubmit={handleFormSubmit}
        noValidate
        className="space-y-4"
      >
        {guidedHint && (
          <div
            data-testid="quick-add-guided-hint"
            className="rounded-xl px-3 py-2.5 text-xs font-medium leading-relaxed"
            style={{
              backgroundColor: "var(--fv-amber-soft)",
              color: "var(--fv-fg)",
            }}
          >
            {guidedHint}
          </div>
        )}

        <div className="space-y-1.5">
          <label
            htmlFor="qa-username"
            className="block text-xs font-semibold fv-muted"
          >
            Riot Login Username (no passwords)
          </label>
          <input
            ref={usernameInputRef}
            id="qa-username"
            type="text"
            required
            aria-invalid={
              usernameHistory.status === "duplicate_active" ||
              invalidField === "username"
                ? "true"
                : undefined
            }
            aria-describedby={
              invalidField === "username" && errorMsg ? "qa-form-error" : undefined
            }
            spellCheck={false}
            autoCapitalize="none"
            autoCorrect="off"
            autoComplete="off"
            value={loginUsername}
            onChange={(e) => {
              setLoginUsername(e.target.value);
              if (invalidField === "username") setInvalidField(null);
              setErrorMsg(null);
            }}
            placeholder="e.g. val_kuro92"
            className="w-full min-h-[44px] px-3.5 rounded-xl fv-subtle text-sm fv-mono font-medium"
          />

          <UsernameHistoryBanner
            username={loginUsername}
            history={usernameHistory}
          />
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
              ref={buyPriceInputRef}
              id="qa-buy-price"
              type="text"
              inputMode="numeric"
              aria-required="true"
              aria-invalid={invalidField === "buyPrice" ? "true" : undefined}
              aria-describedby={
                invalidField === "buyPrice" && errorMsg
                  ? "qa-form-error"
                  : undefined
              }
              value={buyPrice}
              onChange={(e) => {
                setBuyPrice(e.target.value.replace(/[^\d]/g, ""));
                if (invalidField === "buyPrice") setInvalidField(null);
                setErrorMsg(null);
              }}
              placeholder="1000"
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
              placeholder="1500"
              className="w-full min-h-[44px] px-3.5 rounded-xl fv-subtle text-sm font-bold fv-tabular"
            />
          </div>
        </div>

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

        <div className="space-y-1.5">
          <span className="block text-xs font-semibold fv-muted">
            Verification Flags
          </span>
          <FlagToggleStrip flags={flags} onChange={setFlags} showHints />
        </div>

        <div className="pt-1 border-t fv-divider space-y-3">
          <button
            type="button"
            data-testid="quick-add-more-toggle"
            aria-expanded={showMore}
            onClick={() => setShowMore((prev) => !prev)}
            className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl fv-subtle flex items-center justify-between gap-2 text-left text-xs font-semibold fv-press"
          >
            <span className="fv-tabular">
              Fees: {formatPhp(totalFees)}
              {feesMatchDefaults ? " default" : ""} · Peak rank, note & image
            </span>
            <span className="inline-flex items-center gap-1 fv-muted shrink-0">
              <span>{showMore ? "Hide" : "Edit"}</span>
              <ChevronDown
                className={`w-4 h-4 motion-safe:transition-transform ${showMore ? "rotate-180" : ""}`}
                strokeWidth={1.8}
                aria-hidden="true"
              />
            </span>
          </button>

          {showMore && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div className="space-y-1">
                  <div className="flex items-center gap-1">
                    <label
                      htmlFor="qa-mm-buy"
                      className="block text-xs font-semibold fv-muted"
                    >
                      MM Buy (₱)
                    </label>
                    <JargonTooltip term="mm" />
                  </div>
                  <input
                    id="qa-mm-buy"
                    type="text"
                    inputMode="numeric"
                    value={mmFeeBuy}
                    onChange={(e) =>
                      setMmFeeBuy(e.target.value.replace(/[^\d]/g, ""))
                    }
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
                <span className="block text-xs font-semibold fv-muted">
                  Canva Skin Image (optional · untouched PNG/JPG/WebP)
                </span>
                <label
                  htmlFor="qa-skin-image"
                  className="w-full min-h-[44px] px-3.5 rounded-xl fv-subtle text-xs font-semibold inline-flex items-center justify-between gap-2 cursor-pointer fv-press focus-within:ring-2 focus-within:ring-[var(--fv-focus)] focus-within:ring-offset-2"
                >
                  <span className="truncate">
                    {skinFile ? skinFile.name : "Choose skin showcase image…"}
                  </span>
                  <Upload
                    className="w-4 h-4 shrink-0 fv-muted"
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                  <input
                    id="qa-skin-image"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>
          )}
        </div>

        {errorMsg && (
          <div
            id="qa-form-error"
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
