import { useEffect, useState } from 'react'
import { Button } from './ui'

type InstallPrompt = Event & { prompt: () => Promise<void> }

export function PwaControls() {
  const [offline, setOffline] = useState(() => !navigator.onLine)
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null)
  useEffect(() => {
    function capture(event: Event) {
      event.preventDefault()
      setPrompt(event as InstallPrompt)
    }
    const online = () => setOffline(false)
    const offline = () => setOffline(true)
    window.addEventListener('beforeinstallprompt', capture)
    window.addEventListener('online', online)
    window.addEventListener('offline', offline)
    return () => {
      window.removeEventListener('beforeinstallprompt', capture)
      window.removeEventListener('online', online)
      window.removeEventListener('offline', offline)
    }
  }, [])

  return <>
    {offline && <p className="wrap" role="status">Offline · Station guidance is available. Bookings and live services require a connection.</p>}
    {prompt && <div className="wrap"><Button type="button" tone="secondary" onClick={() => {
      setPrompt(null)
      void prompt.prompt().catch(() => {})
    }}>Install app</Button></div>}
  </>
}

export function registerServiceWorker() {
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    void navigator.serviceWorker.register('/sw.js').catch(() => {})
  }
}
