// Builds src/data/catalog.json and public/themes/<slug>.json from plugin/themes/<slug>/theme.json.
// Run after editing or adding a bundled theme: `npm run catalog`.
import { copyFile, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { resolveTheme } from "../src/engine/tern.ts";
import type { Catalog, CatalogTheme, Mode, ThemeFile } from "../src/engine/types.ts";

const root = path.resolve(import.meta.dirname, "..");
const bundles = path.join(root, "plugin/themes");
const publicThemes = path.join(root, "public/themes");
const publicShots = path.join(root, "public/shots");
const catalogPath = path.join(root, "src/data/catalog.json");

type Manifest = {
  id: string;
  name: string;
  author: string;
  about: string;
  license: string;
  added: string;
  background?: string;
  opacity?: number;
  css: Partial<Record<Mode, string>>;
};

await rm(publicThemes, { recursive: true, force: true });
await mkdir(publicThemes, { recursive: true });

const themes: CatalogTheme[] = [];
for (const dir of (await readdir(bundles)).sort()) {
  const base = path.join(bundles, dir);
  const manifest = JSON.parse(await readFile(path.join(base, "theme.json"), "utf8")) as Manifest;
  const css: Partial<Record<Mode, string>> = {};
  for (const mode of ["dark", "light"] as Mode[]) {
    const file = manifest.css[mode];
    if (file) css[mode] = await readFile(path.join(base, file), "utf8");
  }

  let image: string | undefined;
  if (manifest.background) {
    const ext = path.extname(manifest.background);
    image = `${manifest.id}${ext}`;
    await copyFile(path.join(base, manifest.background), path.join(publicThemes, image));
  }

  const file: ThemeFile = {
    version: 1,
    id: manifest.id,
    name: manifest.name,
    author: manifest.author,
    about: manifest.about,
    license: manifest.license,
    appearance: css.dark && css.light ? "both" : css.dark ? "dark" : "light",
    background: image,
    opacity: manifest.opacity,
    css,
    palettes: {},
  };
  const resolved = resolveTheme(file);
  file.palettes = resolved.palettes;
  await writeFile(path.join(publicThemes, `${manifest.id}.json`), JSON.stringify(file, null, 2) + "\n");

  themes.push({
    slug: manifest.id,
    name: manifest.name,
    author: manifest.author,
    repo: "itisbryan/tern-themes",
    url: `https://github.com/itisbryan/tern-themes/tree/main/plugin/themes/${manifest.id}`,
    about: manifest.about,
    stars: 0,
    added: manifest.added,
    license: manifest.license,
    hosted: true,
    css: resolved.css,
    animated: Boolean(image?.endsWith(".gif")) || resolved.animated,
    calm: resolved.calm || Boolean(image?.endsWith(".gif")),
    art: Boolean(image) || resolved.art,
    image,
    opacity: manifest.opacity ?? 40,
    modes: resolved.modes,
    palettes: resolved.palettes,
    hue: resolved.hue,
  });
}

themes.sort((a, b) => a.name.localeCompare(b.name));
const catalog: Catalog = { updated: new Date().toISOString().slice(0, 10), repos: 1, themes };
await mkdir(path.dirname(catalogPath), { recursive: true });
await writeFile(catalogPath, JSON.stringify(catalog) + "\n");
await mkdir(publicShots, { recursive: true });
console.log(`${themes.length} themes in catalog`);
