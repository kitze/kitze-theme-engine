import type { ButtonHTMLAttributes, ReactNode } from "react";

import type { ResolvedTheme, ThemeMode } from "../core";
import { useTheme } from "./ThemeProvider";

export type ThemeToggleMode = "binary" | "cycle";

export interface ThemeToggleIconState {
  theme: ThemeMode;
  resolvedTheme: ResolvedTheme;
  mounted: boolean;
}

export interface ThemeToggleProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  /** `"binary"` toggles light/dark. `"cycle"` cycles light -> dark -> system. Default: `"binary"`. */
  mode?: ThemeToggleMode;
  /** Optional visible text label next to the icon. Default: `false`. */
  showLabel?: boolean;
  /** Custom labels per theme mode. */
  labels?: Partial<Record<ThemeMode, string>>;
  /** Custom icon renderer replacing the built-in inline SVGs. */
  renderIcon?: (state: ThemeToggleIconState) => ReactNode;
  /** Optional custom button contents overriding both icon and label. */
  children?: ReactNode | ((state: ThemeToggleIconState) => ReactNode);
}

const DEFAULT_LABELS: Record<ThemeMode, string> = {
  light: "Light",
  dark: "Dark",
  system: "System",
};

const CYCLE_ORDER: readonly ThemeMode[] = ["light", "dark", "system"];

function SunIcon() {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2" />
      <path d="M12 20v2" />
      <path d="m4.93 4.93 1.41 1.41" />
      <path d="m17.66 17.66 1.41 1.41" />
      <path d="M2 12h2" />
      <path d="M20 12h2" />
      <path d="m6.34 17.66-1.41 1.41" />
      <path d="m19.07 4.93-1.41 1.41" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
    </svg>
  );
}

function MonitorIcon() {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect width="20" height="14" x="2" y="3" rx="2" />
      <line x1="8" x2="16" y1="21" y2="21" />
      <line x1="12" x2="12" y1="17" y2="21" />
    </svg>
  );
}

function getNextCycleTheme(current: ThemeMode): ThemeMode {
  const index = CYCLE_ORDER.indexOf(current);
  return CYCLE_ORDER[(index + 1) % CYCLE_ORDER.length] ?? "light";
}

/**
 * Zero-dependency accessible theme toggle button.
 */
export function ThemeToggle({
  mode = "binary",
  showLabel = false,
  labels,
  renderIcon,
  children,
  onClick,
  type = "button",
  "aria-label": ariaLabelProp,
  ...buttonProps
}: ThemeToggleProps) {
  const { theme, resolvedTheme, setTheme, toggleTheme, mounted } = useTheme();

  const mergedLabels: Record<ThemeMode, string> = {
    light: labels?.light ?? DEFAULT_LABELS.light,
    dark: labels?.dark ?? DEFAULT_LABELS.dark,
    system: labels?.system ?? DEFAULT_LABELS.system,
  };

  const nextTheme: ThemeMode =
    mode === "cycle"
      ? getNextCycleTheme(theme)
      : resolvedTheme === "dark"
        ? "light"
        : "dark";

  const activeLabel =
    mode === "cycle" ? mergedLabels[theme] : mergedLabels[resolvedTheme];
  const actionLabel = mounted
    ? `Switch theme to ${mergedLabels[nextTheme].toLowerCase()}`
    : "Toggle theme";
  const ariaLabel =
    ariaLabelProp ??
    (showLabel && children === undefined
      ? `${activeLabel}. ${actionLabel}`
      : actionLabel);

  const iconState: ThemeToggleIconState = { theme, resolvedTheme, mounted };

  const defaultIcon =
    mode === "cycle" && theme === "system" ? (
      <MonitorIcon />
    ) : resolvedTheme === "dark" ? (
      <MoonIcon />
    ) : (
      <SunIcon />
    );

  const handleClick: ButtonHTMLAttributes<HTMLButtonElement>["onClick"] = (
    event,
  ) => {
    onClick?.(event);
    if (event.defaultPrevented) {
      return;
    }
    if (mode === "cycle") {
      setTheme(getNextCycleTheme);
    } else {
      toggleTheme();
    }
  };

  return (
    <button
      {...buttonProps}
      type={type}
      aria-label={ariaLabel}
      data-theme={mounted ? theme : undefined}
      data-resolved-theme={mounted ? resolvedTheme : undefined}
      onClick={handleClick}
    >
      {typeof children === "function"
        ? children(iconState)
        : children !== undefined
          ? children
          : (
            <>
              {renderIcon ? renderIcon(iconState) : defaultIcon}
              {showLabel ? <span>{activeLabel}</span> : null}
            </>
          )}
    </button>
  );
}
