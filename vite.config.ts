import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// GitHub Pages serves the site from /<repository>/. Set BASE_PATH=/ for a custom domain.
export default defineConfig(({ command, isPreview }) => ({
  base: process.env.BASE_PATH ?? (command === "build" || isPreview ? "/tern-themes/" : "/"),
  plugins: [react()],
  build: { target: "es2023", assetsInlineLimit: 0 },
}));
