import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

const SHARED = resolve(__dirname, "../shared/src");
// Server and tracker listen on IPv4 loopback, so name it rather than "localhost".
const SERVER = process.env.SERVER_URL ?? "http://127.0.0.1:3000";
const TRACKER = process.env.TRACKER_URL ?? "http://127.0.0.1:3001";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { "@shared": SHARED },
  },
  server: {
    // HOST=0.0.0.0 opens the dev server to the LAN, as it does the server.
    host: process.env.HOST ?? "127.0.0.1",
    fs: { allow: [resolve(__dirname, ".."), SHARED] },
    proxy: {
      // tracker first: more specific prefixes win over the bare /api below
      "/api/tracker": { target: TRACKER, changeOrigin: true },
      "/tracker-ws": { target: TRACKER, ws: true, changeOrigin: true },
      "/video": { target: TRACKER, changeOrigin: true },
      "/frame.jpg": { target: TRACKER, changeOrigin: true },
      // clip recording lives on the tracker, under paths outside /api/tracker
      "/api/record/video": { target: TRACKER, changeOrigin: true },
      "/api/recordings": { target: TRACKER, changeOrigin: true },
      "/recordings/": { target: TRACKER, changeOrigin: true },
      "/api": { target: SERVER, changeOrigin: true },
      "/ws": { target: SERVER, ws: true, changeOrigin: true },
    },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: resolve(__dirname, "index.html"),
        control: resolve(__dirname, "control.html"),
        tracker: resolve(__dirname, "tracker.html"),
        tv: resolve(__dirname, "tv.html"),
        stream: resolve(__dirname, "stream.html"),
      },
    },
  },
});
