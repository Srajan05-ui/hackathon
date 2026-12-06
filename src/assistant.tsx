import { use, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from './auth'
import { assistantFaq } from './data/documents'
import { backendRequest } from './data/api'
import { loadBookings, type BookingSummary } from './data/booking'
import { isPreview } from './data/supabase'
import { trainTime, useTracking } from './data/tracking'
import { ticket } from './mock'
import { Action, Button, Card, Field, Page } from './ui'
import { SpeakButton, VoiceInput } from './voice'

type Intent = keyof Awaited<typeof assistantFaq>['questions']
type Message = { question: string; answer: string; link?: string; generated?: boolean }

const patterns: [Intent, RegExp][] = [
  ['toilets', /toilet|restroom|शौच|स्वच्छता|શૌચ/iu],
  ['directions', /directions|how.*reach.*gate|गेट.*कैसे|गेटपर्यंत|ગેટ.*કેવી/iu],
  ['delay', /delay|late|देरी|उशिर|મોડી|વિલંબ/iu],
  ['next', /next stop|next station|अगला स्टेशन|पुढील स्थानक|આગળનું સ્ટેશન/iu],
  ['arrival', /arriv|destination|गंतव्य|ગંતવ્ય|पहु.च|पोहोच|પહોંચ/iu],
  ['boarding', /boarding|बोर्डिंग|चढणे|બોર્ડિંગ/iu],
  ['platform', /platform|प्लेटफ़ॉर्म|प्लेटफॉर्म|फलाट|પ્લેટફોર્મ/iu],
  ['coach', /coach|कोच|डबा|કોચ/iu],
  ['seat', /seat|सीट|आसन|બેઠક/iu],
]

export default function Assistant() {
  const { session } = useAuth()
  return <Conversation key={session?.user.id ?? 'guest'} />
}

function Conversation() {
  const { questions } = use(assistantFaq)
  const { t, i18n } = useTranslation()
  const { session } = useAuth()
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [booking, setBooking] = useState<BookingSummary>()
  const [external, setExternal] = useState(false)
  const [busy, setBusy] = useState(false)
  const id = session?.user.id
  const live = useTracking(booking?.run_id ?? (isPreview ? 'sample' : undefined))?.snapshot

  useEffect(() => {
    if (!isPreview && !id) return
    const controller = new AbortController()
    void loadBookings(controller.signal).then(items => {
      if (!controller.signal.aborted) setBooking(items.find(item => item.status === 'confirmed'))
    }).catch(() => {})
    return () => controller.abort()
  }, [id])

  function answer(intent: Intent | undefined) {
    const origin = live?.stops.find(stop => stop.code === booking?.from_code)
    const destination = live?.stops.find(stop => stop.code === booking?.to_code)
    const platform = origin?.platform ?? booking?.platform ?? (isPreview ? ticket.platform : undefined)
    const gate = origin?.gate ?? booking?.gate ?? (isPreview ? ticket.gate : undefined)
    const seats = booking?.seats.join(', ') || (isPreview ? `${ticket.coach} ${ticket.seat}` : undefined)
    const departure = origin?.departure ?? booking?.departure_at
    const next = live?.stops.find(stop => stop.code === live.next)
    if (intent === 'toilets') return t('Toilets and drinking water are on the platform-level concourse in the sample station.')
    if (intent === 'directions') return t('Open Boarding assistance for directions from your station entrance to your coach.')
    if (intent === 'platform' && platform) return t('Your booking shows platform {{platform}}, gate {{gate}}.', { platform, gate: gate ?? '—' })
    if ((intent === 'coach' || intent === 'seat') && seats) return t('Your coach and seat: {{seats}}.', { seats })
    if (intent === 'boarding' && departure) {
      const start = new Date(Date.parse(departure) - 20 * 60_000).toISOString()
      return t('Boarding is scheduled to open at {{time}}.', { time: trainTime(start) })
    }
    if (intent === 'delay' && live) return live.delay_minutes ? t('The simulated delay is {{minutes}} minutes.', { minutes: live.delay_minutes }) : t('The simulator reports no delay.')
    if (intent === 'next' && next) return t('Next station is {{name}}.', { name: next.name })
    if (intent === 'arrival' && (destination?.arrival || booking?.arrival_at)) return t('Expected arrival at {{name}} is {{time}}.', {
      name: destination?.name ?? booking?.to_name, time: trainTime(destination?.arrival ?? booking?.arrival_at),
    })
    return intent ? t('That journey detail is unavailable. Check My journey or Track train.') : t('Try one of the suggested railway questions.')
  }

  async function ask(question: string, selected?: Intent) {
    const text = question.trim().slice(0, 240)
    if (!text || busy) return
    const intent = selected ?? patterns.find(([, pattern]) => pattern.test(text))?.[0]
    const local = answer(intent)
    setInput('')
    let generated: string | undefined
    if (!intent && id && external) {
      setBusy(true)
      const result = await backendRequest<{ answer: string }>('/assistant', {
        method: 'POST', body: JSON.stringify({ question: text, language: i18n.language }),
      }, true)
      generated = result.data?.answer
      setBusy(false)
    }
    setMessages(history => [...history, {
      question: text, answer: generated || local, generated: !!generated,
      link: intent === 'directions' ? booking ? `/boarding?booking=${booking.id}` : '/station' : intent === 'toilets' ? '/station?destination=toilets' : undefined,
    }])
  }

  return <Page title="Travel assistant" description="Ask about your platform, coach, seat or journey.">
    <Card className="chat-card">
      <div className="row wrap-row">{Object.entries(questions).map(([intent, question]) =>
        <Button key={intent} type="button" tone="secondary" disabled={busy} onClick={() => void ask(t(question), intent as Intent)}>{question}</Button>)}</div>
      <div className="chat-log" role="log" aria-label="Travel assistant conversation">
        {messages.map((message, index) => <div key={index}><p className="chat-question">{message.question}</p><p className="chat-answer">{message.answer}</p>
          <div className="row wrap-row"><SpeakButton text={message.answer} />{message.link && <Action to={message.link} tone="light">{message.link.startsWith("/boarding") ? "Directions to coach" : "Station guide"}</Action>}
            {message.generated && <small>Gemini · general guidance</small>}</div></div>)}
      </div>
      {busy && <p role="status">{t('Loading…')}</p>}
      <form className="row chat-form" onSubmit={event => { event.preventDefault(); void ask(input) }}>
        <Field label="Message"><input required value={input} maxLength={240} onChange={event => setInput(event.target.value)} placeholder={t('Ask about your platform, coach, seat or journey.')} /></Field>
        <Button type="submit" disabled={busy}>Send</Button>
      </form>
      <div className="section-gap"><VoiceInput onText={text => setInput(text.slice(0, 240))} /></div>
      {id && <label className="row station-accessible section-gap"><input type="checkbox" checked={external} onChange={event => setExternal(event.target.checked)} />
        Let Gemini answer other questions. Only the question is sent. Keep personal information out of it.</label>}
    </Card>
  </Page>
}
