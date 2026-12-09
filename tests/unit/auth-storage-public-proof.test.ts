import { getTableConfig } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import {
  evaluateOwnerSession,
  extractForwardableSetCookies,
  hasAuthCookie,
  isValidAuthProxyPath,
  stripDomainFromSetCookie,
} from "@/lib/auth/owner-guard";
import { redirectIfAuthenticatedOwner } from "@/lib/auth/server";
import {
  deals,
  ownerChainEntries,
  proofFiles,
  shareLinks,
  tradeLegs,
  trades,
  workspaceSettings,
} from "@/lib/db/schema";
import type { FlipVaultDb } from "@/lib/db";
import { calculateOverviewMetrics } from "@/lib/domain/calculations";
import { createDemoSeedSnapshot } from "@/lib/domain/seed";
import { MAX_PROOF_FILE_BYTES } from "@/lib/domain/storage-validation";
import { loadPublicProofPack } from "@/lib/proof/public-proof";
import {
  deleteNeonDeal,
  removeNeonProofFile,
} from "@/lib/repository/neon-repository";
import { confirmUploadOrCleanup } from "@/lib/repository/workspace-adapter";
import {
  createInMemoryStorageProvider,
  isS3Configured,
} from "@/lib/storage/storage-provider";

const BASE_TIME = new Date("2026-04-10T12:00:00.000Z");

