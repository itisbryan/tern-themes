import type { Catalog, CatalogTheme, Mode, Palette, ThemeFile, Wear } from "../engine/types.ts";
import { roughPalette } from "../engine/tern.ts";
import catalogUrl from "../data/catalog.json?url";
import { fileUrl } from "./config.ts";

export let catalog: Catalog = { updated: "", repos: 0, themes: [] };
const bySlug = new Map<string, CatalogTheme>();

export async function loadCatalog() {
  const response = await fetch(catalogUrl);
  if (!response.ok) throw new Error(`The catalog did not load (${response.status}).`);
  catalog = (await response.json()) as Catalog;
  for (const theme of catalog.themes) bySlug.set(theme.slug, theme);
}

export const findTheme = (slug: string | null | undefined) =>
  slug ? bySlug.get(slug) : undefined;

export const other = (mode: Mode): Mode => (mode === "dark" ? "light" : "dark");
export const modeFor = (theme: CatalogTheme, wanted: Mode): Mode =>
  theme.modes[wanted] ? wanted : other(wanted);
export const wearOf = (theme: CatalogTheme, wanted: Mode): Wear =>
  theme.modes[modeFor(theme, wanted)]!;
export const paletteOf = (theme: CatalogTheme, wanted: Mode): Palette =>
  theme.palettes[modeFor(theme, wanted)] ?? roughPalette(wearOf(theme, wanted));

const strips = new Map<Mode, CatalogTheme[]>();
/** Themes that can be worn in this mode, in rainbow order. */
export function strip(mode: Mode): CatalogTheme[] {
  let list = strips.get(mode);
  if (!list) {
    list = catalog.themes
      .filter((theme) => theme.hosted && theme.modes[mode])
      .sort((a, b) => a.hue - b.hue || a.slug.localeCompare(b.slug));
    strips.set(mode, list);
  }
  return list;
}

export type LoadedTheme = {
  file: ThemeFile;
  text: string;
};
const loaded = new Map<string, Promise<LoadedTheme>>();
const settled = new Map<string, LoadedTheme>();
export const loadedNow = (slug: string) => settled.get(slug);

export function loadTheme(slug: string): Promise<LoadedTheme> {
  let promise = loaded.get(slug);
  if (!promise) {
    promise = (async () => {
      const response = await fetch(fileUrl(`${slug}.json`));
      if (!response.ok) throw new Error(`The theme file did not load (${response.status}).`);
      const text = await response.text();
      const file = JSON.parse(text) as ThemeFile;
      const theme = { file, text };
      settled.set(slug, theme);
      return theme;
    })();
    promise.catch(() => loaded.delete(slug));
    loaded.set(slug, promise);
  }
  return promise;
}

const rgb = (hex: string) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
/** "Redmean" distance: cheap, and close enough to how far apart two colours look. */
export function colorDistance(a: string, b: string): number {
  const [r1, g1, b1] = rgb(a) as [number, number, number];
  const [r2, g2, b2] = rgb(b) as [number, number, number];
  const mean = (r1 + r2) / 2;
  return Math.sqrt(
    (2 + mean / 256) * (r1 - r2) ** 2 + 4 * (g1 - g2) ** 2 + (2 + (255 - mean) / 256) * (b1 - b2) ** 2,
  );
}

export function similar(theme: CatalogTheme, mode: Mode, count: number): CatalogTheme[] {
  const mine = wearOf(theme, mode);
  const shownAs = modeFor(theme, mode);
  const perRepo = new Map<string, number>();
  return catalog.themes
    .filter((t) => t.hosted && t.slug !== theme.slug && t.modes[shownAs])
    .map((t) => {
      const w = t.modes[shownAs]!;
      return {
        t,
        d: colorDistance(w.canvas, mine.canvas) * 1.4 + colorDistance(w.accent, mine.accent) + colorDistance(w.action, mine.action) * 0.6,
      };
    })
    .sort((a, b) => a.d - b.d)
    .filter(({ t }) => {
      const seen = perRepo.get(t.repo) ?? 0;
      perRepo.set(t.repo, seen + 1);
      return seen < 2;
    })
    .slice(0, count)
    .map(({ t }) => t);
}

export type Sort = "popular" | "new" | "color" | "name";
export type Style = "animated" | "art" | "plain" | "both";
export type Query = { text: string; styles: Style[]; sort: Sort; links: boolean };

const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
export const hexIn = (text: string) => {
  const match = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(text.trim());
  // Three-letter words such as "bad" are hex too, so short forms need the #.
  if (!match || (match[1]!.length === 3 && !text.trim().startsWith("#"))) return null;
  const hex = match[1]!.toLowerCase();
  return `#${hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex}`;
};

export function search(query: Query, mode: Mode): CatalogTheme[] {
  const color = hexIn(query.text);
  const words = color ? [] : query.text.toLowerCase().split(/\s+/).filter(Boolean);
  const list = catalog.themes.filter((t) => {
    if (!t.modes[mode] || (!query.links && !t.hosted)) return false;
    if (query.styles.includes("animated") && !t.animated) return false;
    if (query.styles.includes("art") && !t.art) return false;
    if (query.styles.includes("plain") && (t.art || t.css > 0)) return false;
    if (query.styles.includes("both") && !(t.modes.dark && t.modes.light)) return false;
    if (words.length === 0) return true;
    const haystack = `${t.name} ${t.author} ${t.about} ${t.slug}`.toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
  if (color) {
    const near = (t: CatalogTheme) =>
      Math.min(colorDistance(t.modes[mode]!.accent, color), colorDistance(t.modes[mode]!.action, color), colorDistance(t.modes[mode]!.canvas, color));
    return list.map((t) => ({ t, d: near(t) })).sort((a, b) => a.d - b.d).map(({ t }) => t);
  }
  const links = (t: CatalogTheme) => Number(!t.hosted);
  if (query.sort === "name") return list.sort((a, b) => collator.compare(a.name, b.name));
  if (query.sort === "color") return list.sort((a, b) => links(a) - links(b) || a.hue - b.hue);
  if (query.sort === "new") return list.sort((a, b) => links(a) - links(b) || b.added.localeCompare(a.added) || b.stars - a.stars);
  return list.sort((a, b) => links(a) - links(b) || b.stars - a.stars || a.slug.localeCompare(b.slug));
}
