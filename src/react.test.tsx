import { StrictMode, useEffect } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ThemeColorMeta,
  ThemeProvider,
  ThemeScript,
  ThemeToggle,
  useTheme,
} from "./index";

type MediaListener = (event: MediaQueryListEvent) => void;

function createMockMatchMedia(initialMatches = false) {
  let matches = initialMatches;
  const listeners = new Set<MediaListener>();

  const mql = {
    get matches() {
      return matches;
    },
    media: "(prefers-color-scheme: dark)",
    onchange: null,
    addEventListener: vi.fn((event: string, listener: MediaListener) => {
      if (event === "change") {
        listeners.add(listener);
      }
    }),
    removeEventListener: vi.fn((event: string, listener: MediaListener) => {
      if (event === "change") {
        listeners.delete(listener);
      }
    }),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  };

  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: vi.fn(() => mql),
  });

  return {
    setMatches(next: boolean) {
      matches = next;
      const evt = { matches: next, media: mql.media } as MediaQueryListEvent;
      for (const listener of listeners) {
        listener(evt);
      }
    },
  };
}

function ThemeConsumer() {
  const { theme, resolvedTheme, systemTheme, mounted, setTheme, toggleTheme } =
    useTheme();
  return (
    <div>
      <span data-testid="theme">{theme}</span>
      <span data-testid="resolved">{resolvedTheme}</span>
      <span data-testid="system">{systemTheme}</span>
      <span data-testid="mounted">{String(mounted)}</span>
      <button type="button" onClick={() => setTheme("dark")}>
        Set Dark
      </button>
      <button type="button" onClick={() => setTheme("system")}>
        Set System
      </button>
      <button type="button" onClick={toggleTheme}>
        Toggle
      </button>
    </div>
  );
}

