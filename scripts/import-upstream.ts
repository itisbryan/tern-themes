// Converts every theme in fursonek/t3code-themes (T3 Code's community catalog) into a Tern CSS
// theme. Hosted T3 themes are converted from their JSON; the rest are fetched from their
// GitHub raw file (or the t3themes.com gallery repository) and converted too. T3-specific CSS
// rules and background artwork are dropped: a Tern theme is its :root variables. The nine
// hand-written local themes are left alone: only upstream-owned dirs are removed.
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { convertTheme } from "./convert.ts";

const root = path.resolve(import.meta.dirname, "..");
const upstream = JSON.parse(await readFile("/tmp/up/src/data/catalog.json", "utf8")) as UpstreamCatalog;
const bundles = path.join(root, "plugin/themes");
const licenses = path.join(root, "public/licenses");
await mkdir(bundles, { recursive: true });
const LOCAL_THEMES: Record<string, true> = {
  "aurora-drift": true, "copper-patina": true, "ember-dusk": true, "golden-hour": true,
  "mono-ink": true, "moss-stone": true, "neon-alley": true, "nordic-fjord": true, "sakura-night": true,
};
for (const dir of await readdir(bundles).catch(() => [])) {
  if (!LOCAL_THEMES[dir]) await rm(path.join(bundles, dir), { recursive: true, force: true });
}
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

/** Tern theme ids may not lead with a digit, so `05-arcs` lands as `arcs-05`. */
const safeSlug = (slug: string): string => {
  if (slug[0] < "0" || slug[0] > "9") return slug;
  const dash = slug.indexOf("-");
  return dash > 0 ? `${slug.slice(dash + 1)}-${slug.slice(0, dash)}` : slug;
};

const rawUrlOf = (theme: UpstreamTheme): string | null => {
  // blockworks was removed from the upstream `main` branch; fetch the last commit that had it.
  if (theme.slug === "blockworks") {
    return "https://raw.githubusercontent.com/wrestle-R/T3code-Themes/6c9e619569cbbfd7793c55ad3973bfc8a0acd418/next/public/downloads/blockworks.json";
  }
  const github = /^https:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+)$/.exec(theme.url);
  if (github) return `https://raw.githubusercontent.com/${github[1]}/${github[2]}/${github[3]}/${github[4]}`;
  if (theme.url.startsWith("https://t3themes.com/")) {
    // The gallery slugs carry a `-t3themes` suffix that the file name does not.
    const file = theme.slug.replace(/-t3themes$/, "");
    return `https://raw.githubusercontent.com/SunkenInTime/t3-themes/main/themes/${file}.json`;
  }
  return null;
};

const results: Imported[] = [];
let converted = 0;
let failed = 0;

await pool(upstream.themes, 24, async (theme) => {
  const slug = safeSlug(theme.slug);
  let source: unknown = null;
  const fromHosted = theme.hosted;
  if (theme.hosted) {
    source = JSON.parse(await readFile(`/tmp/up/public/themes/${theme.slug}.json`, "utf8"));
  } else {
    const rawUrl = rawUrlOf(theme);
    // A burst of 24 parallel fetches drops the odd request; one retry recovers them.
    for (let attempt = 0; attempt < 2 && !source; attempt++) {
      try {
        const response = await fetch(rawUrl!);
        if (response.ok) source = await response.json();
      } catch {
        source = null;
      }
    }
  }
  if (!source || typeof source !== "object") {
    failed++;
    console.error("UNFETCHED", slug);
    results.push({ ...theme, slug, imported: false, hosted: false });
    return;
  }
  try {
    const file = source as Parameters<typeof convertTheme>[0];
    const result = convertTheme(file);
    const dir = path.join(bundles, slug);
    await mkdir(dir, { recursive: true });
    for (const [mode, css] of Object.entries(result.css)) {
      await writeFile(path.join(dir, `${mode}-${slug}.css`), css);
    }
    const manifest = {
      id: slug,
      name: theme.name,
      author: typeof file.author === "string" ? file.author : theme.author,
      about: theme.about || (typeof file.description === "string" ? file.description : ""),
      license: theme.license ?? "See source repository",
      source: theme.url,
      added: theme.added,
      stars: theme.stars,
      css: Object.fromEntries(Object.keys(result.css).map((mode) => [mode, `${mode}-${slug}.css`])),
    };
    await writeFile(path.join(dir, "theme.json"), JSON.stringify(manifest, null, 2) + "\n");
    results.push({
      ...theme,
      slug,
      author: manifest.author,
      about: manifest.about,
      hosted: true,
      imported: fromHosted,
    });
    converted++;
  } catch (error) {
    failed++;
    console.error("FAILED", slug, (error as Error).message);
    results.push({ ...theme, slug, imported: false, hosted: false });
  }
});

results.sort((a, b) => a.slug.localeCompare(b.slug));
await writeFile(
  path.join(root, "src/data/t3-imported.json"),
  JSON.stringify({ updated: upstream.updated, repos: upstream.repos, themes: results }, null, 1) + "\n",
);
console.log({ converted, failed, total: results.length });
