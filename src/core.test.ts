import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  DEFAULT_THEME_COLORS,
  THEME_STORAGE_KEY,
  applyThemeToDocument,
  getSystemTheme,
  getThemeInitScript,
  isThemeMode,
  parseStoredTheme,
  readStoredTheme,
  resolveTheme,
  syncThemeColorMeta,
  writeStoredTheme,
} from "./core";

function mockMatchMedia(matches: boolean) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

describe("@kitze/theme-engine/core", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.className = "";
    document.documentElement.removeAttribute("data-theme");
    document.documentElement.removeAttribute("data-mode");
    document.documentElement.style.colorScheme = "";
    document.head
      .querySelectorAll('meta[name="theme-color"], style[data-theme-engine-transitions]')
      .forEach((el) => el.remove());
    mockMatchMedia(false);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("validates and resolves theme modes", () => {
    expect(THEME_STORAGE_KEY).toBe("theme");
    expect(isThemeMode("light")).toBe(true);
    expect(isThemeMode("dark")).toBe(true);
    expect(isThemeMode("system")).toBe(true);
    expect(isThemeMode("sepia")).toBe(false);
    expect(isThemeMode(null)).toBe(false);

    expect(parseStoredTheme("dark", "light")).toBe("dark");
    expect(parseStoredTheme("invalid", "light")).toBe("light");

    expect(resolveTheme("light", "dark")).toBe("light");
    expect(resolveTheme("dark", "light")).toBe("dark");
    expect(resolveTheme("system", "dark")).toBe("dark");
    expect(resolveTheme("system", "light")).toBe("light");
  });

  it("reads system theme safely via matchMedia", () => {
    mockMatchMedia(true);
    expect(getSystemTheme()).toBe("dark");

    mockMatchMedia(false);
    expect(getSystemTheme()).toBe("light");

    expect(getSystemTheme(null)).toBe("light");
  });

  it("reads and writes storage safely even when storage throws", () => {
    expect(writeStoredTheme("dark", "custom-key")).toBe(true);
    expect(readStoredTheme("custom-key", "light")).toBe("dark");

    const throwingStorage = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("quota");
      },
    };
    expect(readStoredTheme("custom-key", "light", throwingStorage)).toBe("light");
    expect(writeStoredTheme("dark", "custom-key", throwingStorage)).toBe(false);
  });

  it("creates and updates <meta name='theme-color'>", () => {
    const meta1 = syncThemeColorMeta("light", DEFAULT_THEME_COLORS);
    expect(meta1?.getAttribute("content")).toBe("#ffffff");
    expect(document.head.querySelectorAll('meta[name="theme-color"]')).toHaveLength(1);

    const meta2 = syncThemeColorMeta("dark", { light: "#fafafa", dark: "#09090b" });
    expect(meta2).toBe(meta1);
    expect(meta2?.getAttribute("content")).toBe("#09090b");
    expect(document.head.querySelectorAll('meta[name="theme-color"]')).toHaveLength(1);
  });

  it("applies class, data-theme, colorScheme, theme-color, and transition guard", () => {
    vi.useFakeTimers();

    applyThemeToDocument("dark", {
      attribute: "class",
      colors: { light: "#fff", dark: "#111" },
      disableTransitionOnChange: true,
    });
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.documentElement.style.colorScheme).toBe("dark");
    expect(
      document.head.querySelector('meta[name="theme-color"]')?.getAttribute("content"),
    ).toBe("#111");
    expect(
      document.head.querySelector('style[data-theme-engine-transitions]'),
    ).not.toBeNull();

    vi.runAllTimers();
    expect(
      document.head.querySelector('style[data-theme-engine-transitions]'),
    ).toBeNull();

    applyThemeToDocument("light", {
      attribute: "data-theme",
      enableColorScheme: false,
    });
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");

    vi.useRealTimers();
  });

  it("executes getThemeInitScript cleanly with class attribute and theme-color sync", () => {
    window.localStorage.setItem("app-theme", "dark");
    const script = getThemeInitScript({
      storageKey: "app-theme",
      defaultTheme: "light",
      attribute: "class",
      colors: { light: "#ffffff", dark: "#0a0a0a" },
    });

    new Function(script)();

    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.documentElement.style.colorScheme).toBe("dark");
    expect(
      document.head.querySelector('meta[name="theme-color"]')?.getAttribute("content"),
    ).toBe("#0a0a0a");
  });

  it("executes getThemeInitScript with data-theme and system preference fallback", () => {
    mockMatchMedia(true);
    const script = getThemeInitScript({
      storageKey: "missing-key",
      defaultTheme: "system",
      attribute: "data-theme",
    });

    new Function(script)();

    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("escapes unsafe script closing sequences in getThemeInitScript", () => {
    const script = getThemeInitScript({
      storageKey: "</script><script>alert(1)</script>",
      colors: { light: "#fff</script>", dark: "#000" },
    });
    expect(script).not.toContain("</script>");
    expect(script).toContain("\\u003c/script\\u003e");
  });

  it("supports forcedTheme in getThemeInitScript", () => {
    window.localStorage.setItem("theme", "light");
    const script = getThemeInitScript({ forcedTheme: "dark" });
    new Function(script)();
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });
});
