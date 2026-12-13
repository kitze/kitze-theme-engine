export type ThemeMode = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";
export type ThemeAttribute = "class" | "data-theme" | `data-${string}`;

export interface ThemeColors {
  light: string;
  dark: string;
}

export interface ThemeStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem?: (key: string) => void;
}

export interface ThemeInitScriptOptions {
  /** localStorage key used to persist the user's theme choice. Default: `"theme"`. */
  storageKey?: string;
  /** Default theme when nothing is stored. Default: `"system"`. */
  defaultTheme?: ThemeMode;
  /** How to apply the resolved theme to `document.documentElement`. Default: `"class"`. */
  attribute?: ThemeAttribute;
  /** Optional light/dark hex colors synced to `<meta name="theme-color">`. */
  colors?: ThemeColors;
  /** Whether to set `document.documentElement.style.colorScheme`. Default: `true`. */
  enableColorScheme?: boolean;
  /** Lock the resolved theme regardless of storage or OS preference. */
  forcedTheme?: ResolvedTheme;
  /** Whether the init script should read `window.localStorage`. Set to `false` when using `storage={null}` or custom storage. Default: `true`. */
  readLocalStorage?: boolean;
}

export interface ApplyThemeOptions {
  /** How to apply the resolved theme to `document.documentElement`. Default: `"class"`. */
  attribute?: ThemeAttribute;
  /** Optional light/dark colors synced to `<meta name="theme-color">`. */
  colors?: ThemeColors;
  /** Whether to set `document.documentElement.style.colorScheme`. Default: `true`. */
  enableColorScheme?: boolean;
  /** Temporarily disable CSS transitions while flipping themes to avoid flash/lag. Default: `false`. */
  disableTransitionOnChange?: boolean;
  /** Target document (defaults to global `document`). */
  doc?: Document | null;
}

export const THEME_STORAGE_KEY = "theme";

export const MEDIA_DARK_QUERY = "(prefers-color-scheme: dark)";

export const DEFAULT_THEME_COLORS: Readonly<ThemeColors> = Object.freeze({
  light: "#ffffff",
  dark: "#000000",
});

export function isThemeMode(value: unknown): value is ThemeMode {
  return value === "light" || value === "dark" || value === "system";
}

export function parseStoredTheme(
  value: unknown,
  fallback: ThemeMode = "system",
): ThemeMode {
  return isThemeMode(value) ? value : fallback;
}

export function resolveTheme(
  theme: ThemeMode,
  systemTheme: ResolvedTheme,
): ResolvedTheme {
  return theme === "system" ? systemTheme : theme;
}

export function getSystemTheme(
  win: Pick<Window, "matchMedia"> | null | undefined = typeof window !== "undefined"
    ? window
    : undefined,
): ResolvedTheme {
  if (!win || typeof win.matchMedia !== "function") {
    return "light";
  }
  try {
    return win.matchMedia(MEDIA_DARK_QUERY).matches ? "dark" : "light";
  } catch {
    return "light";
  }
}

export function readStoredTheme(
  storageKey: string = THEME_STORAGE_KEY,
  fallback: ThemeMode = "system",
  storage?: ThemeStorage | null,
): ThemeMode {
  const target =
    storage !== undefined
      ? storage
      : typeof window !== "undefined"
        ? getSafeLocalStorage()
        : null;
  if (!target) {
    return fallback;
  }
  try {
    return parseStoredTheme(target.getItem(storageKey), fallback);
  } catch {
    return fallback;
  }
}

export function writeStoredTheme(
  theme: ThemeMode,
  storageKey: string = THEME_STORAGE_KEY,
  storage?: ThemeStorage | null,
): boolean {
  const target =
    storage !== undefined
      ? storage
      : typeof window !== "undefined"
        ? getSafeLocalStorage()
        : null;
  if (!target) {
    return false;
  }
  try {
    target.setItem(storageKey, theme);
    return true;
  } catch {
    return false;
  }
}

export function getSafeLocalStorage(): ThemeStorage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function syncThemeColorMeta(
  resolvedTheme: ResolvedTheme,
  colors: ThemeColors,
  doc: Document | null | undefined = typeof document !== "undefined"
    ? document
    : undefined,
): HTMLMetaElement | null {
  if (!doc || !doc.head) {
    return null;
  }
  const color = resolvedTheme === "dark" ? colors.dark : colors.light;
  let meta = doc.head.querySelector<HTMLMetaElement>(
    'meta[name="theme-color"]:not([media])',
  );
  if (!meta) {
    meta = doc.createElement("meta");
    meta.setAttribute("name", "theme-color");
  }
  meta.setAttribute("content", color);

  const first = doc.head.querySelector('meta[name="theme-color"]');
  if (first !== meta) {
    doc.head.insertBefore(meta, first);
  }
  return meta;
}

