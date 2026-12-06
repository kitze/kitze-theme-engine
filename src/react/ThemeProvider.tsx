import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  MEDIA_DARK_QUERY,
  THEME_STORAGE_KEY,
  applyThemeToDocument,
  getSystemTheme,
  parseStoredTheme,
  readStoredTheme,
  resolveTheme,
  writeStoredTheme,
  type ResolvedTheme,
  type ThemeAttribute,
  type ThemeColors,
  type ThemeMode,
  type ThemeStorage,
} from "../core";

export type ThemeUpdater = ThemeMode | ((previous: ThemeMode) => ThemeMode);

export interface ThemeContextValue {
  /** User-selected theme preference (`"light" | "dark" | "system"`). */
  theme: ThemeMode;
  /** Effective theme applied to the document (`"light" | "dark"`). */
  resolvedTheme: ResolvedTheme;
  /** Current OS / browser color scheme (`"light" | "dark"`). */
  systemTheme: ResolvedTheme;
  /** Update and persist the active theme preference. */
  setTheme: (next: ThemeUpdater) => void;
  /** Toggle between `"light"` and `"dark"` based on the current `resolvedTheme`. */
  toggleTheme: () => void;
  /** `false` during SSR and initial hydration pass, `true` once mounted on the client. */
  mounted: boolean;
}

export interface ThemeProviderProps {
  children: ReactNode;
  /** Default theme when no value is persisted in storage. Default: `"system"`. */
  defaultTheme?: ThemeMode;
  /** Storage key used for persistence and cross-tab sync. Default: `"theme"`. */
  storageKey?: string;
  /** DOM target mode (`"class"` toggles `.dark`, or any `data-*` attribute). Default: `"class"`. */
  attribute?: ThemeAttribute;
  /** Optional `<meta name="theme-color">` values synced automatically with `resolvedTheme`. */
  colors?: ThemeColors;
  /** Sync `document.documentElement.style.colorScheme`. Default: `true`. */
  enableColorScheme?: boolean;
  /** Temporarily disable CSS transitions during theme switches. Default: `false`. */
  disableTransitionOnChange?: boolean;
  /** Override resolved theme (for example on a specific route or marketing section). */
  forcedTheme?: ResolvedTheme;
  /** Custom storage backend (defaults to `window.localStorage`). Pass `null` to disable persistence. */
  storage?: ThemeStorage | null;
  /** Callback invoked whenever the resolved or selected theme updates on the client. */
  onThemeChange?: (state: {
    theme: ThemeMode;
    resolvedTheme: ResolvedTheme;
  }) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({
  children,
  defaultTheme = "system",
  storageKey = THEME_STORAGE_KEY,
  attribute = "class",
  colors,
  enableColorScheme = true,
  disableTransitionOnChange = false,
  forcedTheme,
  storage,
  onThemeChange,
}: ThemeProviderProps) {
  const [theme, setThemeState] = useState<ThemeMode>(defaultTheme);
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>("light");
  const [mounted, setMounted] = useState(false);

  const hasAppliedOnceRef = useRef(false);
  const onThemeChangeRef = useRef(onThemeChange);
  onThemeChangeRef.current = onThemeChange;

  const lightColor = colors?.light;
  const darkColor = colors?.dark;
  const stableColors = useMemo<ThemeColors | undefined>(
    () =>
      lightColor !== undefined && darkColor !== undefined
        ? { light: lightColor, dark: darkColor }
        : undefined,
    [lightColor, darkColor],
  );

  // Hydrate persisted preference and OS theme after mount (SSR-safe).
  useEffect(() => {
    const initialSystem = getSystemTheme();
    const initialTheme = readStoredTheme(storageKey, defaultTheme, storage);
    setSystemTheme(initialSystem);
    setThemeState(initialTheme);
    setMounted(true);
  }, [storageKey, defaultTheme, storage]);

  // Listen to OS prefers-color-scheme changes.
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const media = window.matchMedia(MEDIA_DARK_QUERY);
    setSystemTheme(media.matches ? "dark" : "light");

    const onChange = (event: MediaQueryListEvent) => {
      setSystemTheme(event.matches ? "dark" : "light");
    };

    if (typeof media.addEventListener === "function") {
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    }
    if (typeof media.addListener === "function") {
      media.addListener(onChange);
      return () => media.removeListener(onChange);
    }
    return undefined;
  }, []);

  // Cross-tab localStorage sync.
  useEffect(() => {
    if (typeof window === "undefined" || storage === null) {
      return;
    }
    const onStorage = (event: StorageEvent) => {
      if (event.key === null) {
        setThemeState(defaultTheme);
        return;
      }
      if (event.key !== storageKey) {
        return;
      }
      setThemeState(parseStoredTheme(event.newValue, defaultTheme));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [storageKey, defaultTheme, storage]);

  const resolvedTheme: ResolvedTheme =
    forcedTheme ?? resolveTheme(theme, systemTheme);

  // Apply theme to DOM whenever resolvedTheme or DOM config changes after mount.
  useEffect(() => {
    if (!mounted) {
      return;
    }
    const shouldDisableTransitions =
      disableTransitionOnChange && hasAppliedOnceRef.current;

    applyThemeToDocument(resolvedTheme, {
      attribute,
      colors: stableColors,
      enableColorScheme,
      disableTransitionOnChange: shouldDisableTransitions,
    });
    hasAppliedOnceRef.current = true;
    onThemeChangeRef.current?.({ theme, resolvedTheme });
  }, [
    mounted,
    theme,
    resolvedTheme,
    attribute,
    stableColors,
    enableColorScheme,
    disableTransitionOnChange,
  ]);

  const setTheme = useCallback(
    (next: ThemeUpdater) => {
      setThemeState((previous) => {
        const resolved = typeof next === "function" ? next(previous) : next;
        const normalized = parseStoredTheme(resolved, defaultTheme);
        writeStoredTheme(normalized, storageKey, storage);
        return normalized;
      });
    },
    [defaultTheme, storageKey, storage],
  );

  const toggleTheme = useCallback(() => {
    const next: ResolvedTheme = resolvedTheme === "dark" ? "light" : "dark";
    setTheme(next);
  }, [resolvedTheme, setTheme]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      resolvedTheme,
      systemTheme,
      setTheme,
      toggleTheme,
      mounted,
    }),
    [theme, resolvedTheme, systemTheme, setTheme, toggleTheme, mounted],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useOptionalTheme(): ThemeContextValue | null {
  return useContext(ThemeContext);
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return ctx;
}
