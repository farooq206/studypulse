// "Install app" support: Chrome/Edge/Android give us an install prompt; iPhone/iPad need "Add to Home Screen" by hand.
import { useEffect, useState } from 'react'
let deferred = null; const subs = new Set()
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; subs.forEach((f) => f()) })
  window.addEventListener('appinstalled', () => { deferred = null; subs.forEach((f) => f()) })
}
export const isStandalone = () => typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true)
export const isIOS = () => typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent)
export function useInstall() {
  const [, force] = useState(0)
  useEffect(() => { const f = () => force((n) => n + 1); subs.add(f); return () => subs.delete(f) }, [])
  return { canPrompt: !!deferred, installed: isStandalone(), ios: isIOS(), install: async () => { if (!deferred) return false; deferred.prompt(); const r = await deferred.userChoice.catch(() => null); deferred = null; subs.forEach((f) => f()); return r?.outcome === 'accepted' } }
}
