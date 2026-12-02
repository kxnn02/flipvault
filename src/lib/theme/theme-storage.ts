import type { ThemeMode } from "@/lib/domain/types";
import {
  getBrowserLocalStorage,
  type KeyValueStorage,
} from "@/lib/repository/storage-adapter";

export const THEME_STORAGE_KEY = "flipvault:theme";
export const DEFAULT_THEME_MODE: ThemeMode = "light";

export function isThemeMode(value: unknown): value is ThemeMode {
  return value === "light" || value === "dark";
}

export function readThemePreference(
  storage: KeyValueStorage = getBrowserLocalStorage()
): ThemeMode {
  const stored = storage.getItem(THEME_STORAGE_KEY);
  return isThemeMode(stored) ? stored : DEFAULT_THEME_MODE;
}

export function writeThemePreference(
  mode: ThemeMode,
  storage: KeyValueStorage = getBrowserLocalStorage()
): void {
  storage.setItem(THEME_STORAGE_KEY, mode);
}
