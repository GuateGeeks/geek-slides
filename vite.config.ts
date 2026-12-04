import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { geekySplash } from "./src/build/geekySplash.ts";

export default defineConfig({
  plugins: [react(), tailwindcss(), geekySplash()],
  optimizeDeps: { include: ["@guategeeks/geeky"] },
});
