// Converts a T3 Code theme file into Tern CSS looks (dark and light), mapping T3's colour roles
// onto Tern's theme variables. T3's own app CSS (which targets T3's DOM and background images) is
// deliberately not carried over: Tern themes are CSS variables plus whatever rules apply to Tern.
import { looksLikeTheme, normalizeTheme, resolvePalettes } from "./upstream-engine/resolve.ts";
import type { ThemeFile as T3ThemeFile } from "./upstream-engine/types.ts";
import type { Mode } from "../src/engine/types.ts";

export type T3Theme = {
  id?: string;
  name: string;
  appearance: Mode;
  canvas?: string;
  accent?: string;
  colors?: Record<string, string>;
  variants?: Partial<Record<Mode, Record<string, string>>>;
  css?: string;
  author?: string;
  description?: string;
};

const rgbOf = (hex: string): [number, number, number] => {
  const n = Number.parseInt(hex.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const hexOf = ([r, g, b]: [number, number, number]) =>
  `#${[r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("")}`;
const alphaOf = (hex: string) => (hex.length >= 9 ? Number.parseInt(hex.slice(7, 9), 16) / 255 : 1);
const flatten = (hex: string, over: string): string => {
  const a = alphaOf(hex);
  if (a >= 1) return hex.slice(0, 7).toLowerCase();
  const [r, g, b] = rgbOf(hex);
  const [or, og, ob] = rgbOf(over);
  return hexOf([or + (r - or) * a, og + (g - og) * a, ob + (b - ob) * a]);
};
const mix = (a: string, b: string, amount: number): string => {
  const [ar, ag, ab] = rgbOf(a);
  const [br, bg, bb] = rgbOf(b);
  return hexOf([ar + (br - ar) * amount, ag + (bg - ag) * amount, ab + (bb - ab) * amount]);
};
const luminance = (hex: string): number => {
  const [r, g, b] = rgbOf(hex).map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string, b: string): number => {
  const [lo, hi] = [luminance(a), luminance(b)].sort((x, y) => x - y) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};
export const inkOn = (paint: string, wish: string): string =>
  contrast(paint, wish) >= 4.5 ? wish : contrast(paint, "#000000") >= contrast(paint, "#ffffff") ? "#000000" : "#ffffff";
/** Moves `color` toward whichever of black or white contrasts the ground more until `ratio` is met. */
const relight = (color: string, bg: string, ratio: number): string => {
  if (contrast(color, bg) >= ratio) return color;
  const target = contrast(bg, "#ffffff") >= contrast(bg, "#000000") ? "#ffffff" : "#000000";
  let out = color;
  for (let i = 0; i < 40 && contrast(out, bg) < ratio; i++) out = mix(out, target, 0.07);
  return out;
};
/** True when the ground is dark enough that text on it should be light. */
const isDarkGround = (hex: string): boolean => luminance(hex) < 0.18;

const BLUE: Record<Mode, string> = { dark: "#5b8cff", light: "#2f5fd0" };
const MAGENTA: Record<Mode, string> = { dark: "#c792ea", light: "#9333ea" };
const CYAN: Record<Mode, string> = { dark: "#4fd2ee", light: "#0e7490" };
const GREEN: Record<Mode, string> = { dark: "#3ecf8e", light: "#1a7f4b" };
const LIVE: Record<Mode, string> = { dark: "#a86af4", light: "#7c3aed" };

export type ConvertedLook = { css: string; palette: Record<string, string> };

/** One mode's Tern variables from a resolved T3 role palette. */
export function convertLook(roles: Record<string, string>, mode: Mode, name: string): ConvertedLook {
  const dark = mode === "dark";
  const base = dark ? "#000000" : "#ffffff";
  const raw = (key: string, fallback: string): string => flatten(roles[key] ?? fallback, base);

  const tvBg = raw("terminalBackground", raw("canvas", dark ? "#0b0b0c" : "#fcfcfb"));
  const chrome = raw("chrome", raw("canvas", tvBg));
  const tvFg = relight(raw("terminalForeground", raw("text", dark ? "#e4e4e7" : "#1f2126")), tvBg, 4.5);
  const tvCur = relight(raw("terminalCursor", raw("accent", BLUE[mode])), tvBg, 3);
  const tvSel = raw("terminalSelection", raw("accentSurface", chrome));

  const bg1 = raw("secondary", raw("surface", chrome));
  const bg2 = chrome;
  // --bg-3 paints pane content. Keep it on the terminal ground when chrome and terminal
  // share polarity, but on a light theme with a dark terminal it must stay light: Tern
  // draws chat text in --t1 (relit for the light chrome), so a dark pane would hide it.
  const bg3 = isDarkGround(tvBg) === isDarkGround(chrome) ? tvBg : chrome;
  const bg4 = raw("surface", chrome);
  const bg5 = raw("surfaceRaised", bg4);
  const bg6 = raw("surfaceOverlay", bg5);

  const textGround = [bg2, bg4, bg3].filter((ground) => ground !== tvBg);
  const relightText = (color: string, ratio: number): string => {
    let out = color;
    for (const ground of textGround) out = relight(out, ground, ratio);
    return out;
  };
  const t1 = relightText(raw("text", tvFg), 4.5);
  const t2 = relightText(raw("textMuted", raw("mutedForeground", bg2)), 4.5);
  const t3 = relightText(raw("secondaryLabel", raw("textMuted", bg2)), 4.5);
  const t4 = relightText(raw("placeholder", raw("textMuted", bg2)), 3);

  const accent = relight(raw("accent", BLUE[mode]), bg2, 3);
  const accentInk = relight(accent, bg2, 4.5);
  const accentFill = relight(raw("messageAction", accent), "#ffffff", 4.5);

  const ok = relight(GREEN[mode], bg2, 4.5);
  const warn = relight(raw("warning", dark ? "#f5a524" : "#9a6200"), bg2, 4.5);
  const bad = relight(raw("error", dark ? "#ff6166" : "#b3261e"), bg2, 4.5);
  const live = relight(LIVE[mode], bg2, 4.5);
  const okFill = relight(ok, "#ffffff", 4.5);
  const warnFill = relight(warn, "#ffffff", 4.5);
  const badFill = relight(bad, "#ffffff", 4.5);
  const liveFill = relight(live, "#ffffff", 4.5);

  const ansi0 = mix(tvBg, tvFg, 0.18);
  const ansi7 = mix(tvBg, tvFg, 0.78);
  const ansi8 = relight(t2, tvBg, 3);
  const ansi1 = relight(bad, tvBg, 3);
  const ansi2 = relight(ok, tvBg, 3);
  const ansi3 = relight(warn, tvBg, 3);
  const ansi4 = relight(BLUE[mode], tvBg, 3);
  const ansi5 = relight(MAGENTA[mode], tvBg, 3);
  const ansi6 = relight(CYAN[mode], tvBg, 3);
  const bright = (c: string) => relight(mix(c, "#ffffff", 0.2), tvBg, 3);
  const ansi9 = bright(ansi1);
  const ansi10 = bright(ansi2);
  const ansi11 = bright(ansi3);
  const ansi12 = bright(ansi4);
  const ansi13 = bright(ansi5);
  const ansi14 = bright(ansi6);
  const ansi15 = tvFg;

  const palette: Record<string, string> = {
    "tv-bg": tvBg,
    "tv-fg": tvFg,
    "tv-cur": tvCur,
    "tv-cur-ink": inkOn(tvCur, tvBg),
    "tv-sel": tvSel,
    "bg-1": bg1,
    "bg-2": bg2,
    "bg-3": bg3,
    "bg-4": bg4,
    "bg-5": bg5,
    "bg-6": bg6,
    t1,
    t2,
    t3,
    t4,
    ink: t1,
    accent,
    "accent-ink": accentInk,
    "accent-fill": accentFill,
    ok,
    "ok-fill": okFill,
    warn,
    "warn-fill": warnFill,
    bad,
    "bad-fill": badFill,
    live,
    "live-fill": liveFill,
    ansi0,
    ansi1,
    ansi2,
    ansi3,
    ansi4,
    ansi5,
    ansi6,
    ansi7,
    ansi8,
    ansi9,
    ansi10,
    ansi11,
    ansi12,
    ansi13,
    ansi14,
    ansi15,
    "tk-comment": t3,
    "tk-doc": t3,
    "tk-keyword": ansi5,
    "tk-function": ansi4,
    "tk-macro": ansi5,
    "tk-variable": t1,
    "tk-property": ansi12,
    "tk-string": ansi2,
    "tk-escape": ansi3,
    "tk-number": ansi3,
    "tk-constant": ansi3,
    "tk-type": ansi6,
    "tk-tag": ansi1,
    "tk-heading": ansi5,
    "tk-link": ansi4,
    "tk-operator": ansi1,
    "tk-punct": t2,
    "tk-inserted": ansi2,
    "tk-deleted": ansi1,
    "omp-mdHeading": ansi5,
    "omp-mdLink": ansi4,
    "omp-mdCode": ansi3,
    "omp-mdQuote": t2,
    "omp-mdListBullet": accentInk,
    "omp-syntaxKeyword": ansi5,
    "omp-syntaxString": ansi2,
    "omp-syntaxNumber": ansi3,
    "omp-syntaxFunction": ansi4,
    "omp-syntaxType": ansi6,
    "omp-syntaxComment": t3,
    "omp-toolDiffAdded": ansi2,
    "omp-toolDiffRemoved": ansi1,
  };
  const lines = Object.entries(palette).map(([key, value]) => `  --${key}: ${value};`);
  const css = `/* ${name} · ${mode} look for Tern. Save as ${mode}-<name>.css in your Tern themes folder. */\n:root {\n  color-scheme: ${mode};\n${lines.join("\n")}\n}\n`;
  return { css, palette };
}

export type ConvertedTheme = {
  appearance: Mode | "both";
  css: Partial<Record<Mode, string>>;
};

/** Every look a T3 theme file defines, as Tern CSS. */
export function convertTheme(theme: T3Theme): ConvertedTheme {
  // Themes-folder files may leave out `version`, `id` and `colors`; normalizeTheme fills
  // them from canvas/accent so resolvePalettes can lay them out like any other theme.
  const file = looksLikeTheme(theme) ? normalizeTheme(theme as Record<string, unknown>, theme.id ?? "") : theme;
  const resolved = resolvePalettes(file as unknown as T3ThemeFile);
  const css: Partial<Record<Mode, string>> = {};
  for (const mode of ["dark", "light"] as Mode[]) {
    const roles = resolved[mode];
    if (roles) css[mode] = convertLook(roles, mode, theme.name).css;
  }
  const keys = Object.keys(css) as Mode[];
  const appearance: Mode | "both" = keys.length === 2 ? "both" : keys[0] ?? theme.appearance;
  return { appearance, css };
}

