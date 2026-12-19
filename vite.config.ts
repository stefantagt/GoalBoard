import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import packageJson from './package.json' with { type: 'json' }

const CSP_CONNECT_SRC_PROD = "'self' https://*.neon.tech https://*.neon.build"
const CSP_CONNECT_SRC_DEV = `${CSP_CONNECT_SRC_PROD} ws: wss:`

/** Replace the CSP connect-src placeholder: Neon hosts in prod, plus HMR sockets in dev. */
function cspConnectSrcPlugin(): Plugin {
  let command: 'build' | 'serve' = 'build'
  return {
    name: 'goalboard-csp-connect-src',
    configResolved(config) {
      command = config.command
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const connectSrc = command === 'serve' ? CSP_CONNECT_SRC_DEV : CSP_CONNECT_SRC_PROD
        if (html.includes('__CSP_CONNECT_SRC__')) {
          return html.replaceAll('__CSP_CONNECT_SRC__', connectSrc)
        }
        // Idempotent if Vite invokes the hook again after replacement.
        if (html.includes(`connect-src ${CSP_CONNECT_SRC_PROD}`) || html.includes(`connect-src ${CSP_CONNECT_SRC_DEV}`)) {
          return html
        }
        throw new Error('index.html saknar __CSP_CONNECT_SRC__-platshållare för CSP.')
      },
    },
  }
}

export default defineConfig({
  base: '/GoalBoard/',
  plugins: [react(), tailwindcss(), cspConnectSrcPlugin()],
  define: {
    __APP_VERSION__: JSON.stringify(packageJson.version),
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
