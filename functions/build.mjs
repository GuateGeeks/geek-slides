import { build } from "esbuild";

await build({
  entryPoints: ["src/index.ts"],
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node22",
  external: ["firebase-admin", "firebase-functions"],
  outfile: "lib/index.js",
});
