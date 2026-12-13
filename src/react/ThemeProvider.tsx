import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  MEDIA_DARK_QUERY,
  THEME_STORAGE_KEY,
  applyThemeToDocument,
  getSafeLocalStorage,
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

interface PendingWrite {
  id: number;
  theme: ThemeMode;
  storageKey: string;
  storage: ThemeStorage | null | undefined;
}

interface ThemeReducerState {
  theme: ThemeMode;
  pendingWrite: PendingWrite | null;
}

type ThemeAction =
  | { type: "sync"; theme: ThemeMode }
  | {
      type: "set";
      id: number;
      next: ThemeUpdater;
      defaultTheme: ThemeMode;
      storageKey: string;
      storage: ThemeStorage | null | undefined;
    };

function themeReducer(
  state: ThemeReducerState,
  action: ThemeAction,
): ThemeReducerState {
  if (action.type === "sync") {
    if (state.theme === action.theme && state.pendingWrite === null) {
      return state;
    }
    return { theme: action.theme, pendingWrite: null };
  }
  const resolved =
    typeof action.next === "function" ? action.next(state.theme) : action.next;
  const normalized = parseStoredTheme(resolved, action.defaultTheme);
  return {
    theme: normalized,
    pendingWrite: {
      id: action.id,
      theme: normalized,
      storageKey: action.storageKey,
      storage: action.storage,
    },
  };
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
  const [state, dispatch] = useReducer(themeReducer, {
    theme: defaultTheme,
    pendingWrite: null,
  });
  const theme = state.theme;

  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>("light");
  const [mounted, setMounted] = useState(false);

  const hasAppliedOnceRef = useRef(false);
  const hasLocalUpdateRef = useRef(false);
  const prevStorageIdentityRef = useRef({ storageKey, storage });
  const writeSeqRef = useRef(0);
  const lastWrittenIdRef = useRef(0);
  const prevDomConfigRef = useRef<{
    attribute: ThemeAttribute;
    enableColorScheme: boolean;
  } | null>(null);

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
    const storageIdentityChanged =
      prevStorageIdentityRef.current.storageKey !== storageKey ||
      prevStorageIdentityRef.current.storage !== storage;
    prevStorageIdentityRef.current = { storageKey, storage };
    if (storageIdentityChanged) {
      hasLocalUpdateRef.current = false;
    }

    const initialSystem = getSystemTheme();
    const initialTheme = readStoredTheme(storageKey, defaultTheme, storage);
    setSystemTheme(initialSystem);
    if (!hasLocalUpdateRef.current) {
      dispatch({ type: "sync", theme: initialTheme });
    }
    setMounted(true);
  }, [storageKey, defaultTheme, storage]);

  // Persist user-initiated theme changes post-commit (pure reducer, Strict Mode safe).
  useEffect(() => {
    const pending = state.pendingWrite;
    if (!pending || pending.id <= lastWrittenIdRef.current) {
      return;
    }
    lastWrittenIdRef.current = pending.id;
    writeStoredTheme(pending.theme, pending.storageKey, pending.storage);
  }, [state.pendingWrite]);

  // Listen to OS prefers-color-scheme changes.
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    let media: MediaQueryList;
    try {
      media = window.matchMedia(MEDIA_DARK_QUERY);
    } catch {
      setSystemTheme("light");
      return;
    }
    setSystemTheme(media.matches ? "dark" : "light");

    const onChange = (event: MediaQueryListEvent) => {
      setSystemTheme(event.matches ? "dark" : "light");
    };

    try {
      if (typeof media.addEventListener === "function") {
        media.addEventListener("change", onChange);
        return () => media.removeEventListener("change", onChange);
      }
      if (typeof media.addListener === "function") {
        media.addListener(onChange);
        return () => media.removeListener(onChange);
      }
    } catch {
      // Partial matchMedia implementation; keep initial systemTheme.
    }
    return undefined;
  }, []);

  // Cross-tab storage sync: only react to events from the exact configured storage area
  // and reread the authoritative value from storage instead of trusting delayed event.newValue.
  useEffect(() => {
    if (typeof window === "undefined" || storage === null) {
      return;
    }
    const source = storage === undefined ? getSafeLocalStorage() : storage;
    if (!source) {
      return;
    }
    const onStorage = (event: StorageEvent) => {
      if (event.storageArea !== source) {
        return;
      }
      if (event.key !== null && event.key !== storageKey) {
        return;
      }
      dispatch({
        type: "sync",
        theme: readStoredTheme(storageKey, defaultTheme, source),
      });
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
    const root =
      typeof document !== "undefined" ? document.documentElement : null;
    const prevConfig = prevDomConfigRef.current;

    if (root && prevConfig) {
      if (prevConfig.attribute !== attribute) {
        if (prevConfig.attribute === "class") {
          root.classList.remove("dark");
        } else {
          root.removeAttribute(prevConfig.attribute);
        }
      }
      if (prevConfig.enableColorScheme && !enableColorScheme) {
        root.style.removeProperty("color-scheme");
      }
    }

    const shouldDisableTransitions =
      disableTransitionOnChange && hasAppliedOnceRef.current;

    applyThemeToDocument(resolvedTheme, {
      attribute,
      colors: stableColors,
      enableColorScheme,
      disableTransitionOnChange: shouldDisableTransitions,
    });
    prevDomConfigRef.current = { attribute, enableColorScheme };
    hasAppliedOnceRef.current = true;
  }, [
    mounted,
    resolvedTheme,
    attribute,
    stableColors,
    enableColorScheme,
    disableTransitionOnChange,
  ]);

  // Notify consumers only when the actual theme or resolvedTheme changes after mount.
  useEffect(() => {
    if (!mounted) {
      return;
    }
    onThemeChangeRef.current?.({ theme, resolvedTheme });
  }, [mounted, theme, resolvedTheme]);

  const setTheme = useCallback(
    (next: ThemeUpdater) => {
      hasLocalUpdateRef.current = true;
      writeSeqRef.current += 1;
      dispatch({
        type: "set",
        id: writeSeqRef.current,
        next,
        defaultTheme,
        storageKey,
        storage,
      });
    },
    [defaultTheme, storageKey, storage],
  );

  const toggleTheme = useCallback(() => {
    setTheme((previous) => {
      const current = forcedTheme ?? resolveTheme(previous, systemTheme);
      return current === "dark" ? "light" : "dark";
    });
  }, [forcedTheme, systemTheme, setTheme]);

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
