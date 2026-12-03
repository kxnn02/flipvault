import type {
  Deal,
  MarkRefundedInput,
  MarkSoldInput,
  OwnerChainEntry,
  ProofCategory,
  ProofFileRecord,
  QuickAddDealInput,
  RecordTradeInput,
  ShareLinkRecord,
  StockViewMode,
  TradeRecord,
  UpdateDealInput,
  UpdateRefundInput,
  UpdateSettingsInput,
  WorkspaceSnapshot,
} from "@/lib/domain/types";

export interface WorkspaceController {
  mode: "demo" | "live";
  snapshot: WorkspaceSnapshot;
  setStockViewMode(mode: StockViewMode): Promise<void>;
  quickAddDeal(
    input: Omit<QuickAddDealInput, "initialSkinProof">,
    skinFile?: File | null
  ): Promise<Deal>;
  updateDeal(dealId: string, patch: UpdateDealInput): Promise<Deal>;
  deleteDeal(dealId: string): Promise<void>;
  updateOwnerChain(dealId: string, entries: OwnerChainEntry[]): Promise<Deal>;
  uploadProofFile(
    dealId: string,
    category: ProofCategory,
    file: File
  ): Promise<ProofFileRecord>;
  removeProofFile(dealId: string, proofId: string): Promise<void>;
  getProofDownloadBytes(deal: Deal, proof: ProofFileRecord): Promise<Uint8Array>;
  getProofPreviewUrl(proof: ProofFileRecord): Promise<string | null>;
  markSold(dealId: string, input: MarkSoldInput): Promise<Deal>;
  recordTrade(
    outgoingDealId: string,
    input: Omit<RecordTradeInput, "incomingSkinProof">,
    incomingSkinFile?: File | null
  ): Promise<{ outgoingDeal: Deal; incomingDeal: Deal; trade: TradeRecord }>;
  markRefunded(dealId: string, input: MarkRefundedInput): Promise<Deal>;
  updateRefundRecovery(dealId: string, input: UpdateRefundInput): Promise<Deal>;
  updateSettings(patch: UpdateSettingsInput): Promise<void>;
  createShareLink(dealId: string): Promise<ShareLinkRecord>;
  revokeShareLink(linkId: string): Promise<void>;
  resetDemo?: () => Promise<void>;
  signOut?: () => Promise<void>;
}

export async function confirmUploadOrCleanup<T>(
  storageKey: string | null | undefined,
  confirm: () => Promise<T>,
  cleanup: (storageKey: string) => Promise<void>
): Promise<T> {
  try {
    return await confirm();
  } catch (error) {
    if (storageKey) {
      await cleanup(storageKey).catch(() => {});
    }
    throw error;
  }
}

export const PRESIGN_REFRESH_MS = 12 * 60 * 1000;

export async function resolveProofPreviewMap(
  entries: ReadonlyArray<{ key: string; proof: ProofFileRecord }>,
  getPreviewUrl: (proof: ProofFileRecord) => Promise<string | null>,
  options: { forceRefresh?: boolean } = {}
): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  const pending: Array<{ key: string; proof: ProofFileRecord }> = [];

  for (const entry of entries) {
    if (entry.proof.dataUrl) {
      result[entry.key] = entry.proof.dataUrl;
    } else if (entry.proof.previewUrl && !options.forceRefresh) {
      result[entry.key] = entry.proof.previewUrl;
    } else if (entry.proof.storageKey) {
      pending.push(entry);
    }
  }

  if (pending.length > 0) {
    const resolved = await Promise.all(
      pending.map(async ({ key, proof }) => {
        const url = await getPreviewUrl(proof).catch(() => null);
        return url ? ([key, url] as const) : null;
      })
    );
    for (const pair of resolved) {
      if (pair) result[pair[0]] = pair[1];
    }
  }

  return result;
}
