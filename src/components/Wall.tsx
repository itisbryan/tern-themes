import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useStore } from "../lib/store.ts";
import { hexIn, search, type Query, type Sort, type Style } from "../lib/themes.ts";
import { stillness } from "../lib/transition.ts";
import { Icon } from "./Icon.tsx";
import { Tile } from "./Tile.tsx";

const STEP = 36;
/** Tiles load by themselves up to here, so the page below them stays within reach. */
const STRETCH = STEP * 4;
const STYLES: { id: Style; label: string }[] = [
  { id: "animated", label: "Animated" },
  { id: "art", label: "With wallpaper" },
  { id: "plain", label: "Colours only" },
  { id: "both", label: "Dark and light" },
];
const SORTS: { id: Sort; label: string }[] = [
  { id: "popular", label: "Featured" },
  { id: "new", label: "New" },
  { id: "color", label: "By colour" },
  { id: "name", label: "A to Z" },
];

export function Wall() {
  const mode = useStore((s) => s.mode);
  const [query, setQuery] = useState<Query>({ text: "", styles: [], sort: "popular", links: true });
  const [count, setCount] = useState(STEP);
  const [limit, setLimit] = useState(STRETCH);
  const settled = useDeferredValue(query);
  const results = useMemo(() => search(settled, mode), [settled, mode]);
  const grid = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const color = hexIn(query.text);

  useEffect(() => {
    setCount(STEP);
    setLimit(STRETCH);
  }, [settled, mode]);
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => entry!.isIntersecting && setCount((n) => Math.min(n + STEP, limit)),
      { rootMargin: "900px" },
    );
    observer.observe(end.current!);
    return () => observer.disconnect();
  }, [results, count, limit]);

  /** Tiles that stay on the page move to their new spot. The rest fade. */
  const change = (patch: Partial<Query>) => {
    const next = { ...query, ...patch };
    if (!document.startViewTransition || stillness.matches) return setQuery(next);
    const label = () => {
      for (const el of grid.current!.children) {
        const box = el.getBoundingClientRect();
        if (box.bottom > 0 && box.top < innerHeight) {
          (el as HTMLElement).style.viewTransitionName = `tile-${(el as HTMLElement).dataset.slug}`;
        }
      }
    };
    const unlabel = () => {
      for (const el of grid.current?.children ?? []) (el as HTMLElement).style.viewTransitionName = "";
    };
    label();
    document.documentElement.dataset.sorting = "";
    const transition = document.startViewTransition(() => {
      unlabel();
      flushSync(() => {
        setQuery(next);
        setCount(STEP);
      });
      label();
    });
    transition.finished.finally(() => {
      unlabel();
      delete document.documentElement.dataset.sorting;
    });
  };
  const toggle = (style: Style) => {
    const on = query.styles.includes(style);
    let styles = on ? query.styles.filter((s) => s !== style) : [...query.styles, style];
    // A theme cannot be colours only and carry artwork or motion.
    if (!on && style === "plain") styles = styles.filter((s) => s !== "animated" && s !== "art");
    if (!on && (style === "animated" || style === "art")) styles = styles.filter((s) => s !== "plain");
    change({ styles });
  };

  return (
    <section className="wall" id="themes" aria-label="All themes">
      <div className="bar">
        <label className="search">
          {color ? <i className="search-color" style={{ background: color }} /> : <Icon name="search" />}
          <input
            id="search"
            type="search"
            placeholder="Name, author or #colour"
            aria-label="Search themes by name, author or hex colour"
            autoComplete="off"
            spellCheck={false}
            value={query.text}
            onChange={(event) => setQuery({ ...query, text: event.target.value })}
            onKeyDown={(event) => event.key === "Escape" && event.currentTarget.blur()}
          />
        </label>
        <div className="chips" role="group" aria-label="Kind of theme">
          {STYLES.map(({ id, label }) => (
            <button key={id} type="button" className="chip" aria-pressed={query.styles.includes(id)} onClick={() => toggle(id)}>
              {label}
            </button>
          ))}
          <button type="button" className="chip" aria-pressed={!query.links} onClick={() => change({ links: !query.links })}>
            Ready to copy
          </button>
        </div>
        <div className="sort" role="group" aria-label="Order">
          {SORTS.map(({ id, label }) => (
            <button key={id} type="button" aria-pressed={query.sort === id} disabled={Boolean(color)} onClick={() => query.sort !== id && change({ sort: id })}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <p className="count" aria-live="polite">
        {results.length === 0
          ? null
          : color
            ? `${mode === "dark" ? "Dark" : "Light"} themes, closest to ${color} first`
            : `${results.length.toLocaleString("en")} ${mode} ${results.length === 1 ? "theme" : "themes"}`}
      </p>
      {results.length === 0 ? (
        <div className="empty">
          <p>No {mode} theme matches that.</p>
          <button type="button" className="button" onClick={() => setQuery({ text: "", styles: [], sort: "popular", links: true })}>
            Clear search and filters
          </button>
        </div>
      ) : null}
      <div className="grid" ref={grid}>
        {results.slice(0, count).map((theme) => (
          <div className="cell" key={theme.slug} data-slug={theme.slug}>
            <Tile theme={theme} mode={mode} />
          </div>
        ))}
      </div>
      <div className="more" ref={end}>
        {count >= limit && limit < results.length ? (
          <button type="button" className="button" onClick={() => setLimit(limit + STRETCH)}>
            Show more themes
          </button>
        ) : null}
      </div>
    </section>
  );
}
