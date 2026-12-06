"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireOwnerSession } from "@/lib/auth/server";
import {
  assertValidProofStorageKey,
  validateProofUpload,
} from "@/lib/domain/storage-validation";
import type {
  MarkRefundedInput,
  MarkSoldInput,
  OwnerChainEntry,
  ProofCategory,
  ProofFileUploadInput,
  QuickAddDealInput,
  RecordTradeInput,
  ShareLinkRecord,
  StockViewMode,
  UpdateDealInput,
  UpdateRefundInput,
  UpdateSettingsInput,
  WorkspaceSnapshot,
} from "@/lib/domain/types";
import {
  addNeonProofFile,
  createNeonShareLink,
  deleteNeonDeal,
  loadNeonSnapshot,
  markNeonDealRefunded,
  markNeonDealSold,
  quickAddNeonDeal,
  recordNeonTrade,
  removeNeonProofFile,
  revokeNeonShareLink,
  setNeonStockViewMode,
  updateNeonDeal,
  updateNeonOwnerChain,
  updateNeonRefundRecovery,
  updateNeonSettings,
} from "@/lib/repository/neon-repository";
import { getStorageProvider } from "@/lib/storage/storage-provider";

async function assertOwnerEmail(): Promise<string> {
  const guard = await requireOwnerSession();
  if (!guard.ok) {
    throw new Error(
      guard.reason === "forbidden"
        ? "Forbidden: owner account required."
        : "Unauthorized: please sign in."
    );
  }
  return guard.email;
}

export async function refreshLiveWorkspaceAction(): Promise<WorkspaceSnapshot> {
  const email = await assertOwnerEmail();
  return loadNeonSnapshot(email);
}

export async function setLiveViewModeAction(
  mode: StockViewMode
): Promise<WorkspaceSnapshot> {
  const email = await assertOwnerEmail();
  await setNeonStockViewMode(email, mode);
  revalidatePath("/app");
  return loadNeonSnapshot(email);
}

export async function createPresignedProofUploadAction(input: {
  dealHint: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
}): Promise<{ uploadUrl: string; storageKey: string }> {
  await assertOwnerEmail();
  const check = validateProofUpload({
    mimeType: input.mimeType,
    fileSizeBytes: input.fileSizeBytes,
  });
  if (!check.ok) {
    throw new Error(check.error);
  }
  const safeName = input.fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
  const storageKey = `proofs/${input.dealHint}/${randomUUID()}-${safeName}`;
  const uploadUrl = await getStorageProvider().createPresignedPutUrl({
    storageKey,
    mimeType: input.mimeType,
    fileSizeBytes: input.fileSizeBytes,
  });
  return { uploadUrl, storageKey };
}

export async function createPresignedProofDownloadUrlAction(
  storageKey: string
): Promise<string> {
  await assertOwnerEmail();
  assertValidProofStorageKey(storageKey);
  return getStorageProvider().createPresignedGetUrl(storageKey);
}

export async function cleanupOrphanedProofObjectAction(
  storageKey: string
): Promise<void> {
  await assertOwnerEmail();
  assertValidProofStorageKey(storageKey);
  await getStorageProvider().deleteObject(storageKey);
}

export async function quickAddLiveDealAction(
  input: QuickAddDealInput
): Promise<{ dealId: string; snapshot: WorkspaceSnapshot }> {
  const email = await assertOwnerEmail();
  if (input.initialSkinProof) {
    assertValidProofStorageKey(input.initialSkinProof.storageKey);
  }
  const dealId = await quickAddNeonDeal(email, input);
  revalidatePath("/app");
  return { dealId, snapshot: await loadNeonSnapshot(email) };
}

export async function updateLiveDealAction(
  dealId: string,
  patch: UpdateDealInput
): Promise<WorkspaceSnapshot> {
  const email = await assertOwnerEmail();
  await updateNeonDeal(dealId, patch);
  revalidatePath("/app");
  return loadNeonSnapshot(email);
}

export async function deleteLiveDealAction(
  dealId: string
): Promise<WorkspaceSnapshot> {
  const email = await assertOwnerEmail();
  await deleteNeonDeal(dealId, getStorageProvider());
  revalidatePath("/app");
  return loadNeonSnapshot(email);
}

export async function updateLiveOwnerChainAction(
  dealId: string,
  entries: OwnerChainEntry[]
): Promise<WorkspaceSnapshot> {
  const email = await assertOwnerEmail();
  await updateNeonOwnerChain(dealId, entries);
  revalidatePath("/app");
  return loadNeonSnapshot(email);
}

export async function confirmLiveProofUploadAction(
  dealId: string,
  input: ProofFileUploadInput & { category: ProofCategory }
): Promise<{ proofId: string; snapshot: WorkspaceSnapshot }> {
  const email = await assertOwnerEmail();
  assertValidProofStorageKey(input.storageKey);
  const proofId = await addNeonProofFile(dealId, input);
  revalidatePath("/app");
  return { proofId, snapshot: await loadNeonSnapshot(email) };
}

export async function removeLiveProofFileAction(
  dealId: string,
  proofId: string
): Promise<WorkspaceSnapshot> {
  const email = await assertOwnerEmail();
  await removeNeonProofFile(dealId, proofId, getStorageProvider());
  revalidatePath("/app");
  return loadNeonSnapshot(email);
}

export async function markLiveDealSoldAction(
  dealId: string,
  input: MarkSoldInput
): Promise<WorkspaceSnapshot> {
  const email = await assertOwnerEmail();
  await markNeonDealSold(dealId, input);
  revalidatePath("/app");
  return loadNeonSnapshot(email);
}

export async function recordLiveTradeAction(
  outgoingDealId: string,
  input: RecordTradeInput
): Promise<{ incomingDealId: string; snapshot: WorkspaceSnapshot }> {
  const email = await assertOwnerEmail();
  if (input.incomingSkinProof) {
    assertValidProofStorageKey(input.incomingSkinProof.storageKey);
  }
  const incomingDealId = await recordNeonTrade(email, outgoingDealId, input);
  revalidatePath("/app");
  return { incomingDealId, snapshot: await loadNeonSnapshot(email) };
}

export async function markLiveDealRefundedAction(
  dealId: string,
  input: MarkRefundedInput
): Promise<WorkspaceSnapshot> {
  const email = await assertOwnerEmail();
  await markNeonDealRefunded(dealId, input);
  revalidatePath("/app");
  return loadNeonSnapshot(email);
}

export async function updateLiveRefundRecoveryAction(
  dealId: string,
  input: UpdateRefundInput
): Promise<WorkspaceSnapshot> {
  const email = await assertOwnerEmail();
  await updateNeonRefundRecovery(dealId, input);
  revalidatePath("/app");
  return loadNeonSnapshot(email);
}

export async function updateLiveSettingsAction(
  patch: UpdateSettingsInput
): Promise<WorkspaceSnapshot> {
  const email = await assertOwnerEmail();
  await updateNeonSettings(email, patch);
  revalidatePath("/app");
  return loadNeonSnapshot(email);
}

export async function createLiveShareLinkAction(
  dealId: string
): Promise<{ link: ShareLinkRecord; snapshot: WorkspaceSnapshot }> {
  const email = await assertOwnerEmail();
  const link = await createNeonShareLink(dealId);
  revalidatePath("/app");
  return { link, snapshot: await loadNeonSnapshot(email) };
}

export async function revokeLiveShareLinkAction(
  linkId: string
): Promise<WorkspaceSnapshot> {
  const email = await assertOwnerEmail();
  await revokeNeonShareLink(linkId);
  revalidatePath("/app");
  return loadNeonSnapshot(email);
}
