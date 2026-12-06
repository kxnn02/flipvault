export const ALLOWED_PROOF_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/pdf",
] as const;

export const MAX_PROOF_FILE_BYTES = 10 * 1024 * 1024;
export const STORAGE_QUOTA_BYTES = 5 * 1024 * 1024 * 1024;

export type ProofValidationResult =
  | { ok: true }
  | { ok: false; error: string };

export function validateProofUpload(input: {
  mimeType: string;
  fileSizeBytes: number;
}): ProofValidationResult {
  const mime = input.mimeType.trim().toLowerCase();
  if (
    !ALLOWED_PROOF_MIME_TYPES.includes(
      mime as (typeof ALLOWED_PROOF_MIME_TYPES)[number]
    )
  ) {
    return {
      ok: false,
      error: "Only PNG, JPEG, WebP, or PDF proof files are allowed.",
    };
  }

  if (!Number.isFinite(input.fileSizeBytes) || input.fileSizeBytes <= 0) {
    return { ok: false, error: "Proof file cannot be empty." };
  }

  if (input.fileSizeBytes > MAX_PROOF_FILE_BYTES) {
    return {
      ok: false,
      error: "Proof file exceeds the 10 MB per-file upload limit.",
    };
  }

  return { ok: true };
}

export function isValidProofStorageKey(storageKey: string): boolean {
  return (
    typeof storageKey === "string" &&
    storageKey.startsWith("proofs/") &&
    storageKey.length > "proofs/".length &&
    !storageKey.includes("..") &&
    !storageKey.includes("\\") &&
    !/[\r\n\0]/.test(storageKey)
  );
}

export function assertValidProofStorageKey(
  storageKey: string | undefined | null
): string {
  if (!storageKey || !isValidProofStorageKey(storageKey)) {
    throw new Error("Invalid proof storage key.");
  }
  return storageKey;
}

export function formatBytes(bytes: number): string {
  const safe = Math.max(0, Math.trunc(bytes));
  if (safe < 1024) return `${safe} B`;
  if (safe < 1024 * 1024) return `${(safe / 1024).toFixed(1)} KB`;
  if (safe < 1024 * 1024 * 1024) {
    return `${(safe / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${(safe / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
