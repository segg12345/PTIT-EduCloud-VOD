import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Chuyen tiep /api va /hls qua Nginx Edge Gateway (:8080) de van hanh that Load Balancing & HLS Cache
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          "vendor-react": ["react", "react-dom"],
          "vendor-hls": ["hls.js"],
          "vendor-icons": ["lucide-react"],
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8080",
        changeOrigin: true,
      },
      "/hls": {
        target: "http://127.0.0.1:8080",
        changeOrigin: true,
      },
      "/gateway-health": {
        target: "http://127.0.0.1:8080",
        changeOrigin: true,
      },
    },
  },
});
