import { icon } from "./icons.ts";
import type { Mode } from "../engine/types.ts";

export const PREVIEW_WIDTH = 1280;
export const PREVIEW_HEIGHT = 800;

const BODY = `<div class="tv-layer">
<div class="wallpaper"></div>
<div class="shell">
  <aside class="side">
    <div class="side-head"><span class="dots"><i></i><i></i><i></i></span>Tern</div>
    <div class="side-search">${icon("search", 13)}<span>Search panes</span></div>
    <div class="side-list">
      <div class="side-label">Sessions</div>
      <div class="row on"><span class="dot"></span><span class="name">tern-themes</span><span class="meta">2 panes</span></div>
      <div class="row"><span class="dot ok"></span><span class="name">api-server</span><span class="meta">running</span></div>
      <div class="row"><span class="dot"></span><span class="name">work</span><span class="meta">3 tabs</span></div>
      <div class="side-label">Panes</div>
      <div class="row"><span class="dot"></span><span class="name">zsh · 2</span></div>
      <div class="row"><span class="dot warn"></span><span class="name">omp · chat</span></div>
      <div class="row"><span class="dot"></span><span class="name">vim · grid.rs</span></div>
      <div class="row"><span class="dot ok"></span><span class="name">cargo test</span></div>
    </div>
    <div class="side-foot"><span>⌘T</span><span>⌘D</span><span>⌘⌥↑</span></div>
  </aside>
  <div class="main">
    <div class="tabs">
      <div class="tab on"><i></i>zsh</div>
      <div class="tab"><i></i>omp</div>
      <div class="tab"><i></i>grid.rs</div>
      <div class="tabs-right"><span class="chip">tern-themes</span><span>main</span></div>
    </div>
    <div class="split">
      <section class="pane">
        <div class="pane-head"><b>zsh</b><span>~/tern-themes</span><span class="badge">done</span></div>
        <div class="term">
          <div class="line"><span class="cyan">~/tern-themes</span> <span class="dim">on</span> <span class="mag">main</span></div>
          <div class="line"><span class="accent">❯</span> git status --short</div>
          <div class="line"><span class="green"> M</span> src/lib/store.ts</div>
          <div class="line"><span class="green">??</span> plugin/themes/aurora-drift/</div>
          <div class="gap"></div>
          <div class="line"><span class="accent">❯</span> cargo test --quiet</div>
          <div class="line"><span class="dim">running 42 tests</span></div>
          <div class="line">test <span class="blue">grid::resize</span> ... <span class="green">ok</span></div>
          <div class="line">test <span class="blue">grid::scroll</span> ... <span class="green">ok</span></div>
          <div class="line">test <span class="blue">grid::cursor</span> ... <span class="yellow">ignored</span></div>
          <div class="gap"></div>
          <div class="line"><span class="green">test result:</span> <span class="bold">ok.</span> 41 passed; 0 failed; 1 ignored</div>
          <div class="line"><span class="accent">❯</span> <span class="cur"></span></div>
          <div class="gap"></div>
          <div class="line"><span class="dim">─ status ──────────────────────────────</span></div>
          <div class="line"><span class="yellow">main</span>  <span class="cyan">2 staged</span>  <span class="red">1 error</span>  <span class="dim">utf-8 · rust</span></div>
        </div>
      </section>
      <section class="pane">
        <div class="pane-head"><b>omp</b><span>chat</span><span class="badge">working</span></div>
        <div class="chat">
          <div class="msg user">Ship the theme catalog with live previews and wallpapers.</div>
          <div class="work"><i></i>Reading 4 files, editing 2</div>
          <div class="msg assistant">
            <p>Built the <strong>Tern</strong> preview window and wired the theme strip. Each theme ships dark and light looks plus a native background.</p>
            <div class="code"><span class="k">export function</span> <span class="f">wear</span>(theme: Theme) {
  <span class="k">return</span> theme.modes[<span class="s">"dark"</span>] ?? theme.modes[<span class="s">"light"</span>];
}
<span class="c">// preview updates as you drag</span></div>
          </div>
          <div class="composer">
            <span>Ask anything. @ files, $ skills, / commands</span>
            <div class="bar"><span>tern-themes</span><span>·</span><span>main</span><span class="send">${icon("arrow-up", 12)}</span></div>
          </div>
        </div>
      </section>
    </div>
    <div class="status"><span class="ok">● zsh</span><span>omp</span><span>vim grid.rs</span><span class="right">${icon("git-branch", 11)} main · UTF-8 · 12:00</span></div>
  </div>
</div>
</div>`;

/** Scripts never run in here and nothing loads from other hosts, whatever the theme's CSS says. */
export function previewDocument(appCss: string, options: { origin?: string } = {}): string {
  const self = options.origin ?? "";
  const policy = `default-src 'none'; style-src 'unsafe-inline'; img-src data: blob: ${self}; font-src data: ${self}`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}"><title>Tern preview</title><style>${appCss}</style><style id="theme"></style></head><body>${BODY}</body></html>`;
}

export type PreviewState = {
  slug: string;
  mode: Mode;
  palette: Record<string, string>;
  css: string;
  image?: string | undefined;
  opacity?: number;
};

/** Puts a theme on a preview document, the way Tern puts it on the app: its CSS, then the background. */
export function applyPreview(doc: Document, state: PreviewState) {
  const html = doc.documentElement;
  html.style.colorScheme = state.mode;
  html.dataset.mode = state.mode;
  html.dataset.themeId = state.slug;
  const themeStyle = doc.getElementById("theme")!;
  if (themeStyle.textContent !== state.css) themeStyle.textContent = state.css;
  for (const [key, value] of Object.entries(state.palette)) html.style.setProperty(`--${key}`, value);
  const wallpaper = doc.querySelector<HTMLElement>(".wallpaper");
  if (wallpaper) {
    if (state.image) {
      wallpaper.style.backgroundImage = `url("${state.image}")`;
      wallpaper.style.setProperty("--bg-opacity", String((state.opacity ?? 40) / 100));
    } else {
      wallpaper.style.backgroundImage = "";
      wallpaper.style.setProperty("--bg-opacity", "0");
    }
  }
}
