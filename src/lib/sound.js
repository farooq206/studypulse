// Small synthesised sounds (no audio files to download). Browsers only allow audio after a tap, so unlock() runs on the first gesture.
export const SOUNDS = [['chime', 'Chime'], ['bell', 'Bell'], ['beep', 'Beep'], ['soft', 'Soft']]
let ctx
const AC = () => (typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : null)
function get() { if (!ctx) { const C = AC(); if (!C) return null; try { ctx = new C() } catch { return null } } return ctx }
export function unlockAudio() { const c = get(); if (c && c.state === 'suspended') c.resume().catch(() => {}) }
if (typeof window !== 'undefined') for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, unlockAudio, { once: true, passive: true })

function tone(c, { f, t = 0, d = 0.5, type = 'sine', v = 1 }, master) {
  const o = c.createOscillator(), g = c.createGain(), s = c.currentTime + t
  o.type = type; o.frequency.setValueAtTime(f, s)
  g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v * master), s + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, s + d)
  o.connect(g); g.connect(c.destination); o.start(s); o.stop(s + d + 0.05)
}
const PATTERNS = {
  chime: [{ f: 784, d: 0.7 }, { f: 1175, t: 0.18, d: 0.9 }, { f: 1568, t: 0.36, d: 1.1, v: 0.7 }],
  bell: [{ f: 523, d: 1.6 }, { f: 1046, d: 1.2, v: 0.5 }, { f: 1568, d: 0.8, v: 0.3 }, { f: 2093, d: 0.5, v: 0.15 }],
  beep: [{ f: 880, d: 0.18, type: 'square', v: 0.5 }, { f: 880, t: 0.3, d: 0.18, type: 'square', v: 0.5 }, { f: 1175, t: 0.6, d: 0.3, type: 'square', v: 0.5 }],
  soft: [{ f: 523, d: 0.9, type: 'triangle' }, { f: 659, t: 0.25, d: 1.1, type: 'triangle' }],
}
/** volume 0..1. Returns false when sound is unavailable. */
export function playSound(kind = 'chime', volume = 0.6) {
  const c = get(); if (!c) return false
  if (c.state === 'suspended') c.resume().catch(() => {})
  const master = 0.02 + Math.max(0, Math.min(1, volume)) * 0.28
  for (const n of PATTERNS[kind] || PATTERNS.chime) tone(c, n, master)
  return true
}
