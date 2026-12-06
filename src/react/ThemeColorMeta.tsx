import { useEffect } from "react";

import {
  DEFAULT_THEME_COLORS,
  syncThemeColorMeta,
  type ResolvedTheme,
  type ThemeColors,
} from "../core";
import { useOptionalTheme } from "./ThemeProvider";

export interface ThemeColorMetaProps {
  /** Color for light mode. Default: `"#ffffff"`. */
  light?: string;
  /** Color for dark mode. Default: `"#000000"`. */
  dark?: string;
  /** Shorthand light/dark color pair (takes precedence over `light`/`dark`). */
  colors?: ThemeColors;
  /** Optional explicit resolved theme override (allows usage outside `<ThemeProvider>`). */
  resolvedTheme?: ResolvedTheme;
}

/**
 * Keeps `<meta name="theme-color">` in sync with the active resolved theme.
 */
export function ThemeColorMeta({
  light = DEFAULT_THEME_COLORS.light,
  dark = DEFAULT_THEME_COLORS.dark,
  colors,
  resolvedTheme: resolvedThemeProp,
}: ThemeColorMetaProps) {
  const ctx = useOptionalTheme();
  const resolvedTheme = resolvedThemeProp ?? ctx?.resolvedTheme;
  const mounted = resolvedThemeProp !== undefined ? true : Boolean(ctx?.mounted);

  const effectiveLight = colors?.light ?? light;
  const effectiveDark = colors?.dark ?? dark;

  useEffect(() => {
    if (!mounted || !resolvedTheme) {
      return;
    }
    syncThemeColorMeta(resolvedTheme, {
      light: effectiveLight,
      dark: effectiveDark,
    });
  }, [mounted, resolvedTheme, effectiveLight, effectiveDark]);

  return null;
}
