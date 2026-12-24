// Gives every hosted theme its own dist/t/<slug>/index.html, so links open directly on static
// hosting and show the theme's name and picture when shared. Also writes 404.html and sitemap.xml.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Catalog } from "../src/engine/types.ts";
import { themePage } from "./page.ts";

const root = path.resolve(import.meta.dirname, "..");
const dist = path.join(root, "dist");
const base = process.env.BASE_PATH ?? "/tern-themes/";
/** Such as https://name.github.io. Pictures in shared links need a full address. */
const origin = (process.env.SITE_ORIGIN ?? "").replace(/\/$/, "");

const catalog = JSON.parse(await readFile(path.join(root, "src/data/catalog.json"), "utf8")) as Catalog;
const shell = await readFile(path.join(dist, "index.html"), "utf8");
const hosted = catalog.themes.filter((theme) => theme.hosted);

await Promise.all(
  hosted.map(async (theme) => {
    const dir = path.join(dist, "t", theme.slug);
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, "index.html"), themePage(shell, theme, `${origin}${base}`));
  }),
);
await writeFile(path.join(dist, "404.html"), shell);

// The built files contain other people's code and fonts, so their licences ship with them.
const notices = await Promise.all(
  [
    "node_modules/lucide-static/LICENSE",
    "node_modules/@fontsource-variable/mona-sans/LICENSE",
    "node_modules/@fontsource-variable/inter/LICENSE",
    "node_modules/react/LICENSE",
  ].map(async (file) => `${file}\n\n${await readFile(path.join(root, file), "utf8")}`),
);
await mkdir(path.join(dist, "licenses"), { recursive: true });
await writeFile(path.join(dist, "licenses/site.txt"), notices.join("\n\n----\n\n"));
if (origin) {
  const urls = ["", ...hosted.map((theme) => `t/${theme.slug}/`)].map((at) => `<url><loc>${origin}${base}${at}</loc></url>`);
  await writeFile(
    path.join(dist, "sitemap.xml"),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join("")}</urlset>\n`,
  );
}
console.log(`${hosted.length} theme pages`);
