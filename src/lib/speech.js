// Voice input with the browser's built-in speech recognition (Chrome, Edge, Safari). No audio is handled by StudyPulse itself.
import { useCallback, useEffect, useRef, useState } from 'react'

export const LANGS = [['', 'Same as my device'], ['en-IN', 'English (India)'], ['en-US', 'English (US)'], ['en-GB', 'English (UK)'], ['hi-IN', 'हिन्दी (Hindi)'], ['ur-IN', 'اردو (Urdu)'], ['te-IN', 'తెలుగు (Telugu)'], ['ta-IN', 'தமிழ் (Tamil)'], ['bn-IN', 'বাংলা (Bengali)'], ['mr-IN', 'मराठी (Marathi)'], ['ar-SA', 'العربية (Arabic)'], ['es-ES', 'Español'], ['fr-FR', 'Français'], ['de-DE', 'Deutsch']]
const Ctor = () => (typeof window === 'undefined' ? null : window.SpeechRecognition || window.webkitSpeechRecognition || null)
export const speechSupported = () => !!Ctor()
const ERRORS = { 'not-allowed': 'Microphone permission was denied. Allow the microphone for this site and try again.', 'service-not-allowed': 'Voice input is blocked on this browser.', 'no-speech': 'I didn’t hear anything. Try again.', 'audio-capture': 'No microphone was found.', network: 'Voice input needs an internet connection.' }

/** onText(fullText) is called while you speak; `getText()` gives the text already in the box when listening starts. */
export function useSpeech({ lang, getText, onText }) {
  const [listening, setListening] = useState(false), [error, setError] = useState('')
  const rec = useRef(null), cb = useRef({ getText, onText }); cb.current = { getText, onText }
  const stop = useCallback(() => { try { rec.current?.stop() } catch { /* already stopped */ } }, [])
  const start = useCallback(() => {
    const C = Ctor(); if (!C) { setError('Voice input is not supported in this browser. Try Chrome or Edge.'); return }
    setError('')
    const r = new C(), base = cb.current.getText() || ''
    r.lang = lang || navigator.language || 'en-US'; r.continuous = true; r.interimResults = true
    let finalText = ''
    r.onresult = (e) => {
      let interim = ''
      for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript; if (e.results[i].isFinal) finalText += t; else interim += t }
      const said = (finalText + interim).replace(/\s+/g, ' ').trim()
      cb.current.onText(base && said ? `${base.replace(/\s+$/, '')} ${said}` : base || said)
    }
    r.onerror = (e) => setError(ERRORS[e.error] || 'Voice input stopped unexpectedly.')
    r.onend = () => { setListening(false); rec.current = null }
    try { r.start(); rec.current = r; setListening(true) } catch { setError('Could not start the microphone.') }
  }, [lang])
  useEffect(() => () => { try { rec.current?.abort() } catch { /* ignore */ } }, [])
  return { listening, error, start, stop, toggle: () => (listening ? stop() : start()), clearError: () => setError('') }
}
