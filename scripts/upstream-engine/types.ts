export type Mode = "dark" | "light";
export type Palette = Record<string, string>;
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
export type ThemeFile = {
  version: 1;
  id: string;
  name: string;
  appearance: Mode;
  canvas?: string;
  accent?: string;
  colors: Record<string, string>;
  variants?: Partial<Record<Mode, Record<string, string>>>;
  syntax?: unknown;
  css?: string;
  [extra: string]: unknown;
};