describe("Owner Auth, Drizzle Schema, S3 StorageProvider & Public Proof Redaction", () => {
  it("admits only OWNER_EMAIL (case-insensitive) and rejects missing or non-owner sessions", () => {
    expect(evaluateOwnerSession(null, "owner@flipvault.app")).toEqual({
      ok: false,
      reason: "unauthenticated",
    });

    expect(
      evaluateOwnerSession(
        { user: { email: "owner@flipvault.app" } },
        undefined
      )
    ).toEqual({
      ok: false,
      reason: "unconfigured",
    });

    expect(
      evaluateOwnerSession(
        { user: { email: "intruder@gmail.com" } },
        "owner@flipvault.app"
      )
    ).toEqual({
      ok: false,
      reason: "forbidden",
      email: "intruder@gmail.com",
    });

    expect(
      evaluateOwnerSession(
        { user: { email: "  OWNER@FlipVault.app " } },
        "owner@flipvault.app"
      )
    ).toEqual({
      ok: true,
      email: "owner@flipvault.app",
    });
  });

  it("defines all 7 Drizzle tables with partial unique index for active deals and cascading deletes", () => {
    const tables = [
      workspaceSettings,
      deals,
      trades,
      tradeLegs,
      ownerChainEntries,
      proofFiles,
      shareLinks,
    ];
    expect(tables).toHaveLength(7);

    const dealsConfig = getTableConfig(deals);
    expect(
      dealsConfig.indexes.some(
        (idx) => idx.config.name === "deals_active_login_username_uidx" && idx.config.unique
      )
    ).toBe(true);

    const proofConfig = getTableConfig(proofFiles);
    expect(proofConfig.foreignKeys).toHaveLength(1);
    expect(proofConfig.foreignKeys[0].onDelete).toBe("cascade");
  });

  it("enforces MIME type and 10 MB size limit on StorageProvider presigned PUT URLs", async () => {
    const provider = createInMemoryStorageProvider();

    const validUrl = await provider.createPresignedPutUrl({
      storageKey: "proofs/fv-012/skin.png",
      mimeType: "image/png",
      fileSizeBytes: 256_000,
    });
    expect(validUrl).toContain("proofs%2Ffv-012%2Fskin.png");

    await expect(
      provider.createPresignedPutUrl({
        storageKey: "proofs/fv-012/bad.exe",
        mimeType: "application/octet-stream",
        fileSizeBytes: 1024,
      })
    ).rejects.toThrow(/PNG, JPEG, WebP, or PDF/i);

    await expect(
      provider.createPresignedPutUrl({
        storageKey: "proofs/fv-012/huge.png",
        mimeType: "image/png",
        fileSizeBytes: MAX_PROOF_FILE_BYTES + 1,
      })
    ).rejects.toThrow(/10 MB/i);

    const prevEndpoint = process.env.AWS_ENDPOINT_URL_S3;
    const prevKey = process.env.AWS_ACCESS_KEY_ID;
    const prevSecret = process.env.AWS_SECRET_ACCESS_KEY;
    process.env.AWS_ENDPOINT_URL_S3 = "https://storage.ap-southeast-1.aws.neon.tech";
    process.env.AWS_ACCESS_KEY_ID = "test-key";
    process.env.AWS_SECRET_ACCESS_KEY = "test-secret";
    expect(isS3Configured()).toBe(true);
    process.env.AWS_ENDPOINT_URL_S3 = prevEndpoint;
    process.env.AWS_ACCESS_KEY_ID = prevKey;
    process.env.AWS_SECRET_ACCESS_KEY = prevSecret;
  });

  it("rejects unknown, expired, and revoked /p/[token] links and redacts all private fields", async () => {
    const fakeStorage = createInMemoryStorageProvider();
    const recordWithExtraFields = {
      dealCode: "FV-012",
      currentRank: "Ascendant 1",
      peakRank: "Immortal 1",
      highlightNote: "Kuronami Bundle",
      bannerVariant: "skin-1" as const,
      flags: { wtr: true, receipts: true, cleanPremier: true },
      ownerChain: [
        {
          id: "own-1",
          position: 1,
          ownerName: "First Owner",
          fbProfileUrl: "https://fb.com/owner.first",
        },
      ],
      proofFiles: [
        {
          id: "pf-1",
          category: "skin_image" as const,
          displayName: "Skin.png",
          mimeType: "image/png",
          fileSizeBytes: 245_000,
          storageKey: "proofs/fv-012/skin.png",
        },
      ],
      expiresAt: new Date(BASE_TIME.getTime() + 86_400_000).toISOString(),
      revokedAt: null as string | null,
      // Simulate extra fields that must never survive the redaction boundary
      loginUsername: "secret_riot_login",
      boundEmail: "secret.hold@gmail.com",
      buyPrice: 1560,
      targetSellPrice: 2150,
      actualSellPrice: 2200,
      refundNote: "Internal secret note",
    };

    const valid = await loadPublicProofPack("valid-token", {
      findByToken: async () => recordWithExtraFields,
      storageProvider: fakeStorage,
      now: () => BASE_TIME,
    });
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      const serialized = JSON.stringify(valid.payload);
      expect(serialized).toContain("FV-012");
      expect(serialized).toContain("Ascendant 1");
      expect(serialized).toContain("https://fb.com/owner.first");
      expect(serialized).not.toContain("secret_riot_login");
      expect(serialized).not.toContain("secret.hold@gmail.com");
      expect(serialized).not.toContain("1560");
      expect(serialized).not.toContain("2150");
      expect(serialized).not.toContain("2200");
      expect(serialized).not.toContain("Internal secret note");
      expect(Object.keys(valid.payload).sort()).toEqual([
        "bannerVariant",
        "currentRank",
        "dealCode",
        "expiresAt",
        "flags",
        "highlightNote",
        "ownerChain",
        "peakRank",
        "proofFiles",
      ]);
    }

    const uncheckedProof = await loadPublicProofPack("unchecked-token", {
      findByToken: async () => ({
        ...recordWithExtraFields,
        currentRank: "Unchecked",
        peakRank: "Unchecked",
      }),
      storageProvider: fakeStorage,
      now: () => BASE_TIME,
    });
    expect(uncheckedProof.ok).toBe(true);
    if (uncheckedProof.ok) {
      expect(uncheckedProof.payload.currentRank).toBe("Unchecked");
      expect(uncheckedProof.payload.peakRank).toBe("Unchecked");
    }

    const notFound = await loadPublicProofPack("missing", {
      findByToken: async () => null,
      storageProvider: fakeStorage,
      now: () => BASE_TIME,
    });
    expect(notFound).toEqual({ ok: false, reason: "not_found" });

    const expired = await loadPublicProofPack("expired-token", {
      findByToken: async () => ({
        ...recordWithExtraFields,
        expiresAt: new Date(BASE_TIME.getTime() - 1000).toISOString(),
      }),
      storageProvider: fakeStorage,
      now: () => BASE_TIME,
    });
    expect(expired).toEqual({ ok: false, reason: "expired" });

    const revoked = await loadPublicProofPack("revoked-token", {
      findByToken: async () => ({
        ...recordWithExtraFields,
        revokedAt: BASE_TIME.toISOString(),
      }),
      storageProvider: fakeStorage,
      now: () => BASE_TIME,
    });
    expect(revoked).toEqual({ ok: false, reason: "revoked" });
  });

  it("validates auth proxy path segments, deletes S3 objects on Neon deal/proof removal, and respects PHT month boundaries", async () => {
    expect(isValidAuthProxyPath(["get-session"])).toBe(true);
    expect(isValidAuthProxyPath(["sign-in", "social"])).toBe(true);
    expect(isValidAuthProxyPath([])).toBe(false);
    expect(isValidAuthProxyPath(["..", "admin"])).toBe(false);
    expect(isValidAuthProxyPath(["foo?bar=1"])).toBe(false);

    expect(
      stripDomainFromSetCookie(
        "__Secure-neon-auth.session_token=abc; Domain=.neon.tech; Path=/; HttpOnly; Secure; SameSite=None"
      )
    ).toBe(
      "__Secure-neon-auth.session_token=abc; Path=/; HttpOnly; Secure; SameSite=None"
    );

    const cookieHeaders = new Headers();
    cookieHeaders.append(
      "set-cookie",
      "__Secure-neon-auth.session_token=tok1; domain=example.com; Path=/; HttpOnly; Secure; SameSite=None"
    );
    cookieHeaders.append(
      "set-cookie",
      "__Secure-neon-auth.session_challenge=tok2; Domain=.neonauth.aws.neon.tech; Path=/; HttpOnly"
    );
    expect(extractForwardableSetCookies(cookieHeaders)).toEqual([
      "__Secure-neon-auth.session_token=tok1; Path=/; HttpOnly; Secure; SameSite=None",
      "__Secure-neon-auth.session_challenge=tok2; Path=/; HttpOnly",
    ]);

    // Fake minimal Drizzle DB verifying deleteNeonDeal & removeNeonProofFile invoke StorageProvider.deleteObject
    const fakeStorage = createInMemoryStorageProvider();
    const deletedDealIds: string[] = [];
    const deletedProofIds: string[] = [];
    const fakeDb = {
      select() {
        return {
          from(table: unknown) {
            return {
              where() {
                if (table === proofFiles) {
                  return Promise.resolve([
                    { id: "pf-1", storageKey: "proofs/fv-001/skin.png" },
                  ]);
                }
                return {
                  limit: () =>
                    Promise.resolve([
                      { id: "pf-1", storageKey: "proofs/fv-001/skin.png" },
                    ]),
                };
              },
            };
          },
        };
      },
      delete(table: unknown) {
        return {
          where() {
            if (table === deals) deletedDealIds.push("deal-1");
            if (table === proofFiles) deletedProofIds.push("pf-1");
            return Promise.resolve();
          },
        };
      },
    } as unknown as FlipVaultDb;

    // removeNeonProofFile uses .select().from().where().limit(1)
    const fakeDbForProof = {
      select() {
        return {
          from() {
            return {
              where() {
                return {
                  limit: () =>
                    Promise.resolve([
                      { id: "pf-1", storageKey: "proofs/fv-001/single.png" },
                    ]),
                };
              },
            };
          },
        };
      },
      delete: fakeDb.delete,
    } as unknown as FlipVaultDb;

    await removeNeonProofFile("deal-1", "pf-1", fakeStorage, fakeDbForProof);
    await deleteNeonDeal("deal-1", fakeStorage, fakeDb);
    expect(fakeStorage.deletedKeys).toEqual([
      "proofs/fv-001/single.png",
      "proofs/fv-001/skin.png",
    ]);
    expect(deletedProofIds).toEqual(["pf-1"]);
    expect(deletedDealIds).toEqual(["deal-1"]);

    // 2026-04-30T16:30:00Z is 2026-05-01T00:30:00+08:00 (May in PHT)
    const phtMay1 = new Date("2026-04-30T16:30:00.000Z");
    const seed = createDemoSeedSnapshot(BASE_TIME);
    const soldInMayPht = {
      ...seed.deals[3],
      closedAt: phtMay1.toISOString(),
    };
    const metrics = calculateOverviewMetrics(
      [],
      seed.settings,
      [soldInMayPht],
      phtMay1
    );
    expect(metrics.thisMonthNetProfit).toBe(720);
  });

  it("cleans up orphaned S3 keys when proof DB confirmation fails without masking the error", async () => {
    const cleaned: string[] = [];

    const ok = await confirmUploadOrCleanup(
      "proofs/deal-1/skin.png",
      async () => "confirmed",
      async (key) => {
        cleaned.push(key);
      }
    );
    expect(ok).toBe("confirmed");
    expect(cleaned).toEqual([]);

    await expect(
      confirmUploadOrCleanup(
        "proofs/deal-1/orphan.png",
        async () => {
          throw new Error("DB constraint error");
        },
        async (key) => {
          cleaned.push(key);
        }
      )
    ).rejects.toThrow("DB constraint error");
    expect(cleaned).toEqual(["proofs/deal-1/orphan.png"]);

    await expect(
      confirmUploadOrCleanup(
        "proofs/deal-1/orphan-2.png",
        async () => {
          throw new Error("Primary confirm failure");
        },
        async () => {
          throw new Error("Cleanup network blip");
        }
      )
    ).rejects.toThrow("Primary confirm failure");
  });

  it("detects auth cookies for fast-path unauthenticated checks", () => {
    expect(hasAuthCookie([])).toBe(false);
    expect(hasAuthCookie([{ name: "theme" }])).toBe(false);
    expect(
      hasAuthCookie([{ name: "__Secure-neon-auth.session_token" }])
    ).toBe(true);
    expect(
      hasAuthCookie([{ name: "better-auth.session_token" }])
    ).toBe(true);
  });

  it("redirectIfAuthenticatedOwner redirects only when DB is configured and owner session is valid", async () => {
    const redirected: string[] = [];
    let guardCalls = 0;

    // Missing DATABASE_URL must not redirect (prevents /sign-in <-> /app loop)
    await redirectIfAuthenticatedOwner({
      isDbConfigured: () => false,
      getGuard: async () => {
        guardCalls++;
        return { ok: true, email: "owner@flipvault.app" };
      },
      redirectTo: (url) => redirected.push(url),
    });
    expect(redirected).toEqual([]);
    expect(guardCalls).toBe(0);

    // Non-owner or unauthenticated sessions stay on entry/sign-in
    await redirectIfAuthenticatedOwner({
      isDbConfigured: () => true,
      getGuard: async () => ({
        ok: false,
        reason: "forbidden",
        email: "other@gmail.com",
      }),
      redirectTo: (url) => redirected.push(url),
    });
    expect(redirected).toEqual([]);

    // Valid owner session with configured DB redirects to /app
    await redirectIfAuthenticatedOwner({
      isDbConfigured: () => true,
      getGuard: async () => ({ ok: true, email: "owner@flipvault.app" }),
      redirectTo: (url) => redirected.push(url),
    });
    expect(redirected).toEqual(["/app"]);
  });
});
