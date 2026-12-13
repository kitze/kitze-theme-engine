import { getThemeInitScript, type ThemeInitScriptOptions } from "../core";

export interface ThemeScriptProps extends ThemeInitScriptOptions {
  /** Optional CSP nonce applied to the inline `<script>` element. */
  nonce?: string;
  /** Optional DOM id applied to the inline `<script>` element. */
  id?: string;
}

/**
 * Renders a blocking inline `<script>` element for SSR frameworks so the
 * correct theme class/attribute and `<meta name="theme-color">` are applied
 * before first paint.
 */
export function ThemeScript({
  storageKey,
  defaultTheme,
  attribute,
  colors,
  enableColorScheme,
  forcedTheme,
  readLocalStorage,
  nonce,
  id,
}: ThemeScriptProps) {
  const script = getThemeInitScript({
    storageKey,
    defaultTheme,
    attribute,
    colors,
    enableColorScheme,
    forcedTheme,
    readLocalStorage,
  });

  return (
    <script
      id={id}
      nonce={nonce}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: script }}
    />
  );
}
