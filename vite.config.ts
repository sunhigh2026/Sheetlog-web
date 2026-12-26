import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

function ogpSiteUrlPlugin(): Plugin {
  const siteUrl = (process.env.VITE_SITE_URL ?? '').trim().replace(/\/+$/, '')
  return {
    name: 'sheetlog-ogp-site-url',
    transformIndexHtml(html) {
      if (!siteUrl) return html
      const updated = html
        .replace(
          'content="/icon-512.png"',
          `content="${siteUrl}/icon-512.png"`,
        )
        .replace(
          'name="twitter:image" content="/icon-512.png"',
          `name="twitter:image" content="${siteUrl}/icon-512.png"`,
        )
      if (!updated.includes('property="og:url"')) {
        return updated.replace(
          '<meta property="og:type" content="website" />',
          `<meta property="og:type" content="website" />\n    <meta property="og:url" content="${siteUrl}/" />`,
        )
      }
      return updated
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), ogpSiteUrlPlugin()],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:8787',
        changeOrigin: false,
      },
    },
  },
})
