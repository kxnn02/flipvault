import {
  calculateOverviewMetrics,
  summarizeDeal,
} from "@/lib/domain/calculations";
import { createDemoSeedSnapshot } from "@/lib/domain/seed";
import type {
  Deal,
  DealSummary,
  OverviewMetrics,
  StockViewMode,
  WorkspaceSnapshot,
} from "@/lib/domain/types";
import {
  getBrowserLocalStorage,
  type KeyValueStorage,
} from "./storage-adapter";

export const DEMO_WORKSPACE_STORAGE_KEY = "flipvault:demo:workspace:v1";

export interface DemoWorkspaceRepositoryOptions {
  storage?: KeyValueStorage;
  now?: () => Date;
}

export interface DemoWorkspaceRepository {
  loadSnapshot(): WorkspaceSnapshot;
  listInStockSummaries(): DealSummary[];
  listClosedDeals(): Deal[];
  getOverviewMetrics(): OverviewMetrics;
  setStockViewMode(mode: StockViewMode): WorkspaceSnapshot;
  resetDemo(): WorkspaceSnapshot;
}

function isValidSnapshot(value: unknown): value is WorkspaceSnapshot {
  if (!value || typeof value !== "object") {
    return false;
  }
  const candidate = value as Partial<WorkspaceSnapshot>;
  return (
    candidate.version === 1 &&
    Array.isArray(candidate.deals) &&
    typeof candidate.settings === "object" &&
    candidate.settings !== null &&
    typeof candidate.preferences === "object" &&
    candidate.preferences !== null
  );
}

export function createDemoWorkspaceRepository(
  options: DemoWorkspaceRepositoryOptions = {}
): DemoWorkspaceRepository {
  const storage = options.storage ?? getBrowserLocalStorage();
  const now = options.now ?? (() => new Date());

  function saveSnapshot(snapshot: WorkspaceSnapshot): WorkspaceSnapshot {
    storage.setItem(DEMO_WORKSPACE_STORAGE_KEY, JSON.stringify(snapshot));
    return snapshot;
  }

  function loadSnapshot(): WorkspaceSnapshot {
    const raw = storage.getItem(DEMO_WORKSPACE_STORAGE_KEY);
    if (raw) {
      try {
        const parsed: unknown = JSON.parse(raw);
        if (isValidSnapshot(parsed)) {
          return parsed;
        }
      } catch {
        // Fall through and re-seed cleanly on corrupt storage
      }
    }

    const seeded = createDemoSeedSnapshot(now());
    return saveSnapshot(seeded);
  }

  function listInStockSummaries(): DealSummary[] {
    const snapshot = loadSnapshot();
    const currentNow = now();
    return snapshot.deals
      .filter((deal) => deal.status === "in_stock")
      .map((deal) => summarizeDeal(deal, currentNow, snapshot.settings));
  }

  function listClosedDeals(): Deal[] {
    return loadSnapshot().deals.filter((deal) => deal.status !== "in_stock");
  }

  function getOverviewMetrics(): OverviewMetrics {
    const snapshot = loadSnapshot();
    const currentNow = now();
    const summaries = snapshot.deals
      .filter((deal) => deal.status === "in_stock")
      .map((deal) => summarizeDeal(deal, currentNow, snapshot.settings));
    return calculateOverviewMetrics(summaries, snapshot.settings);
  }

  function setStockViewMode(mode: StockViewMode): WorkspaceSnapshot {
    const snapshot = loadSnapshot();
    const updated: WorkspaceSnapshot = {
      ...snapshot,
      preferences: {
        ...snapshot.preferences,
        stockViewMode: mode,
      },
    };
    return saveSnapshot(updated);
  }

  function resetDemo(): WorkspaceSnapshot {
    storage.removeItem(DEMO_WORKSPACE_STORAGE_KEY);
    const seeded = createDemoSeedSnapshot(now());
    return saveSnapshot(seeded);
  }

  return {
    loadSnapshot,
    listInStockSummaries,
    listClosedDeals,
    getOverviewMetrics,
    setStockViewMode,
    resetDemo,
  };
}
