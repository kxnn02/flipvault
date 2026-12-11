import type { VerificationFlags } from "@/lib/domain/types";

export type JargonTerm = "wtr" | "mm" | "cleanPremier";

export interface VerificationFlagMeta {
  key: keyof VerificationFlags;
  label: string;
  tooltip: JargonTerm | null;
  align: "left" | "center" | "right";
}

export const VERIFICATION_FLAG_ITEMS: readonly VerificationFlagMeta[] = [
  { key: "wtr", label: "WTR", tooltip: "wtr", align: "left" },
  { key: "receipts", label: "Receipts", tooltip: null, align: "left" },
  {
    key: "cleanPremier",
    label: "Clean Premier",
    tooltip: "cleanPremier",
    align: "right",
  },
];
