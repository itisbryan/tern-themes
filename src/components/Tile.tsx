import { memo, useRef, useState } from "react";
import type { CatalogTheme, Mode } from "../engine/types.ts";
import { shotUrl, themePath } from "../lib/config.ts";
import { openTheme, wearVariables } from "../lib/store.ts";
import { inkOn } from "../engine/tern.ts";
import { modeFor, wearOf } from "../lib/themes.ts";
import { stillness } from "../lib/transition.ts";
import { PreviewWindow } from "./PreviewWindow.tsx";

const canHover = matchMedia("(hover: hover)");

export const Tile = memo(function Tile({ theme, mode }: { theme: CatalogTheme; mode: Mode }) {
  const shown = modeFor(theme, mode);
  const wear = wearOf(theme, mode);
  const [live, setLive] = useState<"off" | "on" | "leaving">("off");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const style = { ...wearVariables(wear), "--paint": wear.canvas, "--ink": inkOn(wear.canvas, wear.text) } as React.CSSProperties;

  const enter = () => {
    if (!canHover.matches || stillness.matches) return;
    clearTimeout(timer.current);
    if (live === "leaving") setLive("on");
    else timer.current = setTimeout(() => setLive("on"), 260);
  };
  const leave = () => {
    clearTimeout(timer.current);
    if (live === "off") return;
    setLive("leaving");
    timer.current = setTimeout(() => setLive("off"), 250);
  };
  return (
    <a
      className="tile"
      style={style}
      href={themePath(theme.slug)}
      onPointerEnter={enter}
      onPointerLeave={leave}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
        event.preventDefault();
        leave();
        const box = event.currentTarget.getBoundingClientRect();
        const typed = event.detail === 0;
        openTheme(theme.slug, {
          x: typed ? box.left + box.width / 2 : event.clientX,
          y: typed ? box.top + box.height / 2 : event.clientY,
        });
      }}
    >
      <span className="tile-name">{theme.name}</span>
      <span className="tile-by">by {theme.author}</span>
      <span className="tile-shot" data-shot={theme.slug}>
        <img src={shotUrl(theme.slug, shown)} alt="" loading="lazy" decoding="async" width={880} height={550} />
        {live === "off" ? null : <PreviewWindow theme={theme} mode={mode} poster className={live} />}
      </span>
    </a>
  );
});
