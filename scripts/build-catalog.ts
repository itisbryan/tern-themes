// Builds src/data/catalog.json and public/themes/<slug>.json from plugin/themes/<slug>/theme.json.
// Every theme in the catalog is hosted: import-upstream converts what it fetches and the
// builder drops anything it could not convert. Run after adding or editing a theme: `npm run catalog`.
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { resolveTheme } from "../src/engine/tern.ts";
import type { Catalog, CatalogTheme, Mode, Palette, ThemeFile } from "../src/engine/types.ts";

const root = path.resolve(import.meta.dirname, "..");
const bundles = path.join(root, "plugin/themes");
const publicThemes = path.join(root, "public/themes");
const catalogPath = path.join(root, "src/data/catalog.json");

type Manifest = {
  id: string;
  name: string;
  author: string;
  about: string;
  license: string;
  added: string;
  stars?: number;
  source?: string;
  css: Partial<Record<Mode, string>>;
};
const SWATCHES = [
  "tv-bg", "bg-2", "bg-3", "bg-4", "bg-5", "tv-fg", "t1", "t2", "t3", "accent", "accent-fill", "ok", "warn", "bad",
  "ansi1", "ansi2", "ansi3", "ansi4", "ansi5", "ansi6", "ansi7",
];

await rm(publicThemes, { recursive: true, force: true });
await mkdir(publicThemes, { recursive: true });

const repoOf = (source?: string): string => {
  const github = source ? /^https:\/\/github\.com\/([^/]+)\/([^/]+)/.exec(source) : null;
  return github ? `${github[1]}/${github[2]}` : "itisbryan/tern-themes";
};
const leanPalette = (palette: Palette): Palette =>
  Object.fromEntries(SWATCHES.flatMap((key) => (palette[key] ? [[key, palette[key]!]] : [])));

const themes: CatalogTheme[] = [];
for (const dir of (await readdir(bundles)).sort()) {
  const base = path.join(bundles, dir);
  const manifest = JSON.parse(await readFile(path.join(base, "theme.json"), "utf8")) as Manifest;
  const css: Partial<Record<Mode, string>> = {};
  for (const mode of ["dark", "light"] as Mode[]) {
    const file = manifest.css[mode];
    if (file) css[mode] = await readFile(path.join(base, file), "utf8");
  }
  const file: ThemeFile = {
    version: 1,
    id: manifest.id,
    name: manifest.name,
    author: manifest.author,
    about: manifest.about,
    license: manifest.license,
    appearance: css.dark && css.light ? "both" : css.dark ? "dark" : "light",
    css,
    palettes: {},
  };
  const resolved = resolveTheme(file);
  file.palettes = resolved.palettes;
  await writeFile(path.join(publicThemes, `${manifest.id}.json`), JSON.stringify(file, null, 2) + "\n");
  const lean = Object.fromEntries(
    Object.entries(resolved.palettes).map(([mode, palette]) => [mode, leanPalette(palette!)]),
  ) as Partial<Record<Mode, Palette>>;

  themes.push({
    slug: manifest.id,
    name: manifest.name,
    author: manifest.author,
    repo: repoOf(manifest.source),
    url: manifest.source ?? `https://github.com/itisbryan/tern-themes/tree/main/plugin/themes/${manifest.id}`,
    about: manifest.about,
    stars: manifest.stars ?? 0,
    added: manifest.added,
    license: manifest.license,
    css: resolved.css,
    animated: resolved.animated,
    calm: resolved.calm,
    art: resolved.art,
    modes: resolved.modes,
    palettes: lean,
    hue: resolved.hue,
  });
}

let updated = "2026-12-23";
try {
  const imported: unknown = JSON.parse(await readFile(path.join(root, "src/data/t3-imported.json"), "utf8"));
  if (imported && typeof imported === "object" && "updated" in imported && typeof imported.updated === "string") {
    updated = imported.updated;
  }
} catch {
  // No import metadata yet; keep the fallback date.
}

themes.sort((a, b) => a.name.localeCompare(b.name));
const catalog: Catalog = { updated, repos: new Set(themes.map((theme) => theme.repo)).size, themes };
await mkdir(path.dirname(catalogPath), { recursive: true });
await writeFile(catalogPath, JSON.stringify(catalog) + "\n");

// The plugin reads one small index instead of 1,400 theme.json files, so its picker stays
// within Tern's 50 ms command budget.
const index = [];
for (const dir of (await readdir(bundles)).sort()) {
  const manifest = JSON.parse(await readFile(path.join(bundles, dir, "theme.json"), "utf8")) as Manifest;
  index.push({ id: manifest.id, name: manifest.name, css: manifest.css });
}
await writeFile(path.join(root, "plugin/index.json"), JSON.stringify(index) + "\n");
console.log(`${themes.length} themes in catalog`);
