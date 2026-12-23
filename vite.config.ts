import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";

const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// mode: production=本番 / demo=見本のデータだけで動く版 / e2e=手元の自動テスト用(LINEだけ偽物)
export default defineConfig(({ mode }) => ({
  base: "./",
  resolve: {
    alias: {
      "#entry": at(mode === "demo" ? "./src/entry-demo.ts" : "./src/entry-cloud.ts"),
      ...(mode === "e2e" ? { "@line/liff": at("./test/e2e/fake-liff.ts") } : {}),
    },
  },
  plugins: [
    react(),
    VitePWA({
      disable: mode === "demo",
      registerType: "autoUpdate",
      manifest: {
        name: "旅っぷ帳", short_name: "旅っぷ帳", lang: "ja", display: "standalone", start_url: "./", scope: "./",
        background_color: "#0c1729", theme_color: "#0c1729",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,jpg,png}"],
        // 題字の筆文字は使った分だけ端末に残す
        runtimeCaching: [{
          urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\//,
          handler: "StaleWhileRevalidate",
          options: { cacheName: "fonts", expiration: { maxEntries: 200 }, cacheableResponse: { statuses: [0, 200] } },
        }],
      },
    }),
  ],
  test: { include: ["test/unit/**/*.test.ts"] },
}));
