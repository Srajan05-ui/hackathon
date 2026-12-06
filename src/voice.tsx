import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Mic, Volume2 } from 'lucide-react'
import { Button } from './ui'

const speechLocales: Record<string, string> = { en: 'en-IN', hi: 'hi-IN', mr: 'mr-IN', gu: 'gu-IN' }

type Recognition = {
  lang: string
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}

export function SpeakButton({ text, label = 'Speak answer' }: { text: string; label?: string }) {
  const { i18n } = useTranslation()
  useEffect(() => () => window.speechSynthesis?.cancel(), [])
  if (!('speechSynthesis' in window) || !text) return null
  return <Button type="button" tone="secondary" onClick={() => {
    const speech = new SpeechSynthesisUtterance(text)
    speech.lang = speechLocales[i18n.language] ?? 'en-IN'
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(speech)
  }}><Volume2 size={17} /> {label}</Button>
}

export function VoiceInput({ onText }: { onText: (text: string) => void }) {
  const { t, i18n } = useTranslation()
  const browser = window as Window & {
    SpeechRecognition?: new () => Recognition
    webkitSpeechRecognition?: new () => Recognition
  }
  const Constructor = browser.SpeechRecognition ?? browser.webkitSpeechRecognition
  const active = useRef<Recognition | null>(null)
  const [listening, setListening] = useState(false)
  const [error, setError] = useState(false)
  useEffect(() => () => {
    const recognition = active.current
    if (recognition) {
      recognition.onresult = recognition.onerror = recognition.onend = null
      recognition.abort()
    }
  }, [])

  if (!Constructor) return <small>{t('Voice input is unavailable. Type your question instead.')}</small>
  function toggle() {
    if (active.current) {
      active.current.stop()
      return
    }
    if (!Constructor) return
    const recognition = new Constructor()
    recognition.lang = speechLocales[i18n.language] ?? 'en-IN'
    recognition.onresult = event => onText(event.results[0][0].transcript)
    recognition.onend = () => { active.current = null; setListening(false) }
    recognition.onerror = () => { setError(true); active.current = null; setListening(false) }
    active.current = recognition
    setError(false)
    try {
      recognition.start()
      setListening(true)
    } catch {
      recognition.onerror()
    }
  }
  return <div className="stack">
    <Button type="button" tone="secondary" aria-pressed={listening} onClick={toggle}>
      <Mic size={17} /> {listening ? 'Stop voice input' : 'Use microphone'}
    </Button>
    {listening && <small role="status">{t('Listening…')}</small>}
    {error && <small role="status">{t('Microphone access failed. You can still type your question.')}</small>}
  </div>
}
