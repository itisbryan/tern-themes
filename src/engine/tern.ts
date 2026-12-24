import { formatHex, parse, converter } from "culori";
import type { CatalogTheme, Mode, Palette, ThemeFile, Wear } from "./types.ts";

const toRgb = converter("rgb");

/** Colors a Tern theme can set at the top level; every other value is copied to the palette UI as written. */
const hexOf = (value: string): string | null => {
  const color = parse(value);
  if (!color) return null;
  const rgb = toRgb(color);
  if (!rgb) return null;
  const hex = formatHex({ mode: "rgb", r: rgb.r, g: rgb.g, b: rgb.b, alpha: 1 });
  return /^#[0-9a-f]{6}$/i.test(hex) ? hex : null;
};

const luminance = (hex: string) => {
  const n = Number.parseInt(hex.slice(1), 16);
  const channels = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0]! + 0.7152 * channels[1]! + 0.0722 * channels[2]!;
};
const contrast = (a: string, b: string) => {
  const [lo, hi] = [luminance(a), luminance(b)].sort((x, y) => x - y) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};
/** Text colour for a painted area: the theme's own background if it reads well, else black or white. */
export const inkOn = (paint: string, wish: string) =>
  contrast(paint, wish) >= 4.5 ? wish : contrast(paint, "#000000") >= contrast(paint, "#ffffff") ? "#000000" : "#ffffff";

/** Strips comments and collects `--name: value` from `:root` rules. Later declarations win. */
export function parsePalette(css: string): Palette {
  const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const palette: Palette = {};
  const root = /:root\s*\{([^}]*)\}/g;
  let block: RegExpExecArray | null;
  while ((block = root.exec(withoutComments))) {
    for (const declaration of block[1]!.split(";")) {
      const match = /^\s*--([a-zA-Z0-9_-]+)\s*:\s*([\s\S]+?)\s*$/.exec(declaration);
      if (match) palette[match[1]!] = match[2]!;
    }
  }
  return palette;
}

type Resolve = (value: string, depth?: number) => string;
/** Resolves `var()` and `light-dark()` against the palette, choosing the side for `mode`. */
export function resolver(palette: Palette, mode: Mode): Resolve {
  const lookup = (name: string, depth: number): string => resolve(palette[name] ?? "", depth);
  const resolve: Resolve = (value, depth = 0) => {
    if (depth > 16) return value;
    let out = value.trim();
    // var(--name[, fallback])
    for (let i = 0; i < 16; i++) {
      const at = out.indexOf("var(");
      if (at < 0) break;
      const end = matchingParen(out, at + 3);
      if (end < 0) break;
      const inner = out.slice(at + 4, end);
      const comma = topLevelComma(inner);
      const name = (comma < 0 ? inner : inner.slice(0, comma)).trim().replace(/^--/, "");
      const fallback = comma < 0 ? "" : inner.slice(comma + 1).trim();
      const replacement = palette[name] !== undefined ? lookup(name, depth + 1) : resolve(fallback, depth + 1);
      out = out.slice(0, at) + replacement + out.slice(end + 1);
    }
    // light-dark(a, b)
    for (let i = 0; i < 8; i++) {
      const at = out.indexOf("light-dark(");
      if (at < 0) break;
      const end = matchingParen(out, at + 10);
      if (end < 0) break;
      const inner = out.slice(at + 11, end);
      const comma = topLevelComma(inner);
      if (comma < 0) break;
      const pick = mode === "light" ? inner.slice(0, comma) : inner.slice(comma + 1);
      out = out.slice(0, at) + resolve(pick.trim(), depth + 1) + out.slice(end + 1);
    }
    return out.trim();
  };
  return resolve;
}

function matchingParen(text: string, open: number): number {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")" && --depth === 0) return i;
  }
  return -1;
}
function topLevelComma(text: string): number {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "(") depth++;
    else if (c === ")") depth--;
    else if (c === "," && depth === 0) return i;
  }
  return -1;
}

/** The colours the Tern window itself draws with, for one appearance. */
export function lookPalette(palette: Palette, mode: Mode): Palette {
  const resolve = resolver(palette, mode);
  const colors: Palette = {};
  for (const [key, value] of Object.entries(palette)) {
    const resolved = resolve(value);
    colors[key] = hexOf(resolved) ?? resolved;
  }
  return colors;
}

export function wearOf(palette: Palette, mode: Mode): Wear {
  const p = palette;
  const color = (name: string, fallback: string): string => {
    const value = p[name];
    return value && hexOf(value) ? hexOf(value)! : fallback;
  };
  const dark = mode === "dark";
  // Site chrome paints from the Tern tokens themselves: --bg-2 is the page and sidebar,
  // --bg-4/--bg-5 the cards, --t1/--t2 the text. --tv-bg stays the terminal ground only, so
  // a light theme with a dark terminal (Washi) no longer paints the whole site dark.
  const canvas = color("bg-2", color("panel", dark ? "#0b0b0c" : "#fcfcfb"));
  const text = color("t1", color("tv-fg", dark ? "#e4e4e7" : "#1f2126"));
  const accent = color("accent", dark ? "#5a8cff" : "#3d6fff");
  const surface = color("bg-4", color("card", dark ? "#161619" : "#ffffff"));
  const raised = color("bg-5", color("raise", dark ? "#1d1d21" : "#f4f4f6"));
  const line = color("l2", inkOn(surface, text) === text ? surface : raised);
  const action = color("accent-fill", accent);
  return {
    canvas,
    surface,
    raised,
    line: hexOf(line) ?? line,
    text,
    muted: color("t2", dark ? "#a1a1a1" : "#55575f"),
    accent,
    action,
    actionText: inkOn(action, "#ffffff"),
  };
}

