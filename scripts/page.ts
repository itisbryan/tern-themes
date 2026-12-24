import type { CatalogTheme } from "../src/engine/types.ts";

/** Theme names and descriptions come from strangers' repositories, so they are escaped here. */
const escape = (text: string) =>
  text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

function put(html: string, pattern: RegExp, value: string): string {
  if (!pattern.test(html)) throw new Error(`index.html has no match for ${pattern}`);
  return html.replace(pattern, () => value);
}

/** The site's HTML with the title, description and picture of one theme. */
export function themePage(shell: string, theme: CatalogTheme, site: string): string {
  const title = escape(`${theme.name} for Tern | Tern Themes`);
  const text = escape(
    `${theme.name} by ${theme.author}, an open-source theme for Tern. Try it on in your browser, then copy it.`,
  );
  const mode = theme.modes.dark ? "dark" : "light";
  let html = put(shell, /<title>[^<]*<\/title>/, `<title>${title}</title>`);
  html = put(html, /<meta name="description"[^>]*>/, `<meta name="description" content="${text}" />`);
  html = put(html, /<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${title}" />`);
  html = put(html, /<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${text}" />`);
  return put(
    html,
    /<\/head>/,
    `<meta property="og:image" content="${site}shots/${theme.slug}.${mode}.webp" /><meta name="twitter:card" content="summary_large_image" /></head>`,
  );
}
