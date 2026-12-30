import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** Emits a service worker that stores the whole app, so logging works without a network. */
function offline(): Plugin {
  return {
    name: 'offline',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = ['./', './manifest.webmanifest', './icon.svg', ...Object.keys(bundle)
        // Browsers that can run this app all use the woff2 fonts.
        // The label reader is about 20 MB, so it is stored only once someone uses it.
        .filter((f) => f !== 'index.html' && !f.endsWith('.woff') && !/onnx|ort-wasm|reader\.worker/.test(f))
        .map((f) => './' + f)]
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `// Asset names carry content hashes, so any change to the app changes this file.
const FILES = ${JSON.stringify(files)}
const CACHE = 'mycal-' + FILES.join().split('').reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
self.addEventListener('install', (e) => {
  self.skipWaiting()
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((k) => k.startsWith('mycal-') && k !== CACHE).map((k) => caches.delete(k)))))
})
// ignoreVary: hosts that send "Vary: Origin" would otherwise miss the cache for module scripts.
self.addEventListener('fetch', (e) => {
  const { request } = e
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return
  e.respondWith(request.mode === 'navigate'
    // Hosts let browsers reuse the page for minutes; always ask for the current one.
    ? fetch(request, { cache: 'no-cache' }).catch(() => caches.match('./', { ignoreVary: true }))
    : caches.match(request, { ignoreVary: true }).then((hit) => hit || fetch(request).then((res) => {
      if (res.ok && request.url.includes('/assets/')) {
        const copy = res.clone()
        caches.open(CACHE).then((c) => c.put(request, copy)).catch(() => {})
      }
      return res
    })))
})
`,
      })
    },
  }
}

// Relative base: the build works at a domain root or in a subfolder.
export default defineConfig({
  base: './',
  plugins: [react(), offline()],
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['onnxruntime-web'] },
  // These packages do not export the files the label reader needs, so point at them directly.
  resolve: {
    alias: {
      'ocr-models': new URL('./node_modules/@gutenye/ocr-models/assets', import.meta.url).pathname,
      'ort-files': new URL('./node_modules/onnxruntime-web/dist', import.meta.url).pathname,
    },
  },
})
