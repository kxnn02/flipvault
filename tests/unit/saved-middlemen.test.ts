import { describe, expect, it } from "vitest";
import type { FlipVaultDb } from "@/lib/db";
import { workspaceSettings } from "@/lib/db/schema";
import {
  DEFAULT_WORKSPACE_SETTINGS,
  DEMO_DEFAULT_SAVED_MIDDLEMEN,
} from "@/lib/domain/seed";
import { buildWorkspaceJson } from "@/lib/domain/templates";
import {
  createDemoWorkspaceRepository,
  DEMO_WORKSPACE_STORAGE_KEY,
} from "@/lib/repository/demo-repository";
import {
  loadNeonSnapshot,
  updateNeonSettings,
} from "@/lib/repository/neon-repository";
import { createMemoryStorage } from "@/lib/repository/storage-adapter";

const FIXED_NOW = new Date("2026-04-10T12:00:00.000Z");

describe("Saved Middlemen directory (domain & demo repository)", () => {
  it("defaults live workspace settings to an empty savedMiddlemen list and seeds synthetic presets in /demo", () => {
    expect(DEFAULT_WORKSPACE_SETTINGS.savedMiddlemen).toEqual([]);
    expect(DEMO_DEFAULT_SAVED_MIDDLEMEN.length).toBeGreaterThanOrEqual(2);
    for (const entry of DEMO_DEFAULT_SAVED_MIDDLEMEN) {
      expect(entry.id.trim().length).toBeGreaterThan(0);
      expect(entry.name.trim().length).toBeGreaterThan(0);
      expect(entry.fbProfileUrl).toMatch(/^https:\/\/fb\.com\/.+\.demo$/);
    }

    const storage = createMemoryStorage();
    const repo = createDemoWorkspaceRepository({
      storage,
      now: () => FIXED_NOW,
    });
    const snapshot = repo.loadSnapshot();
    expect(snapshot.settings.savedMiddlemen).toEqual(
      DEMO_DEFAULT_SAVED_MIDDLEMEN
    );
  });

  it("adds, edits, and removes saved middlemen and persists across reloads + JSON backup", () => {
    const storage = createMemoryStorage();
    const repo = createDemoWorkspaceRepository({
      storage,
      now: () => FIXED_NOW,
    });

    const initial = repo.loadSnapshot().settings.savedMiddlemen;
    const added = [
      ...initial,
      {
        id: "mm-custom-1",
        name: "  Admin Kyla MM  ",
        fbProfileUrl: "  https://www.facebook.com/mm.kyla.demo  ",
      },
    ];
    repo.updateSettings({ savedMiddlemen: added });

    const reloaded = createDemoWorkspaceRepository({
      storage,
      now: () => FIXED_NOW,
    });
    const afterAdd = reloaded.loadSnapshot();
    expect(afterAdd.settings.savedMiddlemen).toHaveLength(initial.length + 1);
    expect(afterAdd.settings.savedMiddlemen.at(-1)).toEqual({
      id: "mm-custom-1",
      name: "Admin Kyla MM",
      fbProfileUrl: "https://www.facebook.com/mm.kyla.demo",
    });

    // Edit existing entry
    const edited = afterAdd.settings.savedMiddlemen.map((entry) =>
      entry.id === "mm-custom-1"
        ? {
            ...entry,
            name: "Admin Kyla (Backup)",
            fbProfileUrl: "https://fb.com/mm.kyla.backup.demo",
          }
        : entry
    );
    reloaded.updateSettings({ savedMiddlemen: edited });
    expect(
      reloaded
        .loadSnapshot()
        .settings.savedMiddlemen.find((e) => e.id === "mm-custom-1")
    ).toEqual({
      id: "mm-custom-1",
      name: "Admin Kyla (Backup)",
      fbProfileUrl: "https://fb.com/mm.kyla.backup.demo",
    });

    // JSON backup carries savedMiddlemen automatically
    const backup = JSON.parse(
      buildWorkspaceJson(reloaded.loadSnapshot(), FIXED_NOW)
    ) as { settings: { savedMiddlemen: unknown[] } };
    expect(backup.settings.savedMiddlemen).toHaveLength(initial.length + 1);

    // Remove entry
    reloaded.updateSettings({
      savedMiddlemen: reloaded
        .loadSnapshot()
        .settings.savedMiddlemen.filter((e) => e.id !== "mm-custom-1"),
    });
    expect(reloaded.loadSnapshot().settings.savedMiddlemen).toEqual(initial);
  });

  it("rejects blank names, empty IDs, and non-https URLs at the repository boundary", () => {
    const storage = createMemoryStorage();
    const repo = createDemoWorkspaceRepository({
      storage,
      now: () => FIXED_NOW,
    });

    expect(() =>
      repo.updateSettings({
        savedMiddlemen: [
          {
            id: "mm-1",
            name: "   ",
            fbProfileUrl: "https://fb.com/mm.valid.demo",
          },
        ],
      })
    ).toThrow(/name is required/i);

    expect(() =>
      repo.updateSettings({
        savedMiddlemen: [
          {
            id: "   ",
            name: "Admin Valid",
            fbProfileUrl: "https://fb.com/mm.valid.demo",
          },
        ],
      })
    ).toThrow(/id is required/i);

    for (const badUrl of [
      "",
      "http://fb.com/insecure.mm",
      "javascript:alert(1)",
      "not-a-url",
    ]) {
      expect(() =>
        repo.updateSettings({
          savedMiddlemen: [
            {
              id: "mm-bad",
              name: "Admin Bad",
              fbProfileUrl: badUrl,
            },
          ],
        })
      ).toThrow(/https:\/\//i);
    }

    expect(() =>
      repo.updateSettings({
        savedMiddlemen: [
          {
            id: "mm-dup",
            name: "Admin One",
            fbProfileUrl: "https://fb.com/mm.one.demo",
          },
          {
            id: "mm-dup",
            name: "Admin Two",
            fbProfileUrl: "https://fb.com/mm.two.demo",
          },
        ],
      })
    ).toThrow(/duplicate middleman id/i);
  });

  it("hydrates legacy localStorage snapshots lacking savedMiddlemen without discarding user deals", () => {
    const storage = createMemoryStorage();
    const repo = createDemoWorkspaceRepository({
      storage,
      now: () => FIXED_NOW,
    });
    const current = repo.loadSnapshot();
    const legacySettings = { ...current.settings } as Record<string, unknown>;
    delete legacySettings.savedMiddlemen;

    storage.setItem(
      DEMO_WORKSPACE_STORAGE_KEY,
      JSON.stringify({
        ...current,
        settings: legacySettings,
      })
    );

    const hydrated = repo.loadSnapshot();
    expect(hydrated.deals).toHaveLength(current.deals.length);
    expect(hydrated.settings.savedMiddlemen).toEqual(
      DEMO_DEFAULT_SAVED_MIDDLEMEN
    );
  });
});

describe("Saved Middlemen directory (Neon repository)", () => {
  function createSettingsFakeDb() {
    let settingsRow: Record<string, unknown> = {
      id: "ws-1",
      ownerEmail: "owner@flipvault.app",
      budgetCap: 5000,
      defaultMmFeeBuy: 50,
      defaultTransferFeeOut: 10,
      defaultTransferFeeIn: 10,
      agingWarnDays: 3,
      agingUrgentDays: 5,
      nextDealSeq: 1,
      stockViewMode: "cards",
      currentOwnerFbUrl: "",
      savedMiddlemen: [],
      updatedAt: FIXED_NOW,
    };

    const db = {
      select: () => ({
        from: (table: unknown) => {
          if (table === workspaceSettings) {
            return {
              where: () => ({
                limit: async () => [settingsRow],
              }),
            };
          }
          return {
            orderBy: async () => [],
            then: (resolve: (rows: unknown[]) => void) => resolve([]),
          };
        },
      }),
      update: () => ({
        set: (values: Record<string, unknown>) => ({
          where: async () => {
            settingsRow = { ...settingsRow, ...values };
          },
        }),
      }),
    } as unknown as FlipVaultDb;

    return { db };
  }

  it("loads and persists validated savedMiddlemen through Neon repository", async () => {
    const { db } = createSettingsFakeDb();
    const initial = await loadNeonSnapshot("owner@flipvault.app", db, null);
    expect(initial.settings.savedMiddlemen).toEqual([]);

    await updateNeonSettings(
      "owner@flipvault.app",
      {
        savedMiddlemen: [
          {
            id: "mm-live-1",
            name: "  Admin Marco MM  ",
            fbProfileUrl: "  https://fb.com/mm.marco.live  ",
          },
        ],
      },
      db
    );

    const after = await loadNeonSnapshot("owner@flipvault.app", db, null);
    expect(after.settings.savedMiddlemen).toEqual([
      {
        id: "mm-live-1",
        name: "Admin Marco MM",
        fbProfileUrl: "https://fb.com/mm.marco.live",
      },
    ]);
  });

  it("rejects invalid savedMiddlemen at the Neon repository boundary", async () => {
    const { db } = createSettingsFakeDb();

    await expect(
      updateNeonSettings(
        "owner@flipvault.app",
        {
          savedMiddlemen: [
            {
              id: "mm-bad",
              name: "Admin Bad",
              fbProfileUrl: "http://fb.com/insecure",
            },
          ],
        },
        db
      )
    ).rejects.toThrow(/https:\/\//i);

    await expect(
      updateNeonSettings(
        "owner@flipvault.app",
        {
          savedMiddlemen: [
            {
              id: "mm-blank",
              name: "   ",
              fbProfileUrl: "https://fb.com/valid",
            },
          ],
        },
        db
      )
    ).rejects.toThrow(/name is required/i);
  });
});
