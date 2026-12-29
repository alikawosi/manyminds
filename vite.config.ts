import { readFileSync } from "node:fs";
import { getRequestListener } from "@hono/node-server";
import react from "@vitejs/plugin-react";
import { loadEnv, type Connect } from "vite";
import { defineConfig } from "vitest/config";
import { createApp } from "./server/app.ts";

export default defineConfig(({ mode }) => {
  Object.assign(process.env, { ...loadEnv(mode, ".", ""), ...process.env });

  // On Vercel the API is api/index.ts. Here it runs inside Vite, which restarts when server files change.
  const api: Connect.NextHandleFunction = (req, res, next) => {
    if (req.url?.startsWith("/api/")) void getRequestListener(createApp().fetch)(req, res);
    else next();
  };
  // `vite preview` sends the live site's headers, so tests meet the same security rules.
  const { headers } = JSON.parse(readFileSync("vercel.json", "utf8"));
  const live = Object.fromEntries(headers[0].headers.map((h: { key: string; value: string }) => [h.key, h.value]));

  return {
    plugins: [
      react(),
      {
        name: "api",
        configureServer: (server) => void server.middlewares.use(api),
        configurePreviewServer: (server) => void server.middlewares.use(api),
      },
    ],
    preview: { headers: live },
    build: { chunkSizeWarningLimit: 700 },
    test: { include: ["tests/*.test.ts"] },
  };
});
