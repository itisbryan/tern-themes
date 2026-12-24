import assert from "node:assert/strict";
import test from "node:test";
import { composeTheme, lookPalette, parsePalette, resolver, resolveTheme, wearOf } from "../src/engine/tern.ts";
import { convertLook } from "./convert.ts";

test("parsePalette reads :root declarations and ignores comments", () => {
  const palette = parsePalette(`/* dark */ :root { color-scheme: dark; --tv-bg: #101010; --accent: var(--base); --base: #ff0000; }`);
  assert.equal(palette["tv-bg"], "#101010");
  assert.equal(palette["accent"], "var(--base)");
});

test("resolver follows var chains and picks light-dark by mode", () => {
  const palette = { base: "light-dark(#ffffff, #000000)", accent: "var(--base)" };
  assert.equal(resolver(palette, "dark")("var(--accent)"), "#000000");
  assert.equal(resolver(palette, "light")("var(--accent)"), "#ffffff");
});

test("resolveTheme produces a wear palette for each look and classifies animations", () => {
  const resolved = resolveTheme({
    version: 1,
    id: "test",
    name: "Test",
    author: "a",
    about: "",
    license: "MIT",
    appearance: "both",
    css: {
      dark: ":root { color-scheme: dark; --tv-bg: #101010; --tv-fg: #ffffff; --accent: #22d3ee; }",
      light: ":root { color-scheme: light; --tv-bg: #fafafa; --tv-fg: #111111; --bg-2: #fafafa; --bg-4: #ffffff; --bg-5: #f4f4f6; --t1: #111111; --accent: #0369a1; } @keyframes pulse { from { opacity: 0 } }",
    },
    palettes: {},
  });
  assert.deepEqual(Object.keys(resolved.modes).sort(), ["dark", "light"]);
  assert.equal(wearOf(resolved.palettes.dark!, "dark").accent, "#22d3ee");
  assert.equal(wearOf(resolved.palettes.light!, "light").canvas, "#fafafa");
  assert.equal(resolved.animated, true);
});

test("wearOf paints the site from Tern tokens, not the terminal ground", () => {
  const palette = {
    "tv-bg": "#2a2622",
    "tv-fg": "#ebe4d3",
    "bg-2": "#ebe4d3",
    "bg-3": "#ebe4d3",
    "bg-4": "#f7f3e8",
    "bg-5": "#fbf8f0",
    t1: "#28231f",
    t2: "#6b5f4f",
    accent: "#b3321f",
    "accent-fill": "#2b2622",
  };
  const wear = wearOf(palette, "light");
  assert.equal(wear.canvas, "#ebe4d3");
  assert.equal(wear.surface, "#f7f3e8");
  assert.equal(wear.text, "#28231f");
  assert.equal(wear.actionText, "#ffffff");
});

test("convertLook keeps a dark terminal off a light theme's pane ground", () => {
  const roles = {
    canvas: "#f3eee2",
    chrome: "#ebe4d3",
    terminalBackground: "#2a2622",
    terminalForeground: "#ebe4d3",
    text: "#28231f",
    textMuted: "#6b5f4f",
    surface: "#f7f3e8",
    surfaceRaised: "#fbf8f0",
    surfaceOverlay: "#fbf8f0",
    accent: "#b3321f",
    messageAction: "#2b2622",
  };
  const { palette } = convertLook(roles, "light", "Washi");
  assert.equal(palette["tv-bg"], "#2a2622");
  assert.equal(palette["bg-3"], "#ebe4d3");
  assert.equal(palette["bg-2"], "#ebe4d3");
  assert.equal(palette["bg-4"], "#f7f3e8");
});

test("composeTheme names the file after the slug and keeps the contrast ink readable", () => {
  const dark = composeTheme("My Theme", "#101010", "#22d3ee", "dark");
  assert.equal(dark.file, "dark-my-theme.css");
  assert.equal(dark.palette["tv-bg"], "#101010");
  const light = composeTheme("My Theme", "#ffffff", "#ffffff", "light");
  assert.notEqual(light.palette["tv-fg"], "#ffffff");
  assert.equal(lookPalette(parsePalette(light.css), "light")["accent-fill"], light.palette["accent-fill"]);
});
