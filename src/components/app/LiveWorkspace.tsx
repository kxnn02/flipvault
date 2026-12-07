"use client";

import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  cleanupOrphanedProofObjectAction,
  confirmLiveProofUploadAction,
  createLiveShareLinkAction,
  createPresignedProofDownloadUrlAction,
  createPresignedProofUploadAction,
  deleteLiveDealAction,
  markLiveDealRefundedAction,
  markLiveDealSoldAction,
  quickAddLiveDealAction,
  recordLiveTradeAction,
  removeLiveProofFileAction,
  revokeLiveShareLinkAction,
  setLiveViewModeAction,
  updateLiveDealAction,
  updateLiveOwnerChainAction,
  updateLiveRefundRecoveryAction,
  updateLiveSettingsAction,
} from "@/app/app/actions";
import { calculateStorageUsedBytes } from "@/lib/domain/calculations";
import {
  formatBytes,
  STORAGE_QUOTA_BYTES,
} from "@/lib/domain/storage-validation";
import type {
  ProofCategory,
  ProofFileRecord,
  ProofFileUploadInput,
  WorkspaceSnapshot,
} from "@/lib/domain/types";
import {
  confirmUploadOrCleanup,
  type WorkspaceController,
} from "@/lib/repository/workspace-adapter";
import { WorkspaceApp } from "@/components/workspace/WorkspaceApp";

interface LiveWorkspaceProps {
  initialSnapshot: WorkspaceSnapshot;
  ownerEmail: string;
}

async function uploadFileDirectToS3(
  dealHint: string,
  category: ProofCategory,
  file: File
): Promise<ProofFileUploadInput & { category: ProofCategory }> {
  const { uploadUrl, storageKey } = await createPresignedProofUploadAction({
    dealHint,
    fileName: file.name,
    mimeType: file.type,
    fileSizeBytes: file.size,
  });

  const putRes = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": file.type },
    body: file,
  });
  if (!putRes.ok) {
    throw new Error(
      "Direct proof upload failed. Check your connection and try uploading again."
    );
  }

  return {
    category,
    displayName: file.name,
    mimeType: file.type,
    fileSizeBytes: file.size,
    storageKey,
  };
}

