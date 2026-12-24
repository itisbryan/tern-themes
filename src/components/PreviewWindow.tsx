import interUrl from "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url";
import { useEffect, useRef, useState } from "react";
import type { CatalogTheme, Mode, Palette } from "../engine/types.ts";
import { fileUrl, shotUrl } from "../lib/config.ts";
import { loadedNow, loadTheme, modeFor, paletteOf } from "../lib/themes.ts";
import appCss from "../preview/app.css?raw";
import { applyPreview, PREVIEW_HEIGHT, PREVIEW_WIDTH, previewDocument } from "../preview/document.ts";

const absolute = (url: string) => new URL(url, location.href).href;
const source = previewDocument(
  `@font-face{font-family:"Inter Variable";font-weight:100 900;src:url("${absolute(interUrl)}") format("woff2")}${appCss}`,
  { origin: location.origin },
);

/** Resolves when the theme can be drawn complete: a window that fills in piece by piece flickers. */
const drawable = (doc: Document, image: string | undefined) => {
  const picture = new Image();
  if (image) picture.src = image;
  return Promise.allSettled([doc.fonts.load('400 14px "Inter Variable"'), image && picture.decode()]);
};

type Props = {
  mode: Mode;
  gliding?: boolean;
  /** Show the still picture until the live window has the theme on. */
  poster?: boolean;
  className?: string;
} & (
  | { theme: CatalogTheme; palette?: undefined }
  /** A palette with no file behind it, for the theme maker. */
  | { theme?: undefined; palette: Palette }
);

export function PreviewWindow({ theme, palette, mode, gliding = false, poster = false, className = "" }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const [dressed, setDressed] = useState<string | null>(null);
  const shown = theme ? modeFor(theme, mode) : mode;
  const slug = theme?.slug ?? "custom";

  useEffect(() => {
    const element = box.current!;
    const size = new ResizeObserver(([entry]) => {
      element.style.setProperty("--fit", String(entry!.contentRect.width / PREVIEW_WIDTH));
    });
    size.observe(element);
    // Nobody sees a window that is scrolled away, so stop its animations.
    const sight = new IntersectionObserver(([entry]) => {
      if (frame.current) frame.current.style.display = entry!.isIntersecting ? "" : "none";
    }, { rootMargin: "120px" });
    sight.observe(element);
    return () => {
      size.disconnect();
      sight.disconnect();
    };
  }, []);

  useEffect(() => {
    const doc = frame.current?.contentDocument;
    if (!ready || !doc) return;
    doc.documentElement.toggleAttribute("data-gliding", gliding);
    let current = true;
    const image = theme?.image ? absolute(fileUrl(theme.image)) : undefined;
    const put = (colors: Palette, css: string) =>
      applyPreview(doc, {
        slug,
        mode: shown,
        palette: colors,
        css,
        image,
        opacity: theme?.opacity,
      });
    if (!theme) {
      put(palette, "");
      return;
    }
    const show = () => drawable(doc, image).then(() => current && setDressed(slug));
    const now = loadedNow(slug);
    if (now && !gliding) {
      put(now.file.palettes[shown] ?? paletteOf(theme, mode), now.file.css[shown] ?? "");
      void show();
      return () => {
        current = false;
      };
    }
    // While dragging, the catalog's own palette paints at once; the CSS render comes after a beat.
    put(paletteOf(theme, mode), now?.file.css[shown] ?? "");
    if (gliding) return;
    const timer = setTimeout(() => {
      loadTheme(slug).then(
        (full) => {
          if (!current) return;
          put(full.file.palettes[shown] ?? paletteOf(theme, mode), full.file.css[shown] ?? "");
          void show();
        },
        () => {
          // The rough colours stay up. Copying shows the error with a way forward.
        },
      );
    }, 90);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [ready, theme, slug, palette, mode, shown, gliding]);

  return (
    <div
      ref={box}
      className={`window ${className}`}
      data-dressed={!poster || dressed === slug || undefined}
      style={{ aspectRatio: `${PREVIEW_WIDTH} / ${PREVIEW_HEIGHT}` }}
    >
      {poster && theme ? <img className="window-poster" src={shotUrl(slug, shown)} alt="" /> : null}
      <iframe
        ref={frame}
        className="window-frame"
        title={theme ? `Preview of ${theme.name}` : "Preview of your theme"}
        srcDoc={source}
        sandbox="allow-same-origin"
        tabIndex={-1}
        width={PREVIEW_WIDTH}
        height={PREVIEW_HEIGHT}
        onLoad={() => setReady(true)}
      />
    </div>
  );
}
