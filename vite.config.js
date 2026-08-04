import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // 资源用相对路径，部署到 GitHub Pages 任意子路径（/repo/）都能正常加载
  base: './',
  server: {
    port: 5173,
    open: true,
  },
})
