import { useCallback, useEffect, useRef, useState } from "react";
import { getState, openTheme, setState, useStore } from "../lib/store.ts";
import { findTheme, loadTheme, modeFor, strip } from "../lib/themes.ts";
import { stillness } from "../lib/transition.ts";
import { CopyButton } from "./CopyButton.tsx";
import { Icon } from "./Icon.tsx";
import { NamePlate } from "./NamePlate.tsx";
import { PreviewWindow } from "./PreviewWindow.tsx";
import { Strip } from "./Strip.tsx";

export function Hero({ sweep }: { sweep: boolean }) {
  const mode = useStore((s) => s.mode);
  const worn = useStore((s) => s.worn);
  const gliding = useStore((s) => s.gliding);
  const themes = strip(mode);
  const theme = findTheme(worn)!;
  const index = Math.max(0, themes.indexOf(theme));
  const [risen, setRisen] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const travel = useRef(0);
  const lean = useRef({ at: index, tilt: 0, frame: 0 });

  /** Leans the window into the direction the strip is moving, then lets it settle. */
  const push = useCallback((next: number) => {
    const state = lean.current;
    state.tilt = Math.max(-9, Math.min(9, state.tilt + (next - state.at) * 0.09));
    state.at = next;
    if (state.frame || stillness.matches) return;
    const relax = () => {
      state.tilt *= 0.9;
      stage.current?.style.setProperty("--tilt", `${state.tilt.toFixed(2)}deg`);
      state.frame = Math.abs(state.tilt) > 0.03 ? requestAnimationFrame(relax) : 0;
    };
    state.frame = requestAnimationFrame(relax);
  }, []);

  const pick = useCallback(
    (next: number, isGliding: boolean) => {
      const target = strip(getState().mode)[next];
      if (!target) return;
      cancelAnimationFrame(travel.current);
      push(next);
      setState({ worn: target.slug, gliding: isGliding });
    },
    [push],
  );

  /** Runs the marker along the strip and stops on `to`. */
  const ride = useCallback(
    (from: number, to: number, time: number) => {
      cancelAnimationFrame(travel.current);
      if (stillness.matches) return pick(to, false);
      const { mode: startMode } = getState();
      const list = strip(startMode);
      const began = performance.now();
      const tick = (now: number) => {
        // Someone switched the mode or opened a theme meanwhile. Their choice stands.
        const current = getState();
        if (current.mode !== startMode || current.open) return setState({ gliding: false });
        // A frame can carry a time from just before `began`.
        const t = Math.min(1, Math.max(0, now - began) / time);
        const at = Math.round(from + (to - from) * (1 - (1 - t) ** 4));
        push(at);
        setState({ worn: list[at]!.slug, gliding: t < 1 });
        if (t < 1) travel.current = requestAnimationFrame(tick);
      };
      travel.current = requestAnimationFrame(tick);
    },
    [pick, push],
  );

  useEffect(() => {
    setRisen(true);
    // Warm up the target, so its artwork is ready when the opening sweep stops on it.
    void loadTheme(getState().worn).catch(() => {});
    if (sweep && !stillness.matches) ride(0, index, 1900);
    return () => cancelAnimationFrame(travel.current);
    // The sweep plays once, for the theme the page opened with.
  }, []);

  const shuffle = () => {
    let to = index;
    while (Math.abs(to - index) < themes.length / 8) to = Math.floor(Math.random() * themes.length);
    void loadTheme(themes[to]!.slug).catch(() => {});
    ride(index, to, 1500);
  };

  return (
    <section className="hero" aria-label="Try on a theme">
      <NamePlate name={theme.name} />
      <div className="hero-side">
        <p className="hero-by">
          by <a href={`https://github.com/${theme.author}`} target="_blank" rel="noreferrer">{theme.author}</a>
        </p>
        <p className="hero-lead">
          Drag along the strip to try on {themes.length.toLocaleString("en")} {mode} themes for Tern.
          When one feels right, copy it. Press <kbd>T</kbd> to flip through them.
        </p>
        <div className="actions">
          <CopyButton theme={theme} mode={modeFor(theme, mode)} />
          <button
            type="button"
            className="button"
            onClick={(event) => openTheme(theme.slug, { x: event.clientX, y: event.clientY })}
          >
            See details
          </button>
          <button type="button" className="button square" aria-label="Pick a random theme" onClick={shuffle}>
            <Icon name="shuffle" />
          </button>
        </div>
      </div>
      <div className="hero-stage" ref={stage}>
        <div className="hero-window" data-shot={gliding ? undefined : theme.slug}>
          <PreviewWindow theme={theme} mode={mode} gliding={gliding} />
        </div>
      </div>
      <Strip themes={themes} mode={mode} index={index} onPick={pick} risen={risen} />
    </section>
  );
}
