import { useSyncExternalStore } from "react";
import type { CatalogTheme, Mode, Wear } from "../engine/types.ts";
import { BASE, SITE_NAME, themePath } from "./config.ts";
import { findTheme, modeFor, strip, wearOf } from "./themes.ts";
import { reveal } from "./transition.ts";

type State = {
  mode: Mode;
  /** The theme the site is wearing. */
  worn: string;
  /** The theme whose page is open. */
  open: string | null;
  /** True while colours change continuously, such as during a drag. */
  gliding: boolean;
  toast: { id: number; title: string; text: string } | null;
};

let state: State = { mode: "dark", worn: "", open: null, gliding: false, toast: null };
const listeners = new Set<() => void>();
export const getState = () => state;
export function setState(patch: Partial<State>) {
  state = { ...state, ...patch };
  if ("mode" in patch || "worn" in patch || "open" in patch) paint();
  for (const listener of listeners) listener();
}
export function useStore<T>(select: (state: State) => T): T {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => select(state),
  );
}

export const wearVariables = (wear: Wear) => ({
  "--canvas": wear.canvas,
  "--surface": wear.surface,
  "--raised": wear.raised,
  "--line": wear.line,
  "--text": wear.text,
  "--muted": wear.muted,
  "--accent": wear.accent,
  "--action": wear.action,
  "--action-text": wear.actionText,
});

let save: ReturnType<typeof setTimeout> | undefined;
function paint() {
  const theme = findTheme(state.open) ?? findTheme(state.worn);
  if (!theme) return;
  const mode = modeFor(theme, state.mode);
  const colors = wearVariables(wearOf(theme, state.mode));
  const root = document.documentElement;
  for (const [name, value] of Object.entries(colors)) root.style.setProperty(name, value);
  root.style.colorScheme = mode;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", colors["--canvas"]);
  document.title = state.open ? `${theme.name} for Tern | ${SITE_NAME}` : SITE_NAME;
  clearTimeout(save);
  save = setTimeout(() => {
    localStorage.setItem("wear", JSON.stringify({ slug: state.worn, mode, colors }));
    localStorage.setItem("mode", state.mode);
  }, 400);
}

const FIRST_LOOKS = ["aurora-drift", "koi-pond", "sakura-night", "neon-alley", "golden-hour", "nordic-fjord", "ember-dusk", "mono-ink", "t3-clawd", "aurora-blue", "catppuccin-space-night", "nord"];

function readPath(): string | null {
  const rest = location.pathname.slice(BASE.length);
  const slug = /^t\/([a-z0-9-]+)\/?$/.exec(rest)?.[1];
  return findTheme(slug)?.hosted ? slug! : null;
}

/** Returns true when this is a first look, so the strip should play its opening sweep. */
export function start(): boolean {
  const savedMode = localStorage.getItem("mode");
  const mode: Mode =
    savedMode === "dark" || savedMode === "light"
      ? savedMode
      : matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  let saved: string | undefined;
  try {
    saved = JSON.parse(localStorage.getItem("wear") ?? "null")?.slug;
  } catch {
    // An unreadable value counts as no saved theme.
  }
  const known = findTheme(saved);
  const options = FIRST_LOOKS.map(findTheme).filter((t) => t?.modes[mode]) as CatalogTheme[];
  const today = options[Math.floor(Date.now() / 86_400_000) % Math.max(1, options.length)] ?? strip(mode)[0]!;
  const open = readPath();
  setState({ mode, worn: known?.modes[mode] ? known.slug : today.slug, open });
  history.scrollRestoration = "manual";
  addEventListener("popstate", () => {
    const next = readPath();
    if (next === state.open) return;
    void reveal(() => showPage(next), { shared: next ?? state.open });
  });
  return !open;
}

let homeScroll = 0;
function showPage(slug: string | null) {
  if (state.open === null) homeScroll = scrollY;
  const theme = findTheme(slug);
  setState(theme?.modes[state.mode] ? { open: slug, worn: theme.slug } : { open: slug });
  return () => scrollTo({ top: slug === null ? homeScroll : 0, behavior: "instant" });
}

export function openTheme(slug: string, from?: { x: number; y: number }) {
  if (state.open === slug) return;
  void reveal(
    () => {
      history.pushState(null, "", themePath(slug));
      return showPage(slug);
    },
    { shared: slug, from },
  );
}

/** `after` runs once the catalog is back on the page. */
export function closeTheme(from?: { x: number; y: number }, after?: () => void) {
  const slug = state.open;
  void reveal(
    () => {
      history.pushState(null, "", BASE);
      const restore = showPage(null);
      return () => {
        restore();
        after?.();
      };
    },
    { shared: slug, from },
  );
}

export function setMode(mode: Mode, from?: { x: number; y: number }) {
  if (mode === state.mode) return;
  void reveal(
    () => {
      const worn = findTheme(state.worn);
      const list = strip(mode);
      // A theme without the other mode hands over to its nearest neighbour in colour.
      const next = worn?.modes[mode]
        ? worn
        : list.reduce((a, b) => (Math.abs(b.hue - (worn?.hue ?? 0)) < Math.abs(a.hue - (worn?.hue ?? 0)) ? b : a), list[0]!);
      setState({ mode, worn: next.slug });
    },
    { from },
  );
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;
export function toast(title: string, text: string) {
  clearTimeout(toastTimer);
  setState({ toast: { id: Date.now(), title, text } });
  toastTimer = setTimeout(() => setState({ toast: null }), 6000);
}
