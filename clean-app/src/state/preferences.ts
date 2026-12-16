import { useSyncExternalStore } from 'react';
import type { LocaleCode, ThemeMode } from '../types/tool';
import { DEFAULT_LOCALE, isValidLocale, parseRoutePath } from '../utils/router';

export const STORAGE_KEYS = {
  theme: 'jk_theme',
  locale: 'jk_locale',
  sidebarCollapsed: 'jk_sidebar_collapsed',
  favorites: 'jk_favorites',
  recents: 'jk_recents'
} as const;

export interface PreferencesSnapshot {
  theme: ThemeMode;
  resolvedTheme: 'light' | 'dark';
  locale: LocaleCode;
  sidebarCollapsed: boolean;
}

const listeners = new Set<() => void>();

function safeStorageGet(key: string): string | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function safeStorageSet(key: string, value: string): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage quota or private-mode failures
  }
}

export function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function resolveTheme(mode: ThemeMode): 'light' | 'dark' {
  if (mode === 'dark') return 'dark';
  if (mode === 'light') return 'light';
  return getSystemPrefersDark() ? 'dark' : 'light';
}

export function getTheme(): ThemeMode {
  const saved = safeStorageGet(STORAGE_KEYS.theme);
  if (saved === 'light' || saved === 'dark' || saved === 'system') {
    return saved;
  }
  return 'light';
}

export function getSavedLocale(): LocaleCode {
  const saved = safeStorageGet(STORAGE_KEYS.locale);
  if (isValidLocale(saved)) {
    return saved;
  }
  if (typeof document !== 'undefined') {
    const htmlLang = document.documentElement.lang;
    if (isValidLocale(htmlLang)) return htmlLang;
  }
  return DEFAULT_LOCALE;
}

export function getSidebarCollapsed(): boolean {
  return safeStorageGet(STORAGE_KEYS.sidebarCollapsed) === '1';
}

function buildSnapshot(): PreferencesSnapshot {
  const theme = getTheme();
  return {
    theme,
    resolvedTheme: resolveTheme(theme),
    locale: getSavedLocale(),
    sidebarCollapsed: getSidebarCollapsed()
  };
}

let cachedSnapshot: PreferencesSnapshot = buildSnapshot();

function notifyListeners(): void {
  cachedSnapshot = buildSnapshot();
  for (const listener of listeners) {
    listener();
  }
}

export function applyThemeToDom(mode: ThemeMode): 'light' | 'dark' {
  const resolved = resolveTheme(mode);
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = resolved;
  }
  return resolved;
}

export function applyLocaleToDom(locale: LocaleCode): void {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = locale;
  }
}

export function setTheme(mode: ThemeMode): void {
  safeStorageSet(STORAGE_KEYS.theme, mode);
  applyThemeToDom(mode);
  notifyListeners();
}

export function toggleLightDarkTheme(): ThemeMode {
  const currentResolved = resolveTheme(getTheme());
  const next: ThemeMode = currentResolved === 'dark' ? 'light' : 'dark';
  setTheme(next);
  return next;
}

export function setSavedLocale(locale: LocaleCode): void {
  safeStorageSet(STORAGE_KEYS.locale, locale);
  applyLocaleToDom(locale);
  notifyListeners();
}

export function setSidebarCollapsed(collapsed: boolean): void {
  safeStorageSet(STORAGE_KEYS.sidebarCollapsed, collapsed ? '1' : '0');
  notifyListeners();
}

let mediaBound = false;

export function bootPreferences(): PreferencesSnapshot {
  const theme = getTheme();
  applyThemeToDom(theme);

  let initialLocale = getSavedLocale();
  if (typeof window !== 'undefined') {
    const parsed = parseRoutePath(window.location.pathname, initialLocale);
    if (parsed.locale !== initialLocale) {
      initialLocale = parsed.locale;
      safeStorageSet(STORAGE_KEYS.locale, initialLocale);
    }
  }
  applyLocaleToDom(initialLocale);

  if (!mediaBound && typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    mediaBound = true;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener?.('change', () => {
      if (getTheme() === 'system') {
        applyThemeToDom('system');
        notifyListeners();
      }
    });
  }

  cachedSnapshot = buildSnapshot();
  return cachedSnapshot;
}

export function subscribePreferences(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getPreferencesSnapshot(): PreferencesSnapshot {
  return cachedSnapshot;
}

export function usePreferences(): PreferencesSnapshot {
  return useSyncExternalStore(subscribePreferences, getPreferencesSnapshot, getPreferencesSnapshot);
}

export function clearAllLocalData(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('jk_')) {
          keysToRemove.push(key);
        }
      }
      for (const key of keysToRemove) {
        localStorage.removeItem(key);
      }
    }
  } catch {
    // Ignore storage failures
  }

  applyThemeToDom('light');
  applyLocaleToDom(DEFAULT_LOCALE);
  notifyListeners();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('jk-local-data-cleared'));
  }
}
