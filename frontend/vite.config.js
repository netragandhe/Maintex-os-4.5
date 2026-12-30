import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import path from 'path'

// https://vite.dev/config/
export default defineConfig(({ mode, command }) => {
  // Load .env variables based on current mode (development/production)
  const env = loadEnv(mode, process.cwd(), '')

  if (command === 'build' && mode === 'production') {
    const apiUrl = String(env.VITE_API_URL || process.env.VITE_API_URL || '').trim();
    if (!apiUrl || /localhost|127\.0\.0\.1|0\.0\.0\.0/i.test(apiUrl)) {
      throw new Error(
        `Production frontend build blocked: VITE_API_URL must be set to a non-localhost URL (got "${apiUrl || '(empty)'}").`
      );
    }
  }

  return {
    plugins: [react()],

    // Path Aliases — import '@/components/...' ki jagah full path nahi likhni padegi
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, './src'),
        '@components': path.resolve(import.meta.dirname, './src/components'),
        '@pages': path.resolve(import.meta.dirname, './src/pages'),
        '@services': path.resolve(import.meta.dirname, './src/services'),
        '@context': path.resolve(import.meta.dirname, './src/context'),
        '@utils': path.resolve(import.meta.dirname, './src/utils'),
        '@assets': path.resolve(import.meta.dirname, './src/assets'),
        '@hooks': path.resolve(import.meta.dirname, './src/hooks'),
      },
    },

    // Dev Server Configuration
    server: {
      port: 5173,
      host: true,
      // API Proxy — CORS issues avoid karne ke liye backend ko proxy karo
      proxy: {
        '/api': {
          target: env.VITE_API_URL?.replace(/\/(api\/)?v1\/?$/, '') || 'https://maintenex-ox-backend-production.up.railway.app',
          changeOrigin: true,
          secure: false,
          rewrite: (path) => path,
        },
      },
    },

    // Preview Server (npm run preview)
    preview: {
      port: 4173,
      host: true,
    },

    // Build Optimization
    build: {
      outDir: 'dist',
      sourcemap: mode === 'development',
      // Chunk splitting for better caching
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/react') || id.includes('node_modules/react-dom') || id.includes('node_modules/react-router-dom')) {
              return 'vendor';
            }
            if (id.includes('node_modules/lucide-react')) {
              return 'icons';
            }
          },
        },
      },
      // Warn if chunk exceeds 1MB
      chunkSizeWarningLimit: 1000,
    },

    // Define global constants accessible in code
    define: {
      __APP_VERSION__: JSON.stringify(env.VITE_APP_VERSION || '1.0.0'),
      __APP_NAME__: JSON.stringify(env.VITE_APP_NAME || 'MaintenX OS'),
      __BUILD_COMMIT__: JSON.stringify(
        env.VITE_BUILD_COMMIT ||
          process.env.VITE_BUILD_COMMIT ||
          process.env.RAILWAY_GIT_COMMIT_SHA ||
          process.env.GIT_COMMIT ||
          'unknown'
      ),
    },
  }
})
