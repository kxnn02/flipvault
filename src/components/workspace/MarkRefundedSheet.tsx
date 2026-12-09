"use client";

import { useEffect, useState } from "react";
import {
  calculateRealizedProfit,
  calculateSellFees,
  calculateTotalCost,
} from "@/lib/domain/calculations";
import { formatPhp, formatSignedPhp, parseWholePhp } from "@/lib/domain/format";
import type { Deal, MarkRefundedInput } from "@/lib/domain/types";
import { DraggableSheet, useRetainedValue } from "./DraggableSheet";

interface MarkRefundedSheetProps {
  deal: Deal | null;
  onClose: () => void;
  onSubmit: (dealId: string, input: MarkRefundedInput) => Promise<void>;
}

export function MarkRefundedSheet({
  deal,
  onClose,
  onSubmit,
}: MarkRefundedSheetProps) {
  const [refundPaidBack, setRefundPaidBack] = useState("0");
  const [refundRecovered, setRefundRecovered] = useState("0");
  const [refundTransferFee, setRefundTransferFee] = useState("0");
  const [refundNote, setRefundNote] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [activeDeal, handleExitComplete] = useRetainedValue(deal);

  useEffect(() => {
    if (!deal) return;
    if (deal.status === "refunded") {
      setRefundPaidBack(String(deal.refundPaidBack));
      setRefundRecovered(String(deal.refundRecovered));
      setRefundTransferFee(String(deal.refundTransferFee));
      setRefundNote(deal.refundNote ?? "");
    } else {
      setRefundPaidBack(
        deal.status === "sold" && deal.actualSellPrice !== null
          ? String(deal.actualSellPrice)
          : "0"
      );
      setRefundRecovered("0");
      setRefundTransferFee("0");
      setRefundNote("");
    }
    setErrorMsg(null);
    setSubmitting(false);
  }, [deal]);

  if (!activeDeal) return null;

  const effectivePriorStatus =
    activeDeal.status === "refunded" ? activeDeal.priorStatus : activeDeal.status;
  const paidNum = parseWholePhp(refundPaidBack);
  const recNum = parseWholePhp(refundRecovered);
  const txNum = parseWholePhp(refundTransferFee);

  const previewNet = calculateRealizedProfit({
    ...activeDeal,
    status: "refunded",
    priorStatus: effectivePriorStatus,
    refundPaidBack: paidNum,
    refundRecovered: recNum,
    refundTransferFee: txNum,
  }) ?? 0;

  const totalCost = calculateTotalCost(activeDeal);
  const sellFees = calculateSellFees(activeDeal);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!deal || !activeDeal) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await onSubmit(activeDeal.id, {
        refundPaidBack: paidNum,
        refundRecovered: recNum,
        refundTransferFee: txNum,
        refundNote: refundNote.trim() || "Refund settled",
      });
      onClose();
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : "Could not save refund. Check your connection and try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const initialPaidBack =
    activeDeal.status === "refunded"
      ? String(activeDeal.refundPaidBack)
      : activeDeal.status === "sold" && activeDeal.actualSellPrice !== null
        ? String(activeDeal.actualSellPrice)
        : "0";
  const initialRecovered =
    activeDeal.status === "refunded" ? String(activeDeal.refundRecovered) : "0";
  const initialTransferFee =
    activeDeal.status === "refunded" ? String(activeDeal.refundTransferFee) : "0";
  const initialNote = activeDeal.status === "refunded" ? activeDeal.refundNote ?? "" : "";
  const isDirty =
    refundPaidBack !== initialPaidBack ||
    refundRecovered !== initialRecovered ||
    refundTransferFee !== initialTransferFee ||
    refundNote !== initialNote;

  return (
    <DraggableSheet
      open={Boolean(deal)}
      onClose={onClose}
      onExitComplete={handleExitComplete}
      title={
        activeDeal.status === "refunded"
          ? `Edit Refund (${activeDeal.dealCode})`
          : `Mark ${activeDeal.dealCode} Refunded`
      }
      subtitle={`Preserves original cost (${formatPhp(totalCost)}) & sale (${activeDeal.actualSellPrice !== null ? formatPhp(activeDeal.actualSellPrice) : "—"}, fees ${formatPhp(sellFees)})`}
      testId="mark-refunded-sheet"
      isDirty={isDirty}
      footer={
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-xs fv-muted">Resulting net impact</div>
            <div
              data-testid="refund-net-preview"
              className="text-base font-bold fv-tabular"
              style={{
                color: previewNet >= 0 ? "var(--fv-green)" : "var(--fv-red)",
              }}
            >
              {formatSignedPhp(previewNet)}
            </div>
          </div>
          <button
            type="submit"
            form="fv-mark-refunded-form"
            disabled={submitting}
            className={
              activeDeal.status === "refunded"
                ? "min-h-[48px] px-5 rounded-full fv-btn-primary text-sm font-bold disabled:opacity-50"
                : "min-h-[48px] px-5 rounded-full text-sm font-bold fv-press disabled:opacity-50"
            }
            style={
              activeDeal.status === "refunded"
                ? undefined
                : {
                    backgroundColor: "var(--fv-red)",
                    color: "var(--fv-danger-fg)",
                  }
            }
          >
            {submitting
              ? "Saving…"
              : activeDeal.status === "refunded"
                ? "Save recovery"
                : "Confirm refund"}
          </button>
        </div>
      }
    >
      <form
        id="fv-mark-refunded-form"
        onSubmit={handleSubmit}
        className="space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label
              htmlFor="rf-paid-back"
              className="block text-xs font-semibold fv-muted"
            >
              Paid Back to Buyer (₱)
            </label>
            <input
              id="rf-paid-back"
              type="text"
              inputMode="numeric"
              value={refundPaidBack}
              onChange={(e) =>
                setRefundPaidBack(e.target.value.replace(/[^\d]/g, ""))
              }
              className="w-full min-h-[44px] px-3.5 rounded-xl fv-subtle text-sm font-bold fv-tabular"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="rf-recovered"
              className="block text-xs font-semibold fv-muted"
            >
              Recovered from Owner (₱)
            </label>
            <input
              id="rf-recovered"
              type="text"
              inputMode="numeric"
              value={refundRecovered}
              onChange={(e) =>
                setRefundRecovered(e.target.value.replace(/[^\d]/g, ""))
              }
              className="w-full min-h-[44px] px-3.5 rounded-xl fv-subtle text-sm font-bold fv-tabular"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="rf-tx-fee"
              className="block text-xs font-semibold fv-muted"
            >
              Refund Transfer Fee (₱)
            </label>
            <input
              id="rf-tx-fee"
              type="text"
              inputMode="numeric"
              value={refundTransferFee}
              onChange={(e) =>
                setRefundTransferFee(e.target.value.replace(/[^\d]/g, ""))
              }
              className="w-full min-h-[44px] px-3.5 rounded-xl fv-subtle text-sm font-semibold fv-tabular"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label
            htmlFor="rf-note"
            className="block text-xs font-semibold fv-muted"
          >
            Refund Note (e.g. Domino refund settled, 4-way split)
          </label>
          <input
            id="rf-note"
            type="text"
            value={refundNote}
            onChange={(e) => setRefundNote(e.target.value)}
            placeholder="Domino refund settled"
            className="w-full min-h-[44px] px-3.5 rounded-xl fv-subtle text-sm"
          />
          <p className="text-xs fv-muted">
            Domino refund: refund the buyer first, then update Recovered from
            Owner once the prior owner pays you back.
          </p>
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
