import { useMemo, useState } from "react";
import type { Mode } from "../engine/types.ts";
import { composeTheme } from "../engine/tern.ts";
import { REPO_URL } from "../lib/config.ts";
import { copyText } from "./CopyButton.tsx";
import { Icon } from "./Icon.tsx";
import { PreviewWindow } from "./PreviewWindow.tsx";

const PAIRS: [string, string][] = [
  ["#0b1420", "#7dd3fc"],
  ["#15101b", "#ff8fb8"],
  ["#f7f4ec", "#b3261e"],
  ["#071716", "#ff7a59"],
  ["#f3f8fb", "#0d9488"],
  ["#1b1210", "#f59e0b"],
];

const lightness = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)) as [number, number, number];
  return (r * 0.299 + g * 0.587 + b * 0.114) / 255;
};

export function Maker() {
  const [name, setName] = useState("My theme");
  const [pair, setPair] = useState(PAIRS[0]!);
  const [copied, setCopied] = useState(false);
  const [canvas, accent] = pair;
  const mode: Mode = lightness(canvas) < 0.5 ? "dark" : "light";
  const made = useMemo(() => composeTheme(name.trim() || "My theme", canvas, accent, mode), [name, canvas, accent, mode]);

  const copy = async () => {
    try {
      await copyText(made.css);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch (error) {
      alert((error as Error).message);
    }
  };

  return (
    <section className="make" id="make" aria-labelledby="make-title">
      <div className="make-text">
        <h2 id="make-title">Two colours make a theme</h2>
        <p>
          Tern themes are CSS. Pick a background and an accent, watch the Tern window, and copy the
          result as a ready-to-drop theme file.
        </p>
        <div className="make-fields">
          <label className="field">
            <span>Name</span>
            <input value={name} maxLength={48} onChange={(event) => setName(event.target.value)} />
          </label>
          <label className="well" style={{ background: canvas }}>
            <span>Background</span>
            <input type="color" value={canvas} onChange={(event) => setPair([event.target.value, accent])} />
          </label>
          <label className="well" style={{ background: accent }}>
            <span>Accent</span>
            <input type="color" value={accent} onChange={(event) => setPair([canvas, event.target.value])} />
          </label>
        </div>
        <div className="pairs" role="group" aria-label="Starting points">
          {PAIRS.map((option) => (
            <button
              key={option[0]}
              type="button"
              aria-label={`Start from ${option[0]} and ${option[1]}`}
              aria-pressed={option[0] === canvas && option[1] === accent}
              style={{ background: `linear-gradient(135deg, ${option[0]} 50%, ${option[1]} 50%)` }}
              onClick={() => setPair(option)}
            />
          ))}
        </div>
        <div className="actions">
          <button type="button" className="button primary" data-copied={copied || undefined} onClick={copy}>
            <span className="swap">
              <Icon name="copy" />
              <Icon name="check" />
            </span>
            <span className="swap">
              <span>Copy {made.file}</span>
              <span>Copied</span>
            </span>
          </button>
          <a className="button" href={REPO_URL} target="_blank" rel="noreferrer">
            <Icon name="external-link" />
            Share it
          </a>
        </div>
        <div className="share">
          <h3>Share it here</h3>
          <p>
            Add a folder under <code>plugin/themes/</code> with <code>theme.json</code>, a dark and
            a light CSS file, and a background image, then open a pull request. The catalog picks
            new themes up on the next build.
          </p>
          <p>
            Own a theme here and want it changed or gone?{" "}
            <a href={`${REPO_URL}/issues`} target="_blank" rel="noreferrer">Open an issue <Icon name="external-link" size={14} /></a>
          </p>
        </div>
      </div>
      <div className="make-window">
        <PreviewWindow palette={made.palette} mode={mode} />
      </div>
    </section>
  );
}