/** Palette for a look without a file behind it. */
export function roughPalette(wear: Wear): Palette {
  return {
    "tv-bg": wear.canvas,
    "bg-2": wear.canvas,
    "bg-4": wear.surface,
    "bg-5": wear.raised,
    "tv-fg": wear.text,
    "t1": wear.text,
    "t2": wear.muted,
    "accent": wear.accent,
    "accent-fill": wear.action,
  };
}

export type ThemeClassification = {
  css: number;
  animated: boolean;
  calm: boolean;
  art: boolean;
  plain: boolean;
  hue: number;
};

/** Reads what a Tern CSS theme contains, for the catalog's filters and colour strip. */
export function classify(css: string, palette: Palette, mode: Mode): ThemeClassification {
  const animated = /@keyframes|animation\s*:/.test(css);
  const calm = /prefers-reduced-motion/.test(css);
  const art = /url\(\s*["']?(?:data:image|\/|\.|[a-z0-9_-]+\.(?:png|jpe?g|gif|webp|svg))/i.test(css);
  const body = css.replace(/:root\s*\{[^}]*\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "").trim();
  const plain = body.length === 0 && !art;
  const accent = wearOf(lookPalette(palette, mode), mode).accent;
  return { css: css.length, animated, calm, art, plain, hue: hueOf(accent) };
}

const hueOf = (hex: string): number => {
  const n = Number.parseInt(hex.slice(1), 16);
  const [r, g, b] = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255] as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max - min < 0.04) return 360 + (1 - max) * 20;
  const delta = max - min;
  const hue = max === r ? (g - b) / delta + (g < b ? 6 : 0) : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  return (hue * 60) % 360;
};

/** Resolves every look of a theme file into palettes and wear colours. */
export function resolveTheme(file: ThemeFile): Pick<CatalogTheme, "modes" | "palettes" | "css" | "animated" | "calm" | "art" | "hue"> {
  const modes: Partial<Record<Mode, Wear>> = {};
  const palettes: Partial<Record<Mode, Palette>> = {};
  let animated = false;
  let calm = false;
  let art = false;
  let css = 0;
  let hue = 360;
  for (const mode of Object.keys(file.css) as Mode[]) {
    const text = file.css[mode] ?? "";
    if (!text) continue;
    const parsed = parsePalette(text);
    const resolved = lookPalette(parsed, mode);
    const info = classify(text, parsed, mode);
    css += info.css;
    animated ||= info.animated;
    calm ||= info.calm;
    art ||= info.art;
    palettes[mode] = withRemembered(parsed, resolved);
    modes[mode] = wearOf(palettes[mode]!, mode);
    if (mode === "dark") hue = info.hue;
  }
  if (modes.dark) hue = classify(file.css.dark ?? "", parsePalette(file.css.dark ?? ""), "dark").hue;
  else if (file.css.light) hue = classify(file.css.light, parsePalette(file.css.light), "light").hue;
  return { modes, palettes, css, animated, calm, art, hue };
}

function withRemembered(parsed: Palette, resolved: Palette): Palette {
  const merged: Palette = { ...parsed };
  for (const [key, value] of Object.entries(resolved)) merged[key] = value;
  return merged;
}

/** Builds a complete Tern CSS theme from a background and an accent, for the maker. */
export function composeTheme(name: string, bg: string, accent: string, mode: Mode): { css: string; palette: Palette; file: string } {
  const dark = mode === "dark";
  const fg = inkOn(bg, dark ? "#f2f2f5" : "#141418");
  const mix = (amount: number) => {
    const num = Number.parseInt(bg.slice(1), 16);
    const [r, g, b] = [((num >> 16) & 255), ((num >> 8) & 255), (num & 255)] as [number, number, number];
    const target = dark ? 255 : 0;
    const blend = (v: number) => Math.round(v + (target - v) * amount).toString(16).padStart(2, "0");
    return `#${blend(r)}${blend(g)}${blend(b)}`;
  };
  const card = mix(dark ? 0.06 : 0.03);
  const raise = mix(dark ? 0.11 : 0.05);
  const line = mix(dark ? 0.18 : 0.12);
  const muted = inkOn(bg, dark ? "#a6a6b0" : "#60606a");
  const accentFill = contrast(accent, "#ffffff") >= 4.5 ? accent : inkOn(accent, bg);
  const palette: Palette = {
    "tv-bg": bg,
    "tv-fg": fg,
    "tv-cur": accent,
    "tv-cur-ink": inkOn(accent, bg),
    "bg-1": bg,
    "bg-2": bg,
    "bg-3": bg,
    "bg-4": card,
    "bg-5": raise,
    "bg-6": line,
    "l2": line,
    "t1": fg,
    "t2": muted,
    "t3": muted,
    "accent": accent,
    "accent-fill": accentFill,
    "ok": dark ? "#3ecf8e" : "#1a7f4b",
    "warn": dark ? "#f5a524" : "#9a6200",
    "bad": dark ? "#ff6166" : "#b3261e",
  };
  const lines = Object.entries(palette).map(([key, value]) => `  --${key}: ${value};`);
  const css = `/* ${name} · made at tern-themes */\n:root {\n  color-scheme: ${mode};\n${lines.join("\n")}\n}\n`;
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "my-theme";
  const file = `${mode}-${slug}.css`;
  return { css, palette, file };
}
