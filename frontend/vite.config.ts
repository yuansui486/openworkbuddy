import { defineConfig, loadEnv, searchForWorkspaceRoot } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'path'
import { createRequire } from 'node:module'

const requireBackend = createRequire(resolve(__dirname, '../package.json'))
const { dataPath, resolvePort } = requireBackend('./src/platform/paths')
const { readJson } = requireBackend('./src/platform/store')

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, __dirname, '')
  const config = readJson(dataPath('config.json'), {})
  const port = resolvePort(process.env, config)
  const proxy = {
    '/api': {
      target: env.VITE_API_BASE_URL || 'http://127.0.0.1:' + port,
      changeOrigin: true
    }
  }
  return {
    plugins: [react()],
    resolve: {
      alias: {
        '@': resolve(__dirname, 'src')
      }
    },
    base: './',
    server: {
      port: 5173,
      strictPort: false,
      fs: {
        allow: [
          searchForWorkspaceRoot(__dirname),
          resolve(__dirname, '../public/js/app-19-shop-data.js'),
          resolve(__dirname, '../public/css/shop-data.css')
        ]
      },
      proxy
    },
    preview: { proxy },
    build: {
      outDir: 'dist',
      chunkSizeWarningLimit: 2000,
      rollupOptions: {
        output: {
          manualChunks: {
            'antd': ['antd', '@ant-design/icons'],
            'vendor': ['react', 'react-dom', 'react-router-dom', 'zustand', 'marked', 'highlight.js']
          }
        }
      }
    }
  }
})
