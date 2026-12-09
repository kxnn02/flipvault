import { assertHttpsUrl, parseWholePhp } from "./format";

export type QuickAddInvalidField = "username" | "buyPrice";

export function validateQuickAddForm(input: {
  loginUsername: string;
  buyPrice: string;
  isDuplicateActive: boolean;
  duplicateDealCode?: string;
}): { field: QuickAddInvalidField; error: string } | null {
  const trimmed = input.loginUsername.trim();
  if (!trimmed) {
    return { field: "username", error: "Riot login username is required." };
  }
  if (input.isDuplicateActive) {
    return {
      field: "username",
      error: `Already in stock as ${input.duplicateDealCode ?? "another deal"}. Close it before re-adding.`,
    };
  }
  const buyTrimmed = input.buyPrice.trim();
  if (!buyTrimmed || !/^\d+$/.test(buyTrimmed) || parseWholePhp(buyTrimmed) <= 0) {
    return {
      field: "buyPrice",
      error: "Buy price is required and must be greater than ₱0.",
    };
  }
  return null;
}

export function validateMarkSoldPrice(rawActualSellPrice: string): string | null {
  if (!rawActualSellPrice.trim()) {
    return "Actual sell price is required. Enter 0 explicitly if intentionally sold for ₱0.";
  }
  return null;
}

export type DealDetailsField = "boundEmail" | "driveBackupUrl" | "loginUsername";

export interface DealDetailsErrors {
  boundEmail?: string;
  loginUsername?: string;
  driveBackupUrl?: string;
}

export function validateDealDetailsForm(input: {
  loginUsername: string;
  boundEmail: string;
  driveBackupUrl: string;
}): {
  errors: DealDetailsErrors;
  firstInvalid: DealDetailsField | null;
  validatedDriveUrl: string;
} {
  const errors: DealDetailsErrors = {};

  if (!input.loginUsername.trim()) {
    errors.loginUsername = "Riot login username cannot be empty.";
  }

  const trimmedEmail = input.boundEmail.trim();
  if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    errors.boundEmail = "Enter a valid holding email address.";
  }

  let validatedDriveUrl = "";
  try {
    validatedDriveUrl = assertHttpsUrl(
      input.driveBackupUrl,
      "Consolidated Proofs Link",
      { allowEmpty: true }
    );
  } catch (error) {
    errors.driveBackupUrl =
      error instanceof Error
        ? error.message
        : "Consolidated Proofs Link must be a valid https:// URL.";
  }

  const firstInvalid: DealDetailsField | null = errors.boundEmail
    ? "boundEmail"
    : errors.driveBackupUrl
      ? "driveBackupUrl"
      : errors.loginUsername
        ? "loginUsername"
        : null;

  return { errors, firstInvalid, validatedDriveUrl };
}
