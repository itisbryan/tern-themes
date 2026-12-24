import { themeCssLoadsRemoteFiles } from "./t3code/themeCss.ts";
import {
  createVividThemeColors,
  getDefaultThemeColors,
  mixThemeRgbColors,
  parseThemeColor,
  readableThemeColorOn,
  themeColorToHex,
  themeContrastRatio,
  themeOklchToRgb,
  themeRgbToHexColor,
  type ThemeRgbColor,
} from "./t3code/themeColors.ts";
import { THEME_COLOR_ROLES } from "./t3code/themePalettes.ts";
import type { Mode, Palette, ThemeFile, Wear } from "./types.ts";

const ROLES = new Set<string>(THEME_COLOR_ROLES);
const CSS_LIMIT = 100_000;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function readColors(value: unknown, where: string): Record<string, string> {
  if (!isRecord(value)) throw new Error(`${where} is not an object`);
  const out: Record<string, string> = {};
  for (const [role, color] of Object.entries(value)) {
    if (!ROLES.has(role)) throw new Error(`${where}: "${role}" is not a color role`);
    if (typeof color !== "string" || !parseThemeColor(color)) {
      throw new Error(`${where}.${role} is not a literal CSS color`);
    }
    out[role] = color;
  }
  return out;
}

export function looksLikeTheme(value: unknown): value is Record<string, unknown> {
  return (
    isRecord(value) &&
    typeof value.name === "string" &&
    (value.appearance === "dark" || value.appearance === "light") &&
    (isRecord(value.colors) ||
      (typeof value.canvas === "string" && typeof value.accent === "string"))
  );
}

/**
 * Checks a theme by T3 Code's own import rules and returns a file that "Add theme" accepts:
 * themes-folder files may leave out `version`, `id` and `colors`, which an import needs.
 */
export function normalizeTheme(raw: Record<string, unknown>, id: string): ThemeFile {
  const name = String(raw.name).trim();
  if (name.length === 0 || name.length > 48) throw new Error("name must be 1 to 48 characters");
  if (raw.version !== undefined && raw.version !== 1) throw new Error("unsupported version");
  const appearance = raw.appearance as Mode;
  const other: Mode = appearance === "dark" ? "light" : "dark";

  const seeds: { canvas?: string; accent?: string } = {};
  if (raw.canvas !== undefined && raw.accent !== undefined) {
    for (const key of ["canvas", "accent"] as const) {
      const value = raw[key];
      if (typeof value !== "string" || !parseThemeColor(value)) throw new Error(`bad ${key}`);
      seeds[key] = value;
    }
  }
  const colors = raw.colors === undefined ? {} : readColors(raw.colors, "colors");
  if (Object.keys(colors).length === 0) {
    if (!seeds.canvas || !seeds.accent) throw new Error("no colors");
    colors.canvas = seeds.canvas;
    colors.accent = seeds.accent;
  }

  let variants: ThemeFile["variants"];
  if (isRecord(raw.variants) && raw.variants[other] !== undefined) {
    const variant = readColors(raw.variants[other], `variants.${other}`);
    if (Object.keys(variant).length > 0) variants = { [other]: variant };
  }

  let css: string | undefined;
  if (raw.css !== undefined && raw.css !== "") {
    if (typeof raw.css !== "string" || raw.css.length > CSS_LIMIT) throw new Error("bad css");
    if (themeCssLoadsRemoteFiles(raw.css)) throw new Error("css loads remote files");
    css = raw.css;
  }

  return {
    version: 1,
    id,
    name,
    appearance,
    ...seeds,
    colors,
    ...(variants ? { variants } : {}),
    ...(isRecord(raw.syntax) ? { syntax: raw.syntax } : {}),
    ...(css ? { css } : {}),
  };
}

/** Every role as hex, for each appearance the theme supports. */
export function resolvePalettes(theme: ThemeFile): Partial<Record<Mode, Palette>> {
  const toHex = (colors: Record<string, string>) =>
    Object.fromEntries(
      THEME_COLOR_ROLES.map((role) => [role, themeColorToHex(colors[role]!) ?? "#000000"]),
    ) as Palette;
  const base =
    theme.canvas && theme.accent
      ? createVividThemeColors(theme.appearance, theme.canvas, theme.accent)
      : getDefaultThemeColors(theme.appearance);
  const out: Partial<Record<Mode, Palette>> = {
    [theme.appearance]: toHex({ ...base, ...theme.colors }),
  };
  for (const [mode, colors] of Object.entries(theme.variants ?? {}) as [Mode, Palette][]) {
    out[mode] = toHex({ ...getDefaultThemeColors(mode), ...colors });
  }
  return out;
}

function rgba(hex: string): { rgb: ThemeRgbColor; alpha: number } {
  const n = (at: number) => Number.parseInt(hex.slice(at, at + 2), 16);
  return {
    rgb: { r: n(1), g: n(3), b: n(5) },
    alpha: hex.length > 7 ? n(7) / 255 : 1,
  };
}

/** Lays a translucent colour over an opaque one. */
export function flatten(hex: string, over: string): string {
  const { rgb, alpha } = rgba(hex);
  return alpha >= 1
    ? hex.slice(0, 7)
    : themeRgbToHexColor(mixThemeRgbColors(rgba(over).rgb, rgb, alpha));
}

const contrast = (a: string, b: string) => themeContrastRatio(rgba(a).rgb, rgba(b).rgb);

/** Some themes hide text on purpose or paint over it in CSS. The site must stay readable. */
export function toWear(palette: Palette, mode: Mode): Wear {
  const canvas = flatten(palette.canvas, mode === "dark" ? "#000000" : "#ffffff");
  const text = readableThemeColorOn(flatten(palette.text, canvas), canvas, 7);
  const action = readableThemeColorOn(flatten(palette.messageAction, canvas), canvas, 3);
  const actionLabel = flatten(palette.messageActionForeground, action);
  return {
    canvas,
    surface: flatten(palette.surface, canvas),
    raised: flatten(palette.surfaceOverlay, canvas),
    line: flatten(palette.border, canvas),
    text,
    muted: readableThemeColorOn(flatten(palette.textMuted, canvas), canvas, 4.6),
    accent: readableThemeColorOn(flatten(palette.accent, canvas), canvas, 3),
    action,
    actionText:
      contrast(actionLabel, action) >= 4.5
        ? actionLabel
        : contrast("#ffffff", action) >= contrast("#000000", action)
          ? "#ffffff"
          : "#000000",
  };
}

/** Hue of the most colourful of accent, action and canvas. Greys sort after the rainbow. */
export function stripPosition(wear: Wear): number {
  const colors = [wear.accent, wear.action, wear.canvas].map((hex) => parseThemeColor(hex)!.color);
  const vivid = colors.find((color) => color.C >= 0.045);
  if (vivid) return Math.round((((vivid.h % 360) + 360) % 360) * 10) / 10;
  return Math.round(360 + colors[2]!.L * 100);
}

export const hexToRgb = (hex: string): ThemeRgbColor => rgba(hex).rgb;
export { themeOklchToRgb };
