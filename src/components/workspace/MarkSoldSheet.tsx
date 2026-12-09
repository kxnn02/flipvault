"use client";

import { useEffect, useRef, useState } from "react";
import { calculateTotalCost } from "@/lib/domain/calculations";
import { formatPhp, formatSignedPhp, parseWholePhp } from "@/lib/domain/format";
import { validateMarkSoldPrice } from "@/lib/domain/form-validation";
import type { Deal, MarkSoldInput, WorkspaceSettings } from "@/lib/domain/types";
import { DraggableSheet, useRetainedValue } from "./DraggableSheet";

interface MarkSoldSheetProps {
  deal: Deal | null;
  settings: WorkspaceSettings;
  onClose: () => void;
  onSubmit: (dealId: string, input: MarkSoldInput) => Promise<void>;
}

export function MarkSoldSheet(props: MarkSoldSheetProps) {
  const [activeDeal, handleExitComplete] = useRetainedValue(props.deal);
  if (!activeDeal) return null;
  return (
    <MarkSoldSheetContent
      key={activeDeal.id}
      {...props}
      deal={activeDeal}
      open={Boolean(props.deal)}
      onExitComplete={handleExitComplete}
    />
  );
}

function getSoldDefaults(deal: Deal, settings: WorkspaceSettings) {
  return {
    actualSellPrice: String(deal.targetSellPrice),
    mmFeeSell: String(deal.mmFeeSell),
    transferFeeIn: String(deal.transferFeeIn ?? settings.defaultTransferFeeIn),
  };
}

