import { defineConfig } from "vite";

// GitHub Pages serves the app from /circlepot/; local dev serves it from /.
export default defineConfig({
  base: process.env.BASE_PATH ?? "/",
});
