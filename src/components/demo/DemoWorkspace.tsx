"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { calculateStorageUsedBytes } from "@/lib/domain/calculations";
import {
  dataUrlToBytes,
  fileToDataUrl,
  generateDemoProofPng,
} from "@/lib/domain/demo-artwork";
import {
  formatBytes,
  STORAGE_QUOTA_BYTES,
} from "@/lib/domain/storage-validation";
import type { ProofFileUploadInput, WorkspaceSnapshot } from "@/lib/domain/types";
import {
  createDemoWorkspaceRepository,
  type DemoWorkspaceRepository,
} from "@/lib/repository/demo-repository";
import { createMemoryStorage } from "@/lib/repository/storage-adapter";
import type { WorkspaceController } from "@/lib/repository/workspace-adapter";
import { WorkspaceApp } from "@/components/workspace/WorkspaceApp";

const INITIAL_EPOCH = new Date("2026-04-10T12:00:00.000Z");

async function fileToUploadInput(
  category: ProofFileUploadInput["category"],
  file: File
): Promise<ProofFileUploadInput> {
  const dataUrl = await fileToDataUrl(file);
  return {
    category,
    displayName: file.name,
    mimeType: file.type,
    fileSizeBytes: file.size,
    dataUrl,
  };
}

export function DemoWorkspace() {
  const [clock, setClock] = useState<Date>(INITIAL_EPOCH);
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot>(() => {
    const initialRepo = createDemoWorkspaceRepository({
      storage: createMemoryStorage(),
      now: () => INITIAL_EPOCH,
    });
    return initialRepo.loadSnapshot();
  });

  const clockRef = useRef<Date>(INITIAL_EPOCH);
  const repoRef = useRef<DemoWorkspaceRepository | null>(null);
  const getRepo = useCallback(() => {
    if (!repoRef.current) {
      repoRef.current = createDemoWorkspaceRepository({
        now: () => clockRef.current,
      });
    }
    return repoRef.current;
  }, []);

  const refresh = useCallback(() => {
    const current = new Date();
    clockRef.current = current;
    setClock(current);
    setSnapshot(getRepo().loadSnapshot());
  }, [getRepo]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const controller = useMemo<WorkspaceController>(
    () => ({
      mode: "demo",
      snapshot,
      async setStockViewMode(mode) {
        getRepo().setStockViewMode(mode);
        refresh();
      },
      async quickAddDeal(input, skinFile) {
        const initialSkinProof = skinFile
          ? await fileToUploadInput("skin_image", skinFile)
          : null;
        const created = getRepo().quickAddDeal({
          ...input,
          initialSkinProof,
        });
        refresh();
        return created;
      },
      async updateDeal(dealId, patch) {
        const updated = getRepo().updateDeal(dealId, patch);
        refresh();
        return updated;
      },
      async deleteDeal(dealId) {
        await getRepo().deleteDeal(dealId);
        refresh();
      },
      async updateOwnerChain(dealId, entries) {
        const updated = getRepo().updateOwnerChain(dealId, entries);
        refresh();
        return updated;
      },
      async uploadProofFile(dealId, category, file) {
        const payload = await fileToUploadInput(category, file);
        const record = getRepo().addProofFile(dealId, payload);
        refresh();
        return record;
      },
      async removeProofFile(dealId, proofId) {
        await getRepo().removeProofFile(dealId, proofId);
        refresh();
      },
      async getProofDownloadBytes(deal, proof) {
        if (proof.dataUrl) {
          return dataUrlToBytes(proof.dataUrl);
        }
        return generateDemoProofPng(deal, proof);
      },
      async getProofPreviewUrl(proof) {
        return proof.dataUrl ?? null;
      },
      async markSold(dealId, input) {
        const sold = getRepo().markSold(dealId, input);
        refresh();
        return sold;
      },
      async recordTrade(outgoingDealId, input, incomingSkinFile) {
        const incomingSkinProof = incomingSkinFile
          ? await fileToUploadInput("skin_image", incomingSkinFile)
          : null;
        const result = getRepo().recordTrade(outgoingDealId, {
          ...input,
          incomingSkinProof,
        });
        refresh();
        return result;
      },
      async markRefunded(dealId, input) {
        const refunded = getRepo().markRefunded(dealId, input);
        refresh();
        return refunded;
      },
      async updateRefundRecovery(dealId, input) {
        const updated = getRepo().updateRefundRecovery(dealId, input);
        refresh();
        return updated;
      },
      async updateSettings(patch) {
        getRepo().updateSettings(patch);
        refresh();
      },
      async createShareLink(dealId) {
        const link = getRepo().createShareLink(dealId);
        refresh();
        return link;
      },
      async revokeShareLink(linkId) {
        getRepo().revokeShareLink(linkId);
        refresh();
      },
      async resetDemo() {
        getRepo().resetDemo();
        refresh();
      },
    }),
    [getRepo, refresh, snapshot]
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
      modeLabel="Demo sandbox"
      storageLabel="Demo storage"
      storageValue={formatBytes(usedBytes)}
      storageCaption="Zero passwords stored"
      storagePercent={percent}
      clock={clock}
    />
  );
}
