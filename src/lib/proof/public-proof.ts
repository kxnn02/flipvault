import type {
  ProofCategory,
  PublicOwnerChainEntry,
  PublicProofPayload,
  SkinBannerVariant,
  VerificationFlags,
} from "@/lib/domain/types";
import type { StorageProvider } from "@/lib/storage/storage-provider";

export interface PublicProofDbRecord {
  dealCode: string;
  currentRank: string;
  peakRank: string;
  highlightNote: string;
  bannerVariant: SkinBannerVariant;
  flags: VerificationFlags;
  ownerChain: PublicOwnerChainEntry[];
  proofFiles: Array<{
    id: string;
    category: ProofCategory;
    displayName: string;
    mimeType: string;
    fileSizeBytes: number;
    storageKey: string;
    directUrl?: string;
  }>;
  expiresAt: string;
  revokedAt: string | null;
}

export type PublicProofLoadResult =
  | { ok: true; payload: PublicProofPayload }
  | { ok: false; reason: "not_found" | "expired" | "revoked" };

export async function loadPublicProofPack(
  token: string,
  deps: {
    findByToken: (token: string) => Promise<PublicProofDbRecord | null>;
    storageProvider: Pick<StorageProvider, "createPresignedGetUrl">;
    now?: () => Date;
  }
): Promise<PublicProofLoadResult> {
  const cleanToken = token.trim();
  if (!cleanToken) {
    return { ok: false, reason: "not_found" };
  }

  const record = await deps.findByToken(cleanToken);
  if (!record) {
    return { ok: false, reason: "not_found" };
  }

  if (record.revokedAt !== null) {
    return { ok: false, reason: "revoked" };
  }

  const now = (deps.now ?? (() => new Date()))();
  if (new Date(record.expiresAt).getTime() <= now.getTime()) {
    return { ok: false, reason: "expired" };
  }

  const proofFiles = await Promise.all(
    record.proofFiles.map(async (file) => ({
      id: file.id,
      category: file.category,
      displayName: file.displayName,
      mimeType: file.mimeType,
      fileSizeBytes: file.fileSizeBytes,
      url:
        file.directUrl ??
        (await deps.storageProvider.createPresignedGetUrl(file.storageKey)),
    }))
  );

  // Explicit field allowlist guarantees zero leakage of loginUsername, boundEmail, buy/sell pricing, fees, profit, or internal notes.
  const payload: PublicProofPayload = {
    dealCode: record.dealCode,
    currentRank: record.currentRank,
    peakRank: record.peakRank,
    highlightNote: record.highlightNote,
    bannerVariant: record.bannerVariant,
    flags: {
      wtr: Boolean(record.flags.wtr),
      receipts: Boolean(record.flags.receipts),
      cleanPremier: Boolean(record.flags.cleanPremier),
    },
    ownerChain: record.ownerChain.map((entry) => ({
      id: entry.id,
      position: entry.position,
      ownerName: entry.ownerName,
      fbProfileUrl: entry.fbProfileUrl,
      ...(entry.note ? { note: entry.note } : {}),
    })),
    proofFiles,
    expiresAt: record.expiresAt,
  };

  return { ok: true, payload };
}