export function disableTransitionsTemporarily(
  doc: Document | null | undefined = typeof document !== "undefined"
    ? document
    : undefined,
): () => void {
  if (!doc || !doc.head) {
    return () => {};
  }
  const style = doc.createElement("style");
  style.setAttribute("data-theme-engine-transitions", "disabled");
  style.appendChild(
    doc.createTextNode(
      "*,*::before,*::after{-webkit-transition:none!important;-moz-transition:none!important;-o-transition:none!important;-ms-transition:none!important;transition:none!important}",
    ),
  );
  doc.head.appendChild(style);

  let cleaned = false;
  return () => {
    if (cleaned) {
      return;
    }
    cleaned = true;
    const view = doc.defaultView;
    const cleanup = () => {
      style.remove();
    };
    try {
      if (view && doc.body) {
        // Force style recalculation so transition suppression applies to the flip.
        void view.getComputedStyle(doc.body).opacity;
      }
    } catch {
      // Proceed to remove stylesheet even if style recalculation fails.
    }
    if (view && typeof view.requestAnimationFrame === "function") {
      view.requestAnimationFrame(() => {
        setTimeout(cleanup, 0);
      });
    } else {
      setTimeout(cleanup, 1);
    }
  };
}

export function applyThemeToDocument(
  resolvedTheme: ResolvedTheme,
  options: ApplyThemeOptions = {},
): void {
  const {
    attribute = "class",
    colors,
    enableColorScheme = true,
    disableTransitionOnChange = false,
    doc = typeof document !== "undefined" ? document : null,
  } = options;

  if (!doc || !doc.documentElement) {
    return;
  }

  const restoreTransitions = disableTransitionOnChange
    ? disableTransitionsTemporarily(doc)
    : null;

  try {
    const root = doc.documentElement;
    if (attribute === "class") {
      root.classList.toggle("dark", resolvedTheme === "dark");
    } else {
      root.setAttribute(attribute, resolvedTheme);
    }

    if (enableColorScheme) {
      root.style.colorScheme = resolvedTheme;
    }

    if (colors) {
      syncThemeColorMeta(resolvedTheme, colors, doc);
    }
  } finally {
    restoreTransitions?.();
  }
}

function serializeScriptValue(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

/**
 * Generates a compact, XSS-safe inline script string that synchronously applies
 * the persisted or system theme before first paint (zero FOUC).
 *
 * Safe for Next.js `<Script>`, TanStack Start `head()`, Laravel Blade,
 * Go `html/template`, Rust Askama/Maud, Astro, or plain HTML `<head>`.
 */
export function getThemeInitScript(
  options: ThemeInitScriptOptions = {},
): string {
  const storageKey = options.storageKey ?? THEME_STORAGE_KEY;
  const defaultTheme: ThemeMode = isThemeMode(options.defaultTheme)
    ? options.defaultTheme
    : "system";
  const attribute = options.attribute ?? "class";
  const enableColorScheme = options.enableColorScheme ?? true;
  const forcedTheme =
    options.forcedTheme === "light" || options.forcedTheme === "dark"
      ? options.forcedTheme
      : null;
  const colors = options.colors
    ? { light: options.colors.light, dark: options.colors.dark }
    : null;
  const readLocalStorage = options.readLocalStorage ?? true;

  const args = [
    serializeScriptValue(storageKey),
    serializeScriptValue(defaultTheme),
    serializeScriptValue(attribute),
    serializeScriptValue(enableColorScheme),
    serializeScriptValue(forcedTheme),
    serializeScriptValue(colors),
    serializeScriptValue(readLocalStorage),
  ].join(",");

  return (
    "(function(k,d,a,s,f,c,l){" +
    "try{" +
    "var e=document.documentElement;" +
    "var v=f;" +
    "if(!v){" +
    "var t=d;" +
    "if(l){try{var r=window.localStorage.getItem(k);if(r==='light'||r==='dark'||r==='system')t=r;}catch(_){}}" +
    "v=t;" +
    "if(t==='system'){" +
    "v='light';" +
    "try{if(window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches)v='dark';}catch(_){}" +
    "}" +
    "}" +
    "if(a==='class'){e.classList.toggle('dark',v==='dark');}else{e.setAttribute(a,v);}" +
    "if(s){e.style.colorScheme=v;}" +
    "if(c&&document.head){" +
    "var n=c[v],q=document.head.querySelector('meta[name=\"theme-color\"]:not([media])');" +
    "if(!q){q=document.createElement('meta');q.setAttribute('name','theme-color');}" +
    "q.setAttribute('content',n);" +
    "var p=document.head.querySelector('meta[name=\"theme-color\"]');" +
    "if(p!==q){document.head.insertBefore(q,p);}" +
    "}" +
    "}catch(_){}" +
    "})(" +
    args +
    ");"
  );
}
