"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Upload } from "lucide-react";
import {
  calculateTotalCost,
  calculateTradeCarryover,
  checkUsernameHistory,
} from "@/lib/domain/calculations";
import { formatPhp, formatSignedPhp, parseWholePhp } from "@/lib/domain/format";
import { validateRecordTradeUsername } from "@/lib/domain/form-validation";
import { validateProofUpload } from "@/lib/domain/storage-validation";
import {
  VALORANT_RANKS,
  type Deal,
  type RecordTradeInput,
  type TradeCashDirection,
  type VerificationFlags,
  type WorkspaceSettings,
} from "@/lib/domain/types";
import { DraggableSheet, useRetainedValue } from "./DraggableSheet";
import { FlagToggleStrip, UsernameHistoryBanner } from "./shared";

interface RecordTradeSheetProps {
  outgoingDeal: Deal | null;
  deals: Deal[];
  settings: WorkspaceSettings;
  onClose: () => void;
  onSubmit: (
    outgoingDealId: string,
    input: Omit<RecordTradeInput, "incomingSkinProof">,
    incomingSkinFile?: File | null
  ) => Promise<void>;
}

export function RecordTradeSheet({
  outgoingDeal,
  deals,
  settings,
  onClose,
  onSubmit,
}: RecordTradeSheetProps) {
  const [cashDirection, setCashDirection] =
    useState<TradeCashDirection>("straight");
  const [cashAmount, setCashAmount] = useState("0");
  const [tradeMmFee, setTradeMmFee] = useState(String(settings.defaultMmFeeBuy));
  const [tradeTransferFee, setTradeTransferFee] = useState(
    String(settings.defaultTransferFeeOut)
  );
  const [incomingUsername, setIncomingUsername] = useState("");
  const [incomingTargetSellPrice, setIncomingTargetSellPrice] =
    useState("1800");
  const [incomingCurrentRank, setIncomingCurrentRank] =
    useState<string>("Ascendant 1");
  const [incomingPeakRank, setIncomingPeakRank] =
    useState<string>("Immortal 1");
  const [incomingHighlightNote, setIncomingHighlightNote] = useState("");
  const [incomingFlags, setIncomingFlags] = useState<VerificationFlags>({
    wtr: false,
    receipts: false,
    cleanPremier: false,
  });
  const [skinFile, setSkinFile] = useState<File | null>(null);
  const [showMore, setShowMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const incomingUsernameInputRef = useRef<HTMLInputElement | null>(null);
  const [activeDeal, handleExitComplete] = useRetainedValue(outgoingDeal);

  useEffect(() => {
    if (!outgoingDeal) return;
    setCashDirection("straight");
    setCashAmount("0");
    setTradeMmFee(String(settings.defaultMmFeeBuy));
    setTradeTransferFee(String(settings.defaultTransferFeeOut));
    setIncomingUsername("");
    setIncomingTargetSellPrice(String(outgoingDeal.targetSellPrice));
    setIncomingCurrentRank("Ascendant 1");
    setIncomingPeakRank("Immortal 1");
    setIncomingHighlightNote("");
    setIncomingFlags({ wtr: false, receipts: false, cleanPremier: false });
    setSkinFile(null);
    setShowMore(false);
    setErrorMsg(null);
    setSubmitting(false);
  }, [outgoingDeal, settings]);

  if (!activeDeal) return null;

  const outgoingTotalCost = calculateTotalCost(activeDeal);
  const cashNum = cashDirection === "straight" ? 0 : parseWholePhp(cashAmount);
  const mmNum = parseWholePhp(tradeMmFee);
  const txNum = parseWholePhp(tradeTransferFee);
  const totalTradeFees = mmNum + txNum;
  const feesMatchDefaults =
    tradeMmFee === String(settings.defaultMmFeeBuy) &&
    tradeTransferFee === String(settings.defaultTransferFeeOut);
  const carryover = calculateTradeCarryover(
    outgoingTotalCost,
    cashDirection,
    cashNum,
    mmNum,
    txNum
  );
  const usernameHistory = checkUsernameHistory(deals, incomingUsername);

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

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!outgoingDeal || !activeDeal) return;
    const trimmed = incomingUsername.trim();
    const usernameError = validateRecordTradeUsername({
      incomingUsername,
      isDuplicateActive: usernameHistory.status === "duplicate_active",
      duplicateDealCode:
        usernameHistory.status === "duplicate_active"
          ? usernameHistory.dealCode
          : undefined,
    });
    if (usernameError) {
      setErrorMsg(usernameError);
      incomingUsernameInputRef.current?.focus();
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await onSubmit(
        outgoingDeal.id,
        {
          cashDirection,
          cashAmount: cashNum,
          tradeMmFee: mmNum,
          tradeTransferFee: txNum,
          incomingUsername: trimmed,
          incomingTargetSellPrice: parseWholePhp(incomingTargetSellPrice),
          incomingCurrentRank,
          incomingPeakRank,
          incomingHighlightNote: incomingHighlightNote.trim(),
          incomingFlags,
        },
        skinFile
      );
      onClose();
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : "Could not record trade. Check your connection and try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const isDirty =
    cashDirection !== "straight" ||
    cashAmount !== "0" ||
    tradeMmFee !== String(settings.defaultMmFeeBuy) ||
    tradeTransferFee !== String(settings.defaultTransferFeeOut) ||
    incomingUsername.trim() !== "" ||
    incomingTargetSellPrice !== String(activeDeal.targetSellPrice) ||
    incomingCurrentRank !== "Ascendant 1" ||
    incomingPeakRank !== "Immortal 1" ||
    incomingHighlightNote.trim() !== "" ||
    incomingFlags.wtr ||
    incomingFlags.receipts ||
    incomingFlags.cleanPremier ||
    skinFile !== null;

  return (
    <DraggableSheet
      open={Boolean(outgoingDeal)}
      onClose={onClose}
      onExitComplete={handleExitComplete}
      title={`Record Trade (${activeDeal.dealCode})`}
      subtitle={`Outgoing cost: ${formatPhp(outgoingTotalCost)} · capital start date carries over`}
      testId="record-trade-sheet"
      isDirty={isDirty}
      footer={
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-xs fv-muted">Carried-over cost basis</div>
            <div className="flex items-center gap-2">
              <span
                data-testid="trade-carried-basis"
                className="text-base font-bold fv-tabular"
              >
                {formatPhp(carryover.incomingBuyPrice)}
              </span>
              {carryover.realizedTradeSurplus > 0 && (
                <span
                  data-testid="trade-surplus-preview"
                  className="text-xs font-bold fv-tabular"
                  style={{ color: "var(--fv-green)" }}
                >
                  ({formatSignedPhp(carryover.realizedTradeSurplus)} surplus)
                </span>
              )}
            </div>
          </div>
          <button
            type="submit"
            form="fv-record-trade-form"
            disabled={submitting}
            className="min-h-[48px] px-5 rounded-full fv-btn-primary text-sm font-bold disabled:opacity-50"
          >
            {submitting ? "Trading…" : "Confirm trade"}
          </button>
        </div>
      }
    >
      <form
        id="fv-record-trade-form"
        onSubmit={handleSubmit}
        className="space-y-4"
      >
        <div className="space-y-1.5">
          <span className="block text-xs font-semibold fv-muted">
            Cash Direction
          </span>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: "straight", label: "Straight ₱0" },
                { id: "you_added", label: "You added" },
                { id: "they_added", label: "They added" },
              ] as const
            ).map((option) => {
              const active = cashDirection === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCashDirection(option.id)}
                  className="min-h-[44px] px-2 rounded-xl text-xs font-semibold fv-press"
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
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        {cashDirection !== "straight" && (
          <div className="space-y-1">
            <label
              htmlFor="rt-cash-amount"
              className="block text-xs font-semibold fv-muted"
            >
              Cash (₱)
            </label>
            <input
              id="rt-cash-amount"
              type="text"
              inputMode="numeric"
              value={cashAmount}
              onChange={(e) =>
                setCashAmount(e.target.value.replace(/[^\d]/g, ""))
              }
              className="w-full min-h-[44px] px-3.5 rounded-xl fv-subtle text-sm font-bold fv-tabular"
            />
          </div>
        )}

        <div className="pt-2 border-t fv-divider space-y-3">
          <div className="text-xs font-bold tracking-tight">
            Incoming Account Essentials
          </div>

          <div className="space-y-1">
            <label
              htmlFor="rt-incoming-username"
              className="block text-xs font-semibold fv-muted"
            >
              Incoming Riot Username
            </label>
            <input
              ref={incomingUsernameInputRef}
              id="rt-incoming-username"
              type="text"
              required
              aria-invalid={
                usernameHistory.status === "duplicate_active" || undefined
              }
              spellCheck={false}
              autoComplete="off"
              value={incomingUsername}
              onChange={(e) => {
                setIncomingUsername(e.target.value);
                setErrorMsg(null);
              }}
              placeholder="e.g. incoming_val88"
              className="w-full min-h-[44px] px-3.5 rounded-xl fv-subtle text-sm fv-mono font-medium"
            />

            <UsernameHistoryBanner
              username={incomingUsername}
              history={usernameHistory}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label
                htmlFor="rt-target-sell"
                className="block text-xs font-semibold fv-muted"
              >
                Target Sell (₱)
              </label>
              <input
                id="rt-target-sell"
                type="text"
                inputMode="numeric"
                value={incomingTargetSellPrice}
                onChange={(e) =>
                  setIncomingTargetSellPrice(
                    e.target.value.replace(/[^\d]/g, "")
                  )
                }
                className="w-full min-h-[44px] px-3 rounded-xl fv-subtle text-sm font-bold fv-tabular"
              />
            </div>
            <div className="space-y-1">
              <label
                htmlFor="rt-curr-rank"
                className="block text-xs font-semibold fv-muted"
              >
                Current Rank
              </label>
              <select
                id="rt-curr-rank"
                value={incomingCurrentRank}
                onChange={(e) => setIncomingCurrentRank(e.target.value)}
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
              Incoming Verification Flags
            </span>
            <FlagToggleStrip
              flags={incomingFlags}
              onChange={setIncomingFlags}
              showHints
            />
          </div>

          <div className="pt-1 border-t fv-divider space-y-3">
            <button
              type="button"
              data-testid="record-trade-more-toggle"
              aria-expanded={showMore}
              onClick={() => setShowMore((prev) => !prev)}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl fv-subtle flex items-center justify-between gap-2 text-left text-xs font-semibold fv-press"
            >
              <span className="fv-tabular">
                Fees: {formatPhp(totalTradeFees)}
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
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label
                      htmlFor="rt-mm-fee"
                      className="block text-xs font-semibold fv-muted"
                    >
                      Trade MM (₱)
                    </label>
                    <input
                      id="rt-mm-fee"
                      type="text"
                      inputMode="numeric"
                      value={tradeMmFee}
                      onChange={(e) =>
                        setTradeMmFee(e.target.value.replace(/[^\d]/g, ""))
                      }
                      className="w-full min-h-[44px] px-3 rounded-xl fv-subtle text-sm font-semibold fv-tabular"
                    />
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="rt-tx-fee"
                      className="block text-xs font-semibold fv-muted"
                    >
                      Transfer (₱)
                    </label>
                    <input
                      id="rt-tx-fee"
                      type="text"
                      inputMode="numeric"
                      value={tradeTransferFee}
                      onChange={(e) =>
                        setTradeTransferFee(
                          e.target.value.replace(/[^\d]/g, "")
                        )
                      }
                      className="w-full min-h-[44px] px-3 rounded-xl fv-subtle text-sm font-semibold fv-tabular"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="rt-peak-rank"
                    className="block text-xs font-semibold fv-muted"
                  >
                    Peak Rank
                  </label>
                  <select
                    id="rt-peak-rank"
                    value={incomingPeakRank}
                    onChange={(e) => setIncomingPeakRank(e.target.value)}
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
                    htmlFor="rt-highlight"
                    className="block text-xs font-semibold fv-muted"
                  >
                    Highlight Note (optional)
                  </label>
                  <input
                    id="rt-highlight"
                    type="text"
                    value={incomingHighlightNote}
                    onChange={(e) => setIncomingHighlightNote(e.target.value)}
                    placeholder="e.g. RGX Butterfly, Oni Phantom"
                    className="w-full min-h-[44px] px-3.5 rounded-xl fv-subtle text-sm"
                  />
                </div>

                <div className="space-y-1">
                  <span className="block text-xs font-semibold fv-muted">
                    Incoming Skin Image (optional · untouched PNG/JPG/WebP)
                  </span>
                  <label
                    htmlFor="rt-skin-file"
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
                      id="rt-skin-file"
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
