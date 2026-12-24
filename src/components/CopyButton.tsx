import { useEffect, useState } from "react";
import type { CatalogTheme, Mode } from "../engine/types.ts";
import { toast } from "../lib/store.ts";
import { loadTheme } from "../lib/themes.ts";
import { Icon } from "./Icon.tsx";

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // Older browsers and pages without clipboard permission.
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.append(area);
    area.select();
    const copied = document.execCommand("copy");
    area.remove();
    if (!copied) throw new Error("The browser blocked copying.");
  }
}

/** The CSS file name Tern reads a look from: `dark-<theme>.css` or `light-<theme>.css`. */
export const lookFile = (theme: CatalogTheme, mode: Mode) => `${mode}-${theme.slug}.css`;
/** The CSS Tern loads for a look, with a one-line install hint at the top. */
export async function lookCss(theme: CatalogTheme, mode: Mode): Promise<string> {
  const loaded = await loadTheme(theme.slug);
  const css = loaded.file.css[mode];
  if (!css) throw new Error(`${theme.name} has no ${mode} look.`);
  return `/* ${theme.name} (${mode}) for Tern. Save as ${lookFile(theme, mode)} in your Tern themes folder. */\n${css}`;
}

export function CopyButton({ theme, mode }: { theme: CatalogTheme; mode: Mode }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2200);
    return () => clearTimeout(timer);
  }, [copied]);
  useEffect(() => setCopied(false), [theme, mode]);

  const copy = async () => {
    try {
      await copyText(await lookCss(theme, mode));
      setCopied(true);
      toast("Theme copied", `Save it as ${lookFile(theme, mode)} in your Tern themes folder, then pick ${theme.name} in Settings › Appearance.`);
    } catch (error) {
      toast("Theme not copied", `${(error as Error).message} Try the download instead.`);
    }
  };
  return (
    <button type="button" className="button primary" data-copied={copied || undefined} onClick={copy}>
      <span className="swap">
        <Icon name="copy" />
        <Icon name="check" />
      </span>
      <span className="swap">
        <span>Copy theme</span>
        <span>Copied</span>
      </span>
    </button>
  );
}
