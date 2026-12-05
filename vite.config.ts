import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** Keep the built stylesheet ahead of the module script so the first paint is already laid out. */
function stylesBeforeScripts(): Plugin {
  return {
    name: 'styles-before-scripts',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const links = html.match(/<link rel="stylesheet"[^>]*>/g)
        if (!links?.length) return html
        const withoutLinks = html.replace(/[ \t]*<link rel="stylesheet"[^>]*>\r?\n?/g, '')
        const block = links.map((link) => `    ${link}`).join('\n')
        if (withoutLinks.includes('<script type="module"')) {
          return withoutLinks.replace('<script type="module"', `${block}\n    <script type="module"`)
        }
        return withoutLinks.replace('</head>', `${block}\n  </head>`)
      },
    },
  }
}

/**
 * Each build gets an id, baked into the code and published as /version.json, so a tab that stayed
 * open across a release notices the new version and reloads itself (see utils/appVersion.ts).
 */
const BUILD_ID = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) || Date.now().toString(36)
function versionFile(): Plugin {
  return {
    name: 'version-file',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ id: BUILD_ID }) })
    },
  }
}

export default defineConfig(({ command }) => ({
  plugins: [react(), tailwindcss(), stylesBeforeScripts(), versionFile()],
  define: { __BUILD_ID__: JSON.stringify(command === 'build' ? BUILD_ID : 'dev') },
  envPrefix: ['VITE_', 'NEXT_PUBLIC_'],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: process.env.VITE_API_URL || 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
}))
