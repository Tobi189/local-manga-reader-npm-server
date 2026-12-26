import { defineConfig } from "vite";
export default defineConfig({
  root: "client",
  build: {
    outDir: "../dist",
    emptyOutDir: true,
    rollupOptions: {
      onwarn(warn, defaultWarn) {
        if (
          warn.code === "MODULE_LEVEL_DIRECTIVE" &&
          warn.message.includes("use client")
        )
          return;
        defaultWarn(warn);
      },
    },
  },
});
