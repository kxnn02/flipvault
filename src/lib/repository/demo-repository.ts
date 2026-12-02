import {
  calculateOverviewMetrics,
  isClosedDeal,
  summarizeDeal,
} from "@/lib/domain/calculations";
import { createDemoSeedSnapshot } from "@/lib/domain/seed";
import type {
  ClosedDeal,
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
  listInStockSummaries(at?: Date): DealSummary[];
  listClosedDeals(): ClosedDeal[];
  getOverviewMetrics(at?: Date): OverviewMetrics;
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

  function listInStockSummaries(at: Date = now()): DealSummary[] {
    const snapshot = loadSnapshot();
    return snapshot.deals
      .filter((deal) => deal.status === "in_stock")
      .map((deal) => summarizeDeal(deal, at, snapshot.settings));
  }

  function listClosedDeals(): ClosedDeal[] {
    return loadSnapshot().deals.filter(isClosedDeal);
  }

  function getOverviewMetrics(at: Date = now()): OverviewMetrics {
    const snapshot = loadSnapshot();
    const summaries = snapshot.deals
      .filter((deal) => deal.status === "in_stock")
      .map((deal) => summarizeDeal(deal, at, snapshot.settings));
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
