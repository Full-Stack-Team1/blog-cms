import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";

// `@/…` is src/… in the app and in tests. Tests run in jsdom with the design tokens put on <html> (test/setup-tokens.ts).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: { port: 5173 },
  test: {
    include: ["test/**/*.test.{ts,tsx}"],
    setupFiles: ["test/setup-tokens.ts"],
  },
});
