# @kitze/theme-engine

Zero-dependency, FOUC-free, framework-agnostic theme engine for React 19+ with an SSR inline init script, `<meta name="theme-color">` synchronization, cross-tab `storage` sync, live OS `prefers-color-scheme` tracking, and an accessible `<ThemeToggle />` button.

## Features

- **Zero runtime dependencies:** Pure TypeScript and native browser APIs. No lock-in to Next.js, Inertia, TanStack, or any UI component library.
- **Zero FOUC across every stack:** `getThemeInitScript()` produces a compact, XSS-safe inline script for Next.js `<Script>`, TanStack Start `head()`, Laravel Blade, Go `html/template`, Rust Askama/Maud, or Astro.
- **Flexible DOM targeting:** Apply dark mode via Tailwind's `.dark` class (`attribute="class"`) or any `data-*` attribute (`attribute="data-theme"`), plus automatic `color-scheme` CSS syncing.
- **Mobile browser chrome sync:** Synchronize `<meta name="theme-color">` both before first paint (via `getThemeInitScript`) and reactively via `<ThemeProvider colors={...}>` or `<ThemeColorMeta />`.
- **Cross-tab and OS sync:** Instant cross-tab updates via `window` `storage` events and live `matchMedia('(prefers-color-scheme: dark)')` listening.
- **Optional transition guard:** Pass `disableTransitionOnChange` to suppress awkward CSS transitions during theme flips.
- **Clean subpath exports:** Import pure SSR-safe helpers from `@kitze/theme-engine/core` (no `"use client"` directive), React hooks/components from `@kitze/theme-engine/react`, or everything from `@kitze/theme-engine`.

## Install

```bash
pnpm add @kitze/theme-engine
```

Peer dependencies: `react >= 19`, `react-dom >= 19`.

## Quick Start

### 1. Wrap your React root with `<ThemeProvider />`

```tsx
import { ThemeProvider, ThemeToggle, useTheme } from "@kitze/theme-engine";

export function App({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider
      defaultTheme="system"
      storageKey="app-theme"
      attribute="class"
      colors={{ light: "#ffffff", dark: "#09090b" }}
      disableTransitionOnChange
    >
      <header>
        <ThemeToggle mode="cycle" showLabel />
      </header>
      {children}
    </ThemeProvider>
  );
}

export function ThemeStatus() {
  const { theme, resolvedTheme, systemTheme, setTheme, toggleTheme, mounted } =
    useTheme();

  if (!mounted) return null;

  return (
    <button type="button" onClick={toggleTheme}>
      Theme: {theme} (resolved: {resolvedTheme}, OS: {systemTheme})
    </button>
  );
}
```

### 2. Prevent FOUC in any framework

#### Next.js App Router (`app/layout.tsx`)

```tsx
import { ThemeProvider, ThemeScript } from "@kitze/theme-engine";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <ThemeScript
          storageKey="app-theme"
          defaultTheme="system"
          colors={{ light: "#ffffff", dark: "#09090b" }}
        />
      </head>
      <body>
        <ThemeProvider
          storageKey="app-theme"
          defaultTheme="system"
          colors={{ light: "#ffffff", dark: "#09090b" }}
        >
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
```

#### TanStack Start (`__root.tsx`)

```ts
import { getThemeInitScript } from "@kitze/theme-engine/core";

export const Route = createRootRoute({
  head: () => ({
    scripts: [
      {
        children: getThemeInitScript({
          storageKey: "app-theme",
          colors: { light: "#ffffff", dark: "#09090b" },
        }),
      },
    ],
  }),
});
```

#### Laravel (PHP Blade / Inertia) or Laravel for Go / Rust HTML templates

Generate the inline script once at build time or serve it from your server template in `<head>`:

```html
<head>
  <script>
    {!! $themeInitScript !!}
  </script>
</head>
```

Because `@kitze/theme-engine/core` has zero React imports and zero `"use client"` banners, you can run `getThemeInitScript()` anywhere in Node, Bun, Deno, or Vite plugins to inline the snippet into Blade, Go `html/template`, or Rust Askama layouts.

## API Reference

### `@kitze/theme-engine/core`

- `THEME_STORAGE_KEY`: Default storage key (`"theme"`).
- `DEFAULT_THEME_COLORS`: `{ light: "#ffffff", dark: "#000000" }`.
- `getThemeInitScript(options?)`: Returns an XSS-safe inline script string. Options: `storageKey`, `defaultTheme`, `attribute` (`"class"` or `"data-theme"` / `data-*`), `colors` (`{ light, dark }`), `enableColorScheme`, `forcedTheme`.
- `resolveTheme(theme, systemTheme)`: Resolves `"light" | "dark" | "system"` to `"light" | "dark"`.
- `getSystemTheme(win?)`: Reads `(prefers-color-scheme: dark)` safely.
- `parseStoredTheme(value, fallback?)` / `isThemeMode(value)`: Type guards for stored preferences.
- `applyThemeToDocument(resolvedTheme, options?)`: Applies class/attribute, `colorScheme`, `<meta name="theme-color">`, and optional transition guard.
- `syncThemeColorMeta(resolvedTheme, colors, doc?)`: Creates or updates `<meta name="theme-color">`.

### `@kitze/theme-engine` & `@kitze/theme-engine/react`

- `<ThemeProvider>`: Props: `defaultTheme`, `storageKey`, `attribute`, `colors`, `enableColorScheme`, `disableTransitionOnChange`, `forcedTheme`, `storage`, `onThemeChange`.
- `useTheme()` / `useOptionalTheme()`: Returns `{ theme, resolvedTheme, systemTheme, setTheme, toggleTheme, mounted }`.
- `<ThemeColorMeta>`: Standalone or provider-connected `<meta name="theme-color">` updater (`light`, `dark`, `colors`, `resolvedTheme`).
- `<ThemeScript>`: Renders the blocking inline `<script>` tag (`nonce`, `id`, plus all `ThemeInitScriptOptions`).
- `<ThemeToggle>`: Accessible `<button>` supporting `mode="binary"` or `mode="cycle"`, `showLabel`, `labels`, `renderIcon`, and custom `children`.

## Verification

```bash
pnpm install
pnpm typecheck
pnpm test
pnpm build
npm pack --dry-run
```

## License

MIT. See [LICENSE](LICENSE).
