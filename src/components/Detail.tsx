import { useEffect, useMemo, useState } from "react";
import type { CatalogTheme } from "../engine/types.ts";
import { BASE, fileUrl, shotUrl } from "../lib/config.ts";
import { closeTheme, openTheme, setMode, toast, useStore } from "../lib/store.ts";
import { loadTheme, modeFor, paletteOf, similar, strip, type LoadedTheme } from "../lib/themes.ts";
import { copyText, CopyButton, lookFile } from "./CopyButton.tsx";
import { Icon } from "./Icon.tsx";
import { NamePlate } from "./NamePlate.tsx";
import { PreviewWindow } from "./PreviewWindow.tsx";
import { Tile } from "./Tile.tsx";

const SWATCH_KEYS = [
  "tv-bg", "panel", "card", "tv-fg", "t2", "t3", "accent", "accent-fill", "ok", "warn", "bad",
  "ansi1", "ansi2", "ansi3", "ansi4", "ansi5", "ansi6", "ansi7",
];
const readable = (key: string) => key.replace(/-/g, " ");

export function Detail({ theme }: { theme: CatalogTheme }) {
  const mode = useStore((s) => s.mode);
  const shown = modeFor(theme, mode);
  const [full, setFull] = useState<LoadedTheme | null>(null);
  const [key, setKey] = useState<string | null>(null);
  // Two full rows of the grid, whatever its width.
  const near = useMemo(() => similar(theme, mode, Math.max(4, Math.floor(innerWidth / 340) * 2)), [theme, mode]);
  const palette = full?.file.palettes[shown] ?? paletteOf(theme, mode);
  const list = strip(shown);
  const at = list.indexOf(theme);
  const step = (by: number) => openTheme(list[(at + by + list.length) % list.length]!.slug);

  useEffect(() => {
    let current = true;
    setFull(null);
    setKey(null);
    loadTheme(theme.slug).then((loaded) => current && setFull(loaded), () => {});
    // The arrows lead to these two, so have their pictures at hand.
    for (const by of [-1, 1]) {
      const next = list[(at + by + list.length) % list.length]!;
      new Image().src = shotUrl(next.slug, modeFor(next, shown));
    }
    return () => {
      current = false;
    };
  }, [theme]);

  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if ((event.target as HTMLElement).closest("input, textarea, [role=slider]")) return;
      if (event.key === "Escape") closeTheme();
      if (event.key === "ArrowRight") step(1);
      if (event.key === "ArrowLeft") step(-1);
    };
    addEventListener("keydown", keys);
    return () => removeEventListener("keydown", keys);
  });

  return (
    <article className="detail-page">
      <div className="detail-nav">
        <a
          className="button quiet"
          href={BASE}
          onClick={(event) => {
            if (event.metaKey || event.ctrlKey) return;
            event.preventDefault();
            closeTheme({ x: event.clientX, y: event.clientY });
          }}
        >
          <Icon name="arrow-left" />
          All themes
        </a>
        <span className="detail-steps">
          <button type="button" className="button quiet square" aria-label="Previous colour" onClick={() => step(-1)}>
            <Icon name="arrow-left" />
          </button>
          <button type="button" className="button quiet square" aria-label="Next colour" onClick={() => step(1)}>
            <Icon name="arrow-right" />
          </button>
        </span>
      </div>

      <NamePlate name={theme.name} />

      <div className="detail-main">
        <div className="detail-window" data-shot={theme.slug}>
          <PreviewWindow key={theme.slug} theme={theme} mode={mode} poster />
        </div>
        <aside>
          <p className="hero-by">
            by <a href={`https://github.com/${theme.author}`} target="_blank" rel="noreferrer">{theme.author}</a>
          </p>
          {theme.about ? <p className="about">{theme.about}</p> : null}
          <div className="actions">
            <CopyButton theme={theme} mode={shown} />
            <a className="button" href={fileUrl(`${theme.slug}.json`)} download={`${theme.slug}.json`}>
              <Icon name="download" />
              Download
            </a>
          </div>
          <div className="switches">
            <Pair
              label="Appearance"
              value={shown}
              options={[
                { id: "dark", label: "Dark", off: !theme.modes.dark },
                { id: "light", label: "Light", off: !theme.modes.light },
              ]}
              onChange={(next, from) => setMode(next as "dark" | "light", from)}
            />
          </div>
          <dl className="facts">
            <div><dt>Custom CSS</dt><dd>{theme.css === 0 ? "None, colours only" : `${(theme.css / 1000).toFixed(1)} KB`}</dd></div>
            {theme.image ? <div><dt>Wallpaper</dt><dd>{theme.animated ? "Animated GIF" : "Still image"} · {theme.opacity}% opacity</dd></div> : null}
            <div><dt>Licence</dt><dd>{theme.license ?? "See source"}</dd></div>
            <div><dt>Source</dt><dd><a href={theme.url} target="_blank" rel="noreferrer">{theme.repo}</a></dd></div>
          </dl>
        </aside>
      </div>

      <section className="palette" aria-label="Colours">
        <p className="palette-now" aria-live="polite">
          {key && palette ? (
            <><b>{readable(key)}</b> {palette[key]}</>
          ) : (
            "The colours this theme sets. Select one to copy it."
          )}
        </p>
        <div className="palette-band" onPointerLeave={() => setKey(null)}>
          {SWATCH_KEYS.map((name, i) => {
            const value = palette?.[name];
            return (
              <button
                key={name}
                type="button"
                aria-label={`Copy ${readable(name)}${value ? `, ${value}` : ""}`}
                style={{ background: value ?? "var(--raised)", "--i": i } as React.CSSProperties}
                onPointerEnter={() => setKey(name)}
                onFocus={() => setKey(name)}
                onClick={() =>
                  value && copyText(value).then(() => toast("Colour copied", `${readable(name)} is ${value}`), (error: Error) => toast("Colour not copied", error.message))
                }
              />
            );
          })}
        </div>
      </section>

      <section className="install">
        <h2>Add it to Tern</h2>
        <ol>
          <li>Download <a href={fileUrl(`${theme.slug}.json`)} download={`${theme.slug}.json`}>the theme</a> or copy the {shown} CSS above.</li>
          <li>Save it as <code>{lookFile(theme, shown)}</code> in Tern's themes folder: Settings › Advanced › Themes folder (usually <code>~/Library/Application Support/Tern/themes</code>).</li>
          {theme.image ? (
            <li>For the wallpaper, copy its URL from <a href={fileUrl(theme.image)} download={theme.image}>this file</a> into Settings › Appearance › Background, or point the source at any local image, GIF, video or folder.</li>
          ) : null}
          <li>In Tern, open <strong>Change theme…</strong> (⌃⌘T) or Settings › Appearance and choose {full?.file.name ?? theme.name}.</li>
        </ol>
      </section>

      <section className="near">
        <h2>Close in colour</h2>
        <div className="grid">
          {near.map((t) => (
            <div className="cell" key={t.slug}><Tile theme={t} mode={mode} /></div>
          ))}
        </div>
      </section>
    </article>
  );
}

function Pair({ label, value, options, onChange }: {
  label: string;
  value: string;
  options: { id: string; label: string; off?: boolean }[];
  onChange: (id: string, from: { x: number; y: number }) => void;
}) {
  return (
    <div className="pair">
      <span>{label}</span>
      <div className="segments" role="group" aria-label={label} data-at={options.findIndex((o) => o.id === value)}>
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={option.id === value}
            disabled={option.off}
            title={option.off ? `This theme has no ${option.label.toLowerCase()} version` : undefined}
            onClick={(event) => onChange(option.id, { x: event.clientX, y: event.clientY })}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}