export function LiveWorkspace({
  initialSnapshot,
  ownerEmail,
}: LiveWorkspaceProps) {
  const router = useRouter();
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot>(initialSnapshot);

  const getProofPreviewUrl = useCallback(async (proof: ProofFileRecord) => {
    if (!proof.storageKey) return null;
    return createPresignedProofDownloadUrlAction(proof.storageKey);
  }, []);

  const controller = useMemo<WorkspaceController>(
    () => ({
      mode: "live",
      snapshot,
      async setStockViewMode(mode) {
        setSnapshot(await setLiveViewModeAction(mode));
      },
      async quickAddDeal(input, skinFile) {
        const initialSkinProof = skinFile
          ? await uploadFileDirectToS3("quick-add", "skin_image", skinFile)
          : null;
        const { dealId, snapshot: next } = await confirmUploadOrCleanup(
          initialSkinProof?.storageKey,
          () =>
            quickAddLiveDealAction({
              ...input,
              initialSkinProof,
            }),
          cleanupOrphanedProofObjectAction
        );
        setSnapshot(next);
        const created = next.deals.find((d) => d.id === dealId);
        if (!created) {
          throw new Error(
            "Could not confirm the new deal. Refresh and check your stock list before trying again."
          );
        }
        return created;
      },
      async updateDeal(dealId, patch) {
        const next = await updateLiveDealAction(dealId, patch);
        setSnapshot(next);
        const updated = next.deals.find((d) => d.id === dealId);
        if (!updated) {
          throw new Error(
            "Deal could not be found. Refresh the workspace and try again."
          );
        }
        return updated;
      },
      async deleteDeal(dealId) {
        setSnapshot(await deleteLiveDealAction(dealId));
      },
      async updateOwnerChain(dealId, entries) {
        const next = await updateLiveOwnerChainAction(dealId, entries);
        setSnapshot(next);
        const updated = next.deals.find((d) => d.id === dealId);
        if (!updated) {
          throw new Error(
            "Deal could not be found. Refresh the workspace and try again."
          );
        }
        return updated;
      },
      async uploadProofFile(dealId, category, file) {
        const uploaded = await uploadFileDirectToS3(dealId, category, file);
        const { proofId, snapshot: next } = await confirmUploadOrCleanup(
          uploaded.storageKey,
          () => confirmLiveProofUploadAction(dealId, uploaded),
          cleanupOrphanedProofObjectAction
        );
        setSnapshot(next);
        const deal = next.deals.find((d) => d.id === dealId);
        const record = deal?.proofFiles.find((p) => p.id === proofId);
        if (!record) {
          throw new Error(
            "Could not confirm the uploaded proof. Refresh the deal and try again."
          );
        }
        return record;
      },
      async removeProofFile(dealId, proofId) {
        setSnapshot(await removeLiveProofFileAction(dealId, proofId));
      },
      async getProofDownloadBytes(_deal, proof) {
        if (!proof.storageKey) {
          throw new Error(
            "This proof file is missing its storage reference. Re-upload the file and try again."
          );
        }
        const url = await createPresignedProofDownloadUrlAction(
          proof.storageKey
        );
        const res = await fetch(url);
        if (!res.ok) {
          throw new Error(
            "Could not download the proof file. Check your connection and try again."
          );
        }
        return new Uint8Array(await res.arrayBuffer());
      },
      getProofPreviewUrl,
      async markSold(dealId, input) {
        const next = await markLiveDealSoldAction(dealId, input);
        setSnapshot(next);
        const sold = next.deals.find((d) => d.id === dealId);
        if (!sold) {
          throw new Error(
            "Deal could not be found. Refresh the workspace and try again."
          );
        }
        return sold;
      },
      async recordTrade(outgoingDealId, input, incomingSkinFile) {
        const incomingSkinProof = incomingSkinFile
          ? await uploadFileDirectToS3(
              "trade-in",
              "skin_image",
              incomingSkinFile
            )
          : null;
        const { incomingDealId, snapshot: next } = await confirmUploadOrCleanup(
          incomingSkinProof?.storageKey,
          () =>
            recordLiveTradeAction(outgoingDealId, {
              ...input,
              incomingSkinProof,
            }),
          cleanupOrphanedProofObjectAction
        );
        setSnapshot(next);
        const outgoingDeal = next.deals.find((d) => d.id === outgoingDealId);
        const incomingDeal = next.deals.find((d) => d.id === incomingDealId);
        const trade = next.trades?.[0];
        if (!outgoingDeal || !incomingDeal || !trade) {
          throw new Error(
            "Could not confirm the trade. Refresh and check your stock list before trying again."
          );
        }
        return { outgoingDeal, incomingDeal, trade };
      },
      async markRefunded(dealId, input) {
        const next = await markLiveDealRefundedAction(dealId, input);
        setSnapshot(next);
        const refunded = next.deals.find((d) => d.id === dealId);
        if (!refunded) {
          throw new Error(
            "Deal could not be found. Refresh the workspace and try again."
          );
        }
        return refunded;
      },
      async updateRefundRecovery(dealId, input) {
        const next = await updateLiveRefundRecoveryAction(dealId, input);
        setSnapshot(next);
        const updated = next.deals.find((d) => d.id === dealId);
        if (!updated) {
          throw new Error(
            "Deal could not be found. Refresh the workspace and try again."
          );
        }
        return updated;
      },
      async updateSettings(patch) {
        setSnapshot(await updateLiveSettingsAction(patch));
      },
      async createShareLink(dealId) {
        const { link, snapshot: next } = await createLiveShareLinkAction(dealId);
        setSnapshot(next);
        return link;
      },
      async revokeShareLink(linkId) {
        setSnapshot(await revokeLiveShareLinkAction(linkId));
      },
      async signOut() {
        const res = await fetch("/api/auth/sign-out", {
          method: "POST",
          headers: { "content-type": "application/json" },
          credentials: "include",
          body: "{}",
        });
        if (!res.ok) {
          throw new Error(
            "Could not sign out. Check your connection and try again."
          );
        }
        router.push("/sign-in");
        router.refresh();
      },
    }),
    [getProofPreviewUrl, router, snapshot]
  );

  const usedBytes = calculateStorageUsedBytes(snapshot.deals);
  const percent = Math.min(
    100,
    Math.max(
      usedBytes > 0 ? 1 : 0,
      Math.round((usedBytes / STORAGE_QUOTA_BYTES) * 100)
    )
  );

  return (
    <WorkspaceApp
      controller={controller}
      modeLabel={`Live (${ownerEmail})`}
      storageLabel="Neon S3 quota"
      storageValue={`${formatBytes(usedBytes)} / 5 GB`}
      storageCaption="Untouched proofs · zero passwords"
      storagePercent={percent}
    />
  );
}
