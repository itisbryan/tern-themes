import { useEffect } from "react";
import { Detail } from "./components/Detail.tsx";
import { focusSearch, Header } from "./components/Header.tsx";
import { Hero } from "./components/Hero.tsx";
import { Icon } from "./components/Icon.tsx";
import { Maker } from "./components/Maker.tsx";
import { Wall } from "./components/Wall.tsx";
import { REPO_URL } from "./lib/config.ts";
import { getState, setState, useStore } from "./lib/store.ts";
import { catalog, findTheme, strip } from "./lib/themes.ts";

export function App({ sweep }: { sweep: boolean }) {
  const open = useStore((s) => s.open);
  const theme = findTheme(open);

  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      const typing = (event.target as HTMLElement).closest("input, textarea");
      if ((event.key === "/" && !typing) || (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey))) {
        event.preventDefault();
        focusSearch();
        return;
      }
      // Omarchy-style: T flips to the next theme, and the whole page wears it.
      if (event.key.toLowerCase() === "t" && !typing && !event.metaKey && !event.ctrlKey && !event.altKey) {
        if ((event.target as HTMLElement).closest("[role=slider]")) return;
        event.preventDefault();
        const { mode, worn } = getState();
        const list = strip(mode);
        if (list.length === 0) return;
        const at = Math.max(0, list.findIndex((t) => t.slug === worn));
        setState({ worn: list[(at + 1) % list.length]!.slug });
      }
    };
    addEventListener("keydown", keys);
    return () => removeEventListener("keydown", keys);
  }, []);

  return (
    <>
      <a className="skip" href="#themes">Skip to all themes</a>
      <Header />
      <main>
        {theme ? <Detail theme={theme} /> : null}
        <div hidden={Boolean(theme)}>
          <Hero sweep={sweep} />
          <Wall />
          <Maker />
        </div>
      </main>
      <Footer />
      <Toast />
    </>
  );
}

function Footer() {
  return (
    <footer className="footer">
      <p>
        This is an unofficial community project for Tern. It is not affiliated with, endorsed by, or
        maintained by Stencil.
      </p>
      <p>
        {catalog.themes.length.toLocaleString("en")} themes from {catalog.repos} sources, last
        checked {catalog.updated}. Themes belong to their authors and keep their own licences.
        Previews run in a copy of the Tern window, so small details can differ from the app.
      </p>
      <p className="footer-links">
        <a href={REPO_URL} target="_blank" rel="noreferrer">Source code</a>
        <a href="https://docs.stencil.so/tern" target="_blank" rel="noreferrer">Tern docs</a>
        <a href="https://docs.stencil.so/tern/guides/themes" target="_blank" rel="noreferrer">Theme docs</a>
        <a href="https://github.com/fursonek/t3code-themes" target="_blank" rel="noreferrer">Inspired by T3Code Themes</a>
      </p>
    </footer>
  );
}

function Toast() {
  const toast = useStore((s) => s.toast);
  return (
    <div className="toasts" role="status">
      {toast ? (
        <div className="toast" key={toast.id}>
          <Icon name={/not/.test(toast.title) ? "x" : "check"} />
          <div>
            <b>{toast.title}</b>
            <p>{toast.text}</p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
