import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'
import { registerSW } from 'virtual:pwa-register'
registerSW({ immediate: true })

// If something unexpected crashes the app, show a message instead of a blank screen.
class Boundary extends React.Component {
  state = { error: null }
  static getDerivedStateFromError(error) { return { error } }
  render() {
    if (!this.state.error) return this.props.children
    return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, textAlign: 'center', fontFamily: 'system-ui,sans-serif', background: '#12111f', color: '#eee' }}>
      <div style={{ maxWidth: 420 }}><h2>Something went wrong</h2><p style={{ opacity: .75 }}>{String(this.state.error?.message || this.state.error)}</p>
        <button onClick={() => location.reload()} style={{ padding: '10px 18px', borderRadius: 10, border: 0, background: '#6755e0', color: '#fff', fontSize: 15 }}>Reload</button></div></div>
  }
}
createRoot(document.getElementById('root')).render(<React.StrictMode><Boundary><App /></Boundary></React.StrictMode>)
