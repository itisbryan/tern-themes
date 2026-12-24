// Converts every theme in fursonek/t3code-themes (T3 Code's community catalog) into a Tern CSS
// theme. Hosted T3 themes are converted from their JSON; linked themes are fetched from their
// GitHub raw file (or the t3themes.com gallery repository) and converted too. T3-specific CSS
// rules and background artwork are dropped: a Tern theme is its :root variables.
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { convertTheme } from "./convert.ts";

const root = path.resolve(import.meta.dirname, "..");
const upstream = JSON.parse(await readFile("/tmp/up/src/data/catalog.json", "utf8")) as UpstreamCatalog;
const bundles = path.join(root, "plugin/themes");
const licenses = path.join(root, "public/licenses");
await rm(bundles, { recursive: true, force: true });
await mkdir(bundles, { recursive: true });
await rm(licenses, { recursive: true, force: true });
await mkdir(licenses, { recursive: true });
for (const file of await (await import("node:fs/promises")).readdir("/tmp/up/public/licenses")) {
  await (await import("node:fs/promises")).copyFile(path.join("/tmp/up/public/licenses", file), path.join(licenses, file));
}

type UpstreamTheme = {
  slug: string;
  name: string;
  author: string;
  repo: string;
  url: string;
  about: string;
  stars: number;
  added: string;
  license: string | null;
  hosted: boolean;
  css?: number;
  animated?: boolean;
  calm?: boolean;
  art?: boolean;
  modes?: Record<string, unknown>;
  hue?: number;
};
type UpstreamCatalog = { updated: string; repos: number; themes: UpstreamTheme[] };

type Imported = UpstreamTheme & { imported: boolean };

const pool = async <T>(items: T[], limit: number, work: (item: T) => Promise<void>) => {
  let index = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (index < items.length) await work(items[index++]!);
    }),
  );
};

const rawUrlOf = (theme: UpstreamTheme): string | null => {
  const github = /^https:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+)$/.exec(theme.url);
  if (github) return `https://raw.githubusercontent.com/${github[1]}/${github[2]}/${github[3]}/${github[4]}`;
  if (theme.url.startsWith("https://t3themes.com/")) {
    return `https://raw.githubusercontent.com/SunkenInTime/t3-themes/main/themes/${theme.slug}.json`;
  }
  return null;
};

const results: Imported[] = [];
let converted = 0;
let linkedOnly = 0;
let failed = 0;

await pool(upstream.themes, 24, async (theme) => {
  let source: unknown = null;
  let fromHosted = theme.hosted;
  if (theme.hosted) {
    source = JSON.parse(await readFile(`/tmp/up/public/themes/${theme.slug}.json`, "utf8"));
  } else {
    const rawUrl = rawUrlOf(theme);
    if (rawUrl) {
      try {
        const response = await fetch(rawUrl);
        if (response.ok) source = await response.json();
      } catch {
        source = null;
      }
    }
  }
  if (!source || typeof source !== "object" || !("colors" in source)) {
    results.push({ ...theme, imported: false, hosted: false });
    linkedOnly++;
    return;
  }
  try {
    const file = source as Parameters<typeof convertTheme>[0];
    const result = convertTheme(file);
    const dir = path.join(bundles, theme.slug);
    await mkdir(dir, { recursive: true });
    for (const [mode, css] of Object.entries(result.css)) {
      await writeFile(path.join(dir, `${mode}-${theme.slug}.css`), css);
    }
    const manifest = {
      id: theme.slug,
      name: theme.name,
      author: typeof file.author === "string" ? file.author : theme.author,
      about: theme.about || (typeof file.description === "string" ? file.description : ""),
      license: theme.license ?? "See source repository",
      source: theme.url,
      added: theme.added,
      stars: theme.stars,
      css: Object.fromEntries(Object.keys(result.css).map((mode) => [mode, `${mode}-${theme.slug}.css`])),
    };
    await writeFile(path.join(dir, "theme.json"), JSON.stringify(manifest, null, 2) + "\n");
    results.push({
      ...theme,
      author: manifest.author,
      about: manifest.about,
      hosted: true,
      imported: fromHosted,
    });
    converted++;
  } catch (error) {
    failed++;
    console.error("FAILED", theme.slug, (error as Error).message);
    results.push({ ...theme, imported: false, hosted: false });
    linkedOnly++;
  }
});

results.sort((a, b) => a.slug.localeCompare(b.slug));
await writeFile(
  path.join(root, "src/data/t3-imported.json"),
  JSON.stringify({ updated: upstream.updated, repos: upstream.repos, themes: results }, null, 1) + "\n",
);
console.log({ converted, linkedOnly, failed, total: results.length });
