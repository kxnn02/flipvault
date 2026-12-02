"use client";

import { useEffect, useState } from "react";
import { calculateTotalCost } from "@/lib/domain/calculations";
import { formatPhp, formatSignedPhp } from "@/lib/domain/format";
import type { Deal, MarkSoldInput, WorkspaceSettings } from "@/lib/domain/types";
import { DraggableSheet } from "./DraggableSheet";

interface MarkSoldSheetProps {
  deal: Deal | null;
  settings: WorkspaceSettings;
  onClose: () => void;
  onSubmit: (dealId: string, input: MarkSoldInput) => Promise<void>;
}

function parseIntField(raw: string): number {
  const digits = raw.replace(/[^\d]/g, "");
  return digits ? Number.parseInt(digits, 10) : 0;
}

export function MarkSoldSheet({
  deal,
  settings,
  onClose,
  onSubmit,
}: MarkSoldSheetProps) {
  const [actualSellPrice, setActualSellPrice] = useState("");
  const [mmFeeSell, setMmFeeSell] = useState("0");
  const [transferFeeIn, setTransferFeeIn] = useState(
    String(settings.defaultTransferFeeIn)
  );
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!deal) return;
    setActualSellPrice(String(deal.targetSellPrice));
    setMmFeeSell(String(deal.mmFeeSell));
    setTransferFeeIn(String(deal.transferFeeIn ?? settings.defaultTransferFeeIn));
    setSubmitting(false);
  }, [deal, settings.defaultTransferFeeIn]);

  if (!deal) return null;

  const totalCost = calculateTotalCost(deal);
  const sellNum = parseIntField(actualSellPrice);
  const mmNum = parseIntField(mmFeeSell);
  const inNum = parseIntField(transferFeeIn);
  const realizedProfit = sellNum - totalCost - mmNum - inNum;

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!deal) return;
    setSubmitting(true);
    try {
      await onSubmit(deal.id, {
        actualSellPrice: sellNum,
        mmFeeSell: mmNum,
        transferFeeIn: inNum,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <DraggableSheet
      open={Boolean(deal)}
      onClose={onClose}
      title={`Mark ${deal.dealCode} Sold`}
      subtitle={`Cost tied up: ${formatPhp(totalCost)}`}
      testId="mark-sold-sheet"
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
            {submitting ? "Confirming…" : "Confirm Sale"}
          </button>
        </div>
      }
    >
      <form
        id="fv-mark-sold-form"
        onSubmit={handleSubmit}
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
            id="ms-actual-price"
            type="text"
            inputMode="numeric"
            value={actualSellPrice}
            onChange={(e) =>
              setActualSellPrice(e.target.value.replace(/[^\d]/g, ""))
            }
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
      </form>
    </DraggableSheet>
  );
}
