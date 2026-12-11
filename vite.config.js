import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";

const page = (name) => fileURLToPath(new URL(name, import.meta.url));

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        index: page("index.html"),
        sell: page("sell.html"),
        buy: page("buy.html"),
        my: page("my.html"),
      },
    },
  },
});
