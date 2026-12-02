"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Check, Upload } from "lucide-react";
import {
  calculateTotalCost,
  calculateTradeCarryover,
  checkUsernameHistory,
} from "@/lib/domain/calculations";
import { formatPhp, formatSignedPhp } from "@/lib/domain/format";
import { validateProofUpload } from "@/lib/domain/storage-validation";
import {
  VALORANT_RANKS,
  type Deal,
  type RecordTradeInput,
  type TradeCashDirection,
  type VerificationFlags,
  type WorkspaceSettings,
} from "@/lib/domain/types";
import { DraggableSheet } from "./DraggableSheet";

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

function parseIntField(raw: string): number {
  const digits = raw.replace(/[^\d]/g, "");
  return digits ? Number.parseInt(digits, 10) : 0;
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
    wtr: true,
    receipts: true,
    cleanPremier: true,
  });
  const [skinFile, setSkinFile] = useState<File | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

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
    setIncomingFlags({ wtr: true, receipts: true, cleanPremier: true });
    setSkinFile(null);
    setErrorMsg(null);
    setSubmitting(false);
  }, [outgoingDeal, settings]);

  if (!outgoingDeal) return null;

  const outgoingTotalCost = calculateTotalCost(outgoingDeal);
  const cashNum = cashDirection === "straight" ? 0 : parseIntField(cashAmount);
  const mmNum = parseIntField(tradeMmFee);
  const txNum = parseIntField(tradeTransferFee);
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
    if (!outgoingDeal) return;
    const trimmed = incomingUsername.trim();
    if (!trimmed) {
      setErrorMsg("Incoming Riot username is required.");
      return;
    }
    if (usernameHistory.status === "duplicate_active") {
      setErrorMsg(
        `${trimmed} is already in stock as ${usernameHistory.dealCode}.`
      );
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
          incomingTargetSellPrice: parseIntField(incomingTargetSellPrice),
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
        error instanceof Error ? error.message : "Could not record trade."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <DraggableSheet
      open={Boolean(outgoingDeal)}
      onClose={onClose}
      title={`Record Trade (${outgoingDeal.dealCode})`}
      subtitle={`Outgoing cost: ${formatPhp(outgoingTotalCost)} · capital start date carries over`}
      testId="record-trade-sheet"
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
            disabled={
              submitting || usernameHistory.status === "duplicate_active"
            }
            className="min-h-[48px] px-5 rounded-full fv-btn-primary text-sm font-bold disabled:opacity-50"
          >
            {submitting ? "Trading…" : "Confirm Trade"}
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
                { id: "you_added", label: "You Added" },
                { id: "they_added", label: "They Added" },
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

        <div className="grid grid-cols-3 gap-2.5">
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
              disabled={cashDirection === "straight"}
              value={cashDirection === "straight" ? "0" : cashAmount}
              onChange={(e) =>
                setCashAmount(e.target.value.replace(/[^\d]/g, ""))
              }
              className="w-full min-h-[44px] px-3 rounded-xl fv-subtle text-sm font-bold fv-tabular disabled:opacity-50"
            />
          </div>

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
                setTradeTransferFee(e.target.value.replace(/[^\d]/g, ""))
              }
              className="w-full min-h-[44px] px-3 rounded-xl fv-subtle text-sm font-semibold fv-tabular"
            />
          </div>
        </div>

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
              id="rt-incoming-username"
              type="text"
              required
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

            {usernameHistory.status === "duplicate_active" && (
              <div
                role="alert"
                className="rounded-xl p-3 text-xs font-semibold flex items-start gap-2"
                style={{
                  backgroundColor: "var(--fv-red-soft)",
                  color: "var(--fv-red)",
                }}
              >
                <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={1.8} />
                <span>
                  Blocked: already In Stock as {usernameHistory.dealCode}.
                </span>
              </div>
            )}

            {usernameHistory.status === "prior_refunded" && (
              <div
                role="alert"
                className="rounded-xl p-3 text-xs font-semibold flex items-start gap-2"
                style={{
                  backgroundColor: "var(--fv-red-soft)",
                  color: "var(--fv-red)",
                }}
              >
                <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={1.8} />
                <span>
                  Pullback warning: previously Refunded on{" "}
                  {usernameHistory.dealCode}!
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2.5">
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
                Current
              </label>
              <select
                id="rt-curr-rank"
                value={incomingCurrentRank}
                onChange={(e) => setIncomingCurrentRank(e.target.value)}
                className="w-full min-h-[44px] px-2.5 rounded-xl fv-subtle text-xs font-medium"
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
                htmlFor="rt-peak-rank"
                className="block text-xs font-semibold fv-muted"
              >
                Peak
              </label>
              <select
                id="rt-peak-rank"
                value={incomingPeakRank}
                onChange={(e) => setIncomingPeakRank(e.target.value)}
                className="w-full min-h-[44px] px-2.5 rounded-xl fv-subtle text-xs font-medium"
              >
                {VALORANT_RANKS.map((rank) => (
                  <option key={rank} value={rank}>
                    {rank}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              [
                { key: "wtr", label: "WTR" },
                { key: "receipts", label: "Receipts" },
                { key: "cleanPremier", label: "Clean Premier" },
              ] as const
            ).map(({ key, label }) => {
              const active = incomingFlags[key];
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    setIncomingFlags((prev) => ({
                      ...prev,
                      [key]: !prev[key],
                    }))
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
                  {active && <Check className="w-3.5 h-3.5" strokeWidth={1.8} />}
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <div className="space-y-1">
            <label
              htmlFor="rt-highlight"
              className="block text-xs font-semibold fv-muted"
            >
              Highlight Note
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
            <label
              htmlFor="rt-skin-file"
              className="w-full min-h-[44px] px-3.5 rounded-xl fv-subtle text-xs font-semibold inline-flex items-center justify-between gap-2 cursor-pointer"
            >
              <span className="truncate">
                {skinFile ? skinFile.name : "Attach incoming skin image (optional)"}
              </span>
              <Upload className="w-4 h-4 shrink-0 fv-muted" strokeWidth={1.8} />
            </label>
            <input
              id="rt-skin-file"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleFileChange}
              className="sr-only"
            />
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
