export type Mode = "dark" | "light";

/** Opaque, contrast-checked colours the site itself uses while it wears a theme. */
export type Wear = {
  canvas: string;
  surface: string;
  raised: string;
  line: string;
  text: string;
  muted: string;
  accent: string;
  action: string;
  actionText: string;
};

/** The colours a Tern CSS theme sets, keyed by CSS custom property name without the leading `--`. */
export type Palette = Record<string, string>;

export type CatalogTheme = {
  slug: string;
  name: string;
  /** GitHub login of the author. */
  author: string;
  /** owner/name, or "" for themes that only live here. */
  repo: string;
  url: string;
  about: string;
  stars: number;
  added: string;
  /** SPDX id, or null when the theme is only linked. */
  license: string | null;
  /** True when the CSS is stored here and can be copied. */
  hosted: boolean;
  /** Characters of CSS across both looks. */
  css: number;
  animated: boolean;
  calm: boolean;
  art: boolean;
  /** File name of the background image, when the theme ships one. */
  image?: string;
  /** Background opacity, percentage 0–100. */
  opacity: number;
  modes: Partial<Record<Mode, Wear>>;
  /** CSS variables of each look, for the palette band. */
  palettes: Partial<Record<Mode, Palette>>;
  /** Position on the colour strip: hue in degrees, or 360+ for greys. */
  hue: number;
};

export type Catalog = {
  updated: string;
  repos: number;
  themes: CatalogTheme[];
};

/** What public/themes/<slug>.json holds: one theme's CSS looks and background. */
export type ThemeFile = {
  version: 1;
  id: string;
  name: string;
  author: string;
  about: string;
  license: string;
  appearance: Mode | "both";
  background?: string;
  opacity?: number;
  css: Partial<Record<Mode, string>>;
  palettes: Partial<Record<Mode, Palette>>;
};
