import installedApps from "./installed-apps.json";

export type ColorKey = "sky" | "mint" | "lilac" | "rose" | "sand" | "sage" | "coral" | "slate";

export const COLOR_KEYS: readonly ColorKey[] = [
  "sky",
  "mint",
  "lilac",
  "rose",
  "sand",
  "sage",
  "coral",
  "slate",
];

/** Apps that are not currently installed, or whose macOS display name is too long for the UI. */
const EXTRA_APP_NAMES: Record<string, string> = {
  "anomaly.opencode-rune": "OpenCode Rune",
  "ai.opencode.desktop": "OpenCode",
  "com.google.GeminiMacOS": "Gemini",
  "ai.commandcode.desktop": "Command Code",
  "com.apple.dt.CommandLineTools.installondemand": "Command Line Tools",
  "dev.muthukumar.sundial": "Sundial",
};

const KNOWN_APP_NAMES: Record<string, string> = {
  ...(installedApps as Record<string, string>),
  ...EXTRA_APP_NAMES,
};

/** Stable, curated colors for the apps that show up most. Gold is never an app color. */
const CURATED_COLORS: Record<string, ColorKey> = {
  "org.mozilla.firefox": "sky",
  "com.superlogical.rex": "coral",
  "com.mitchellh.ghostty": "sage",
  "com.deepseek.dsh": "lilac",
  "anomaly.opencode-rune": "mint",
  "ai.opencode.desktop.dev": "rose",
  "com.microsoft.VSCode": "sand",
};

const APP_ICON_MODULES = import.meta.glob("../assets/apps/*.png", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

const APP_ICONS: Record<string, string> = {};
for (const [path, url] of Object.entries(APP_ICON_MODULES)) {
  const match = /\/([^/]+)\.png$/.exec(path);
  if (match) APP_ICONS[match[1]] = url;
}

function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function fallbackName(bundleId: string): string {
  const parts = bundleId.split(".").filter(Boolean);
  const tail = parts[parts.length - 1] ?? bundleId;
  const spaced = tail
    .replace(/[-_]+/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .trim();
  if (!spaced) return bundleId;
  return spaced.replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

export function appName(bundleId: string): string {
  return KNOWN_APP_NAMES[bundleId] ?? fallbackName(bundleId);
}

export function appInitial(bundleId: string): string {
  const name = appName(bundleId).trim();
  const letters = name.replace(/[^A-Za-z0-9]/g, "");
  return (letters.slice(0, 2) || "?").toUpperCase();
}

export function appColorKey(bundleId: string): ColorKey {
  const curated = CURATED_COLORS[bundleId];
  if (curated) return curated;
  return COLOR_KEYS[hashString(bundleId) % COLOR_KEYS.length];
}

/** A CSS value that follows the active palette. */
export function appColor(bundleId: string): string {
  return `var(--ns-project-${appColorKey(bundleId)})`;
}

export const OTHER_COLOR = "var(--ns-text-tertiary)";

export function appIconUrl(bundleId: string): string | null {
  return APP_ICONS[bundleId] ?? null;
}
