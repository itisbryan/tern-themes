// Photographs every hosted theme in the Tern preview window: public/shots/<slug>.<mode>.webp.
// Options: --only=a,b
import { access, mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";
import sharp from "sharp";
import type { Catalog, Mode, ThemeFile } from "../src/engine/types.ts";
import { PREVIEW_HEIGHT, PREVIEW_WIDTH, previewDocument } from "../src/preview/document.ts";

const root = path.resolve(import.meta.dirname, "..");
const args = Object.fromEntries(process.argv.slice(2).map((arg) => arg.replace(/^--/, "").split("=")));
const outDir = path.resolve(root, args.out ?? "public/shots");
const only = args.only?.split(",");
const PAGES = Number(args.pages ?? 4);

const catalog = JSON.parse(await readFile(path.join(root, "src/data/catalog.json"), "utf8")) as Catalog;
const appCss = await readFile(path.join(root, "src/preview/app.css"), "utf8");
const inter = await readFile(path.join(root, "node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2"));
const fontCss = `@font-face{font-family:"Inter Variable";font-weight:100 900;src:url(data:font/woff2;base64,${inter.toString("base64")}) format("woff2")}`;
const html = previewDocument(fontCss + appCss);
await mkdir(outDir, { recursive: true });

const candidates = [
  process.env.CHROME_PATH,
  path.join(process.env.HOME ?? "", "Library/Caches/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-mac-arm64/chrome-headless-shell"),
].filter((value): value is string => Boolean(value));
let executablePath: string | undefined;
for (const candidate of candidates) {
  try {
    await access(candidate);
    executablePath = candidate;
    break;
  } catch {
    // try the next candidate
  }
}

type Job = { slug: string; mode: Mode; file: ThemeFile; image?: string };
const jobs: Job[] = [];
for (const entry of catalog.themes) {
  if (!entry.hosted || (only && !only.includes(entry.slug))) continue;
  const file = JSON.parse(await readFile(path.join(root, `public/themes/${entry.slug}.json`), "utf8")) as ThemeFile;
  for (const mode of Object.keys(file.css) as Mode[]) jobs.push({ slug: entry.slug, mode, file, image: entry.image });
}

const started = Date.now();
const browser = await chromium.launch(
  executablePath
    ? { executablePath, args: ["--force-color-profile=srgb"] }
    : { channel: "chrome", args: ["--force-color-profile=srgb"] },
);
let next = 0;
let taken = 0;
const failed: string[] = [];
await Promise.all(
  Array.from({ length: Math.min(PAGES, jobs.length) }, async () => {
    const context = await browser.newContext({ viewport: { width: PREVIEW_WIDTH, height: PREVIEW_HEIGHT } });
    const page = await context.newPage();
    page.setDefaultTimeout(15_000);
    while (next < jobs.length) {
      const job = jobs[next++]!;
      try {
        await page.setContent(html);
        const image = job.image
          ? `data:image/${job.image.endsWith(".gif") ? "gif" : "jpeg"};base64,${(await readFile(path.join(root, "public/themes", job.image))).toString("base64")}`
          : undefined;
        await page.evaluate(
          (state: { mode: string; palette: Record<string, string>; css: string; image?: string; opacity?: number }) => {
            const doc = document;
            const root = doc.documentElement;
            root.style.colorScheme = state.mode;
            root.dataset.mode = state.mode;
            doc.getElementById("theme")!.textContent = state.css;
            for (const [key, value] of Object.entries(state.palette)) root.style.setProperty(`--${key}`, value);
            const wallpaper = doc.querySelector<HTMLElement>(".wallpaper");
            if (wallpaper && state.image) {
              wallpaper.style.backgroundImage = `url("${state.image}")`;
              wallpaper.style.setProperty("--bg-opacity", String((state.opacity ?? 40) / 100));
            }
          },
          { mode: job.mode, palette: job.file.palettes?.[job.mode] ?? {}, css: job.file.css[job.mode] ?? "", image, opacity: job.file.opacity },
        );
        await page.evaluate(() => document.fonts.ready);
        // GIF first frames decode asynchronously; a short beat lets the wallpaper paint.
        await new Promise((done) => setTimeout(done, 220));
        const png = await page.screenshot({ type: "png" });
        await sharp(png).resize(880).webp({ quality: 74 }).toFile(path.join(outDir, `${job.slug}.${job.mode}.webp`));
        taken++;
      } catch (error) {
        failed.push(`${job.slug}.${job.mode}: ${(error as Error).message.split("\n")[0]}`);
      }
    }
  }),
);
await browser.close();
console.log(`${taken} taken, ${failed.length} failed, ${((Date.now() - started) / 1000).toFixed(0)}s`);
if (failed.length) console.log(failed.slice(0, 10).join("\n"));