function MarkSoldSheetContent({
  deal,
  open,
  onExitComplete,
  settings,
  onClose,
  onSubmit,
}: Omit<MarkSoldSheetProps, "deal"> & {
  deal: Deal;
  open: boolean;
  onExitComplete: () => void;
}) {
  const defaults = getSoldDefaults(deal, settings);
  const [actualSellPrice, setActualSellPrice] = useState(
    defaults.actualSellPrice
  );
  const [mmFeeSell, setMmFeeSell] = useState(defaults.mmFeeSell);
  const [transferFeeIn, setTransferFeeIn] = useState(defaults.transferFeeIn);
  const [submitting, setSubmitting] = useState(false);
  const [confirmZeroSale, setConfirmZeroSale] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [invalidField, setInvalidField] = useState<"actualSellPrice" | null>(
    null
  );
  const actualSellPriceInputRef = useRef<HTMLInputElement | null>(null);

  // Reset form state if the same deal is re-opened before exit animation unmounts it.
  useEffect(() => {
    if (!open) return;
    const next = getSoldDefaults(deal, settings);
    setActualSellPrice(next.actualSellPrice);
    setMmFeeSell(next.mmFeeSell);
    setTransferFeeIn(next.transferFeeIn);
    setSubmitting(false);
    setConfirmZeroSale(false);
    setErrorMsg(null);
    setInvalidField(null);
  }, [open, deal, settings]);

  const totalCost = calculateTotalCost(deal);
  const sellNum = parseWholePhp(actualSellPrice);
  const mmNum = parseWholePhp(mmFeeSell);
  const inNum = parseWholePhp(transferFeeIn);
  const realizedProfit = sellNum - totalCost - mmNum - inNum;

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const priceError = validateMarkSoldPrice(actualSellPrice);
    if (priceError) {
      setConfirmZeroSale(false);
      setInvalidField("actualSellPrice");
      setErrorMsg(priceError);
      actualSellPriceInputRef.current?.focus();
      return;
    }
    if (sellNum === 0 && !confirmZeroSale) {
      setInvalidField(null);
      setErrorMsg(null);
      setConfirmZeroSale(true);
      return;
    }
    setSubmitting(true);
    setInvalidField(null);
    setErrorMsg(null);
    try {
      await onSubmit(deal.id, {
        actualSellPrice: sellNum,
        mmFeeSell: mmNum,
        transferFeeIn: inNum,
      });
      onClose();
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : "Could not mark deal sold. Check your connection and try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const isDirty =
    actualSellPrice !== defaults.actualSellPrice ||
    mmFeeSell !== defaults.mmFeeSell ||
    transferFeeIn !== defaults.transferFeeIn;

  return (
    <DraggableSheet
      open={open}
      onClose={onClose}
      onExitComplete={onExitComplete}
      title={`Mark ${deal.dealCode} Sold`}
      subtitle={`Cost tied up: ${formatPhp(totalCost)}`}
      testId="mark-sold-sheet"
      isDirty={isDirty}
      footer={
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-xs fv-muted">Realized net profit</div>
            <div
              data-testid="mark-sold-realized-preview"
              className="text-base font-bold fv-tabular"
              style={{
                color:
                  realizedProfit >= 0 ? "var(--fv-green)" : "var(--fv-red)",
              }}
            >
              {formatSignedPhp(realizedProfit)}
            </div>
          </div>
          <button
            type="submit"
            form="fv-mark-sold-form"
            disabled={submitting}
            className="min-h-[48px] px-6 rounded-full fv-btn-primary text-sm font-bold"
          >
            {submitting ? "Confirming…" : "Confirm sale"}
          </button>
        </div>
      }
    >
      <form
        id="fv-mark-sold-form"
        onSubmit={handleSubmit}
        noValidate
        className="space-y-4"
      >
        <div className="space-y-1">
          <label
            htmlFor="ms-actual-price"
            className="block text-xs font-semibold fv-muted"
          >
            Actual Sell Price (₱)
          </label>
          <input
            ref={actualSellPriceInputRef}
            id="ms-actual-price"
            type="text"
            inputMode="numeric"
            aria-required="true"
            aria-invalid={invalidField === "actualSellPrice" ? "true" : undefined}
            aria-describedby={
              invalidField === "actualSellPrice" && errorMsg
                ? "ms-form-error"
                : undefined
            }
            value={actualSellPrice}
            onChange={(e) => {
              setActualSellPrice(e.target.value.replace(/[^\d]/g, ""));
              setConfirmZeroSale(false);
              if (invalidField === "actualSellPrice") setInvalidField(null);
              setErrorMsg(null);
            }}
            className="w-full min-h-[44px] px-3.5 rounded-xl fv-subtle text-sm font-bold fv-tabular"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label
              htmlFor="ms-mm-sell"
              className="block text-xs font-semibold fv-muted"
            >
              Sell MM Fee (₱)
            </label>
            <input
              id="ms-mm-sell"
              type="text"
              inputMode="numeric"
              value={mmFeeSell}
              onChange={(e) =>
                setMmFeeSell(e.target.value.replace(/[^\d]/g, ""))
              }
              className="w-full min-h-[44px] px-3.5 rounded-xl fv-subtle text-sm font-semibold fv-tabular"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="ms-fee-in"
              className="block text-xs font-semibold fv-muted"
            >
              Incoming Transfer Fee (₱)
            </label>
            <input
              id="ms-fee-in"
              type="text"
              inputMode="numeric"
              value={transferFeeIn}
              onChange={(e) =>
                setTransferFeeIn(e.target.value.replace(/[^\d]/g, ""))
              }
              className="w-full min-h-[44px] px-3.5 rounded-xl fv-subtle text-sm font-semibold fv-tabular"
            />
          </div>
        </div>

        {confirmZeroSale && (
          <div
            role="alert"
            data-testid="mark-sold-zero-confirm"
            className="rounded-xl p-3 space-y-2.5 text-xs font-semibold"
            style={{
              backgroundColor: "var(--fv-amber-soft)",
              color: "var(--fv-amber)",
            }}
          >
            <p className="fv-tabular">
              Sell price is ₱0 ({formatSignedPhp(realizedProfit)} net). Confirm
              only if this account was intentionally closed at ₱0.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmZeroSale(false)}
                className="min-h-[44px] px-3.5 rounded-full fv-btn-secondary text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] px-4 rounded-full text-xs font-bold fv-tabular fv-press disabled:opacity-50"
                style={{
                  backgroundColor: "var(--fv-red)",
                  color: "var(--fv-danger-fg)",
                }}
              >
                {submitting ? "Confirming…" : "Confirm ₱0 sale"}
              </button>
            </div>
          </div>
        )}

        {errorMsg && (
          <div
            id="ms-form-error"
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
