import { defineConfig } from "vite"
import { fileURLToPath } from "node:url"
import tailwind from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"

const target = process.env.API_ORIGIN || "http://127.0.0.1:8000"
const proxy = Object.fromEntries(
  ["/api", "/openapi.json", "/docs"].map((path) => [path, { target, changeOrigin: true }]),
)
export default defineConfig({
  plugins: [react(), tailwind()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: { proxy },
  preview: { proxy },
})
