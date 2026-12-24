# Tern Themes

An unofficial catalog of open-source themes for [Tern](https://docs.stencil.so/tern), forked
from [T3Code Themes](https://github.com/fursonek/t3code-themes) and importing its whole catalog
(1,426 themes). Try a theme on in a copy of the Tern window, drag along the colour strip, then
copy its CSS or download it. Each theme folder ships a dark and/or light CSS look and a
`theme.json` manifest; no background images.

Not affiliated with, endorsed by, or maintained by Stencil.

## Layout

| Path | Holds |
| --- | --- |
| `plugin/` | A Tern plugin: `Switch theme…` picker that installs a theme's CSS into Tern's themes folder and sets the theme |
| `plugin/themes/<id>/` | One bundled theme: `theme.json`, `dark-<id>.css` and/or `light-<id>.css` |
| `scripts/build-catalog.ts` | Reads `plugin/themes`, writes `src/data/catalog.json` and `public/themes/` |
| `scripts/shots.ts` | Photographs every theme in the browser preview into `public/shots/` |
| `src/engine` | Reads Tern CSS themes, resolves `var()`/`light-dark()`, classifies animated/plain |
| `src/preview` | The Tern window copy used for live previews and screenshots |
| `src/components`, `src/lib` | Site UI, theme strip, wall, detail page, maker |

## Run it

```sh
npm install
npm run dev        # http://localhost:5173
npm run catalog    # rebuild catalog from plugin/themes
npm run shots      # re-shoot previews (needs Chrome or Playwright's Chromium)
npm run build      # writes dist/
npm run typecheck
```

Publish with GitHub Pages (`.github/workflows/site.yml`). `BASE_PATH` defaults to `/tern-themes/`.

## Use the plugin in Tern

```sh
tern plugin link ~/Desktop/personal/tern-themes/plugin    # or: tern plugin install github.com/itisbryan/tern-themes/plugin
```

Then run **Switch theme…** from the command palette (or bind `plugin.tern-themes.next` to a
key for quick cycling). Picking a theme:

1. copies its CSS looks to `<config>/themes/` as `dark-<id>.css` / `light-<id>.css`
2. sets `theme_dark` and `theme_light`

Tern's theme watcher needs about a second to notice new CSS files; the plugin retries the theme
choice until the picker accepts it.

## Add a theme

Create `plugin/themes/<slug>/`:

```text
theme.json
dark-<slug>.css       # optional; :root { color-scheme: dark; --tv-bg: …; --accent: … }
light-<slug>.css      # optional
```

`theme.json`:

```json
{
  "id": "my-theme",
  "name": "My Theme",
  "author": "you",
  "about": "One line about it.",
  "license": "MIT",
  "added": "2026-12-24",
  "css": { "dark": "dark-my-theme.css", "light": "light-my-theme.css" }
}
```

Then run `npm run catalog && npm run shots`. A theme's CSS is ordinary Tern theme CSS — any
`:root` token or selector rule works.

## Importing T3 Code themes

`plugin/themes/` was generated from fursonek/t3code-themes by `scripts/import-upstream.ts`
using `scripts/convert.ts`, which maps T3's colour roles onto Tern's CSS variables. T3's
app-specific CSS rules and background artwork are dropped. Five sources that could not be
fetched stay as links in `src/data/linked.json`. To refresh:

```sh
node scripts/import-upstream.ts   # convert upstream catalog from a checkout in /tmp/up
npm run catalog && npm run shots
```

## Licence

The site's code is MIT (see `LICENSE`). Bundled themes are MIT; themes contributed from
other repositories keep their own licences.