describe("@kitze/theme-engine/react", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.className = "";
    document.documentElement.removeAttribute("data-theme");
    document.documentElement.style.colorScheme = "";
    document.head
      .querySelectorAll('meta[name="theme-color"], style[data-theme-engine-transitions]')
      .forEach((el) => el.remove());
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("throws when useTheme is called outside ThemeProvider", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<ThemeConsumer />)).toThrow(
      "useTheme must be used within a ThemeProvider",
    );
    spy.mockRestore();
  });

  it("hydrates from localStorage, toggles theme, and persists updates", () => {
    createMockMatchMedia(false);
    window.localStorage.setItem("kitze-theme", "dark");

    render(
      <ThemeProvider storageKey="kitze-theme" colors={{ light: "#fff", dark: "#111" }}>
        <ThemeConsumer />
      </ThemeProvider>,
    );

    expect(screen.getByTestId("mounted").textContent).toBe("true");
    expect(screen.getByTestId("theme").textContent).toBe("dark");
    expect(screen.getByTestId("resolved").textContent).toBe("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(
      document.head.querySelector('meta[name="theme-color"]')?.getAttribute("content"),
    ).toBe("#111");

    fireEvent.click(screen.getByText("Toggle"));
    expect(screen.getByTestId("theme").textContent).toBe("light");
    expect(screen.getByTestId("resolved").textContent).toBe("light");
    expect(window.localStorage.getItem("kitze-theme")).toBe("light");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(
      document.head.querySelector('meta[name="theme-color"]')?.getAttribute("content"),
    ).toBe("#fff");
  });

  it("reacts live to OS prefers-color-scheme changes when theme is system", () => {
    const media = createMockMatchMedia(false);

    render(
      <ThemeProvider defaultTheme="system" attribute="data-theme">
        <ThemeConsumer />
      </ThemeProvider>,
    );

    expect(screen.getByTestId("resolved").textContent).toBe("light");
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");

    act(() => {
      media.setMatches(true);
    });

    expect(screen.getByTestId("system").textContent).toBe("dark");
    expect(screen.getByTestId("resolved").textContent).toBe("dark");
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
  });

  it("syncs theme across browser tabs via window storage events", () => {
    createMockMatchMedia(false);

    const dispatchStorage = (
      key: string | null,
      newValue: string | null,
      storageArea: Storage,
    ) => {
      const event = new StorageEvent("storage", { key, newValue });
      Object.defineProperty(event, "storageArea", { value: storageArea });
      window.dispatchEvent(event);
    };

    render(
      <ThemeProvider storageKey="sync-theme" defaultTheme="light">
        <ThemeConsumer />
      </ThemeProvider>,
    );

    expect(screen.getByTestId("resolved").textContent).toBe("light");

    act(() => {
      window.localStorage.setItem("sync-theme", "dark");
      dispatchStorage("sync-theme", "dark", window.localStorage);
    });

    expect(screen.getByTestId("theme").textContent).toBe("dark");
    expect(screen.getByTestId("resolved").textContent).toBe("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);

    // Delayed/stale storage event must reread authoritative localStorage value.
    act(() => {
      window.localStorage.setItem("sync-theme", "light");
      dispatchStorage("sync-theme", "dark", window.localStorage);
    });
    expect(screen.getByTestId("theme").textContent).toBe("light");

    // Events from sessionStorage must be ignored when provider uses localStorage.
    act(() => {
      dispatchStorage("sync-theme", "dark", window.sessionStorage);
    });
    expect(screen.getByTestId("theme").textContent).toBe("light");

    // Unrelated keys should be ignored.
    act(() => {
      window.localStorage.setItem("sync-theme", "dark");
      dispatchStorage("other-key", "light", window.localStorage);
    });
    expect(screen.getByTestId("theme").textContent).toBe("light");
  });

  it("syncs ThemeColorMeta standalone and within ThemeProvider", () => {
    createMockMatchMedia(false);

    render(
      <ThemeProvider defaultTheme="dark">
        <ThemeColorMeta light="#f4f4f5" dark="#18181b" />
        <ThemeConsumer />
      </ThemeProvider>,
    );

    expect(
      document.head.querySelector('meta[name="theme-color"]')?.getAttribute("content"),
    ).toBe("#18181b");

    fireEvent.click(screen.getByText("Toggle"));
    expect(
      document.head.querySelector('meta[name="theme-color"]')?.getAttribute("content"),
    ).toBe("#f4f4f5");
  });

  it("renders ThemeScript with nonce and inline script body", () => {
    const { container } = render(
      <ThemeScript
        id="theme-init"
        nonce="abc123"
        storageKey="my-theme"
        attribute="data-theme"
      />,
    );
    const script = container.querySelector("script#theme-init");
    expect(script).not.toBeNull();
    expect(script?.getAttribute("nonce")).toBe("abc123");
    expect(script?.innerHTML).toContain("my-theme");
    expect(script?.innerHTML).toContain("data-theme");
  });

  it("renders accessible ThemeToggle in binary and cycle modes", () => {
    createMockMatchMedia(false);

    const { rerender } = render(
      <ThemeProvider defaultTheme="light">
        <ThemeToggle showLabel />
      </ThemeProvider>,
    );

    const button = screen.getByRole("button");
    expect(button.textContent).toContain("Light");
    expect(button.getAttribute("aria-label")).toBe("Light. Switch theme to dark");
    expect(button.getAttribute("data-resolved-theme")).toBe("light");

    fireEvent.click(button);
    expect(button.textContent).toContain("Dark");
    expect(button.getAttribute("data-resolved-theme")).toBe("dark");

    rerender(
      <ThemeProvider defaultTheme="light">
        <ThemeToggle mode="cycle" showLabel />
      </ThemeProvider>,
    );

    // Currently dark -> cycle goes dark -> system -> light.
    fireEvent.click(button);
    expect(button.textContent).toContain("System");
    expect(button.getAttribute("data-theme")).toBe("system");

    fireEvent.click(button);
    expect(button.textContent).toContain("Light");
    expect(button.getAttribute("data-theme")).toBe("light");
  });

  it("handles throwing matchMedia, StrictMode single writes, batched toggles, child mount updates, DOM config cleanup, and undefined toggle labels", () => {
    // 1. Throwing matchMedia does not crash ThemeProvider
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      configurable: true,
      value: () => {
        throw new Error("no matchMedia");
      },
    });

    const writes: Array<[string, string]> = [];
    const customStorage = {
      getItem: () => null,
      setItem: (k: string, v: string) => {
        writes.push([k, v]);
      },
    };

    render(
      <StrictMode>
        <ThemeProvider defaultTheme="system" storage={customStorage}>
          <ThemeConsumer />
        </ThemeProvider>
      </StrictMode>,
    );
    expect(screen.getByTestId("resolved").textContent).toBe("light");
    expect(writes).toHaveLength(0);

    fireEvent.click(screen.getByText("Set Dark"));
    expect(writes).toEqual([["theme", "dark"]]);

    // 2. Child mount effect setTheme is not overwritten by parent hydration
    function MountDarkChild() {
      const { setTheme, theme, resolvedTheme } = useTheme();
      useEffect(() => {
        setTheme("dark");
      }, [setTheme]);
      return <span data-testid="child-theme">{`${theme}:${resolvedTheme}`}</span>;
    }
    render(
      <ThemeProvider storage={null} defaultTheme="light">
        <MountDarkChild />
      </ThemeProvider>,
    );
    expect(screen.getByTestId("child-theme").textContent).toBe("dark:dark");

    // 3. Batched double toggleTheme returns to starting theme
    let toggleFn!: () => void;
    function CaptureToggle() {
      const ctx = useTheme();
      toggleFn = ctx.toggleTheme;
      return <span data-testid="batch-theme">{ctx.resolvedTheme}</span>;
    }
    const { rerender } = render(
      <ThemeProvider defaultTheme="light" storage={null} attribute="class" enableColorScheme>
        <CaptureToggle />
        <ThemeToggle showLabel labels={{ dark: undefined, light: undefined }} />
      </ThemeProvider>,
    );
    act(() => {
      toggleFn();
      toggleFn();
    });
    expect(screen.getByTestId("batch-theme").textContent).toBe("light");

    // 4. Switching attribute/enableColorScheme cleans up prior DOM state and does not fire onThemeChange
    const onThemeChange = vi.fn();
    rerender(
      <ThemeProvider
        defaultTheme="dark"
        storage={null}
        attribute="class"
        enableColorScheme
        onThemeChange={onThemeChange}
      >
        <CaptureToggle />
      </ThemeProvider>,
    );
    act(() => {
      toggleFn(); // flip to dark
    });
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    const callsBeforeConfigChange = onThemeChange.mock.calls.length;

    rerender(
      <ThemeProvider
        defaultTheme="dark"
        storage={null}
        attribute="data-theme"
        enableColorScheme={false}
        onThemeChange={onThemeChange}
      >
        <CaptureToggle />
      </ThemeProvider>,
    );
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(document.documentElement.style.colorScheme).toBe("");
    expect(onThemeChange.mock.calls.length).toBe(callsBeforeConfigChange);
  });
});
