import '@fontsource/mukta/latin-400.css'
import '@fontsource/mukta/latin-600.css'
import '@fontsource/mukta/latin-700.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './style.css'

// Browsers may ignore the viewport's no-zoom setting (iPhone Safari always does, Android when
// "force enable zoom" is on), so cancel the gestures themselves. They must not be passive.
const cancel = (e: Event) => { if (e.cancelable) e.preventDefault() }
const active = { passive: false }
document.addEventListener('gesturestart', cancel, active)
document.addEventListener('gesturechange', cancel, active)
document.addEventListener('touchstart', (e) => { if (e.touches.length > 1) cancel(e) }, active)
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) cancel(e) }, active)
// A trackpad pinch arrives as a wheel event with ctrlKey set.
document.addEventListener('wheel', (e) => { if (e.ctrlKey) cancel(e) }, active)

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {})
}
