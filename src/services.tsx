import { use, useEffect, useState } from 'react'
import { MapPin, MessageCircle, TrainFront } from 'lucide-react'
import { demoDate, stations, ticket, trains } from './mock'
import { loadBookings, type BookingSummary } from './data/booking'
import { isPreview } from './data/supabase'
import { stationGuide, sampleAnswers } from './data/documents'
import { Action, Button, Card, ErrorMessage, Field, Loading, Page } from './ui'

const dashboardTime = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

function Dashboard() {
  const [bookings, setBookings] = useState<BookingSummary[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    const request = new AbortController()
    void loadBookings(request.signal).then(rows => {
      if (!request.signal.aborted) setBookings(rows)
    }).catch((reason: Error) => {
      if (!request.signal.aborted) setError(reason.message)
    })
    return () => request.abort()
  }, [])

  const upcoming = bookings?.filter(booking => booking.status === 'confirmed' &&
    (booking.departure_at ? Date.parse(booking.departure_at) >= Date.now() : booking.service_date >= demoDate()))
    .sort((left, right) => (left.departure_at ?? left.service_date).localeCompare(right.departure_at ?? right.service_date)) ?? []
  const journeys = upcoming.length ? upcoming : bookings?.slice(0, 3) ?? []

  return <Page title="My journey" description={isPreview ? 'Bookings in this demo browser tab.' : 'Your passenger bookings and travel services.'}>
    <div className="row wrap-row section-gap">
      <Action to="/plan">Plan a journey</Action><Action to="/bookings" tone="secondary">Booking history</Action><Action to="/profile" tone="light">{isPreview ? 'Profile' : 'Passenger profile'}</Action>
    </div>
    <section className="section-gap">
      <h2>{upcoming.length || !journeys.length ? 'Upcoming journeys' : 'Recent bookings'}</h2>
      {error ? <ErrorMessage>{error}</ErrorMessage> : !bookings ? <Loading /> : journeys.length === 0 ? <p>No bookings yet.</p> :
        <div className="stack section-gap">{journeys.map(booking => <Card key={booking.id}>
          <div className="row between wrap-row"><h3>{booking.from_name} → {booking.to_name}</h3><span className="tag">{booking.status === 'confirmed' ? 'Confirmed' : 'Cancelled'}</span></div>
          <p>{booking.train_number} · {booking.train_name} · {booking.service_date}</p>
          {booking.departure_at && <p>Departure {dashboardTime.format(new Date(booking.departure_at))} IST{booking.arrival_at ? ` · Arrival ${dashboardTime.format(new Date(booking.arrival_at))} IST` : ''}</p>}
          <p>Platform {booking.platform ?? 'not assigned'} · {booking.seats.join(', ')}</p>
          <p>{booking.reference}</p>
          <Action to={`/ticket?booking=${booking.id}`} tone="secondary">View digital ticket</Action>
        </Card>)}</div>}
    </section>
    <div className="three-grid section-gap">
      <Card><TrainFront /><h3>Train status</h3><p>See arrival estimates and station progress.</p><Action to="/track" tone="light">Track train</Action></Card>
      <Card><MapPin /><h3>Station guide</h3><p>Find the boarding gate and station facilities.</p><Action to="/station" tone="light">Explore station</Action><Action to="/map" tone="light">Corridor map</Action></Card>
      <Card><MessageCircle /><h3>Passenger services</h3><p>Ask a travel question.</p><Action to="/assistant" tone="light">Assistant</Action></Card>
    </div>
  </Page>
}

function Tracking() {
  return <Page title="Track train" description="Simulated snapshot for HSR 101 · Corridor Express">
    <Action to="/map" tone="light">Open corridor map</Action>
    <div className="split">
      <Card><h2>Corridor timeline</h2><ol className="timeline">{stations.slice(0, 5).map((station, index) => <li key={station.code} className={index === 2 ? 'current' : ''}><strong>{station.name}</strong><span>{index === 2 ? 'Current stop' : index < 2 ? 'Departed' : index === 3 ? 'Next stop' : 'Destination'}</span></li>)}</ol></Card>
      <Card><span className="tag">On schedule</span><h2>Arrival estimate</h2><p className="big-number">{trains[0].arrive}</p><p>Ahmedabad · 214 km/h sample speed</p><label className="field">Journey progress <progress max={100} value={56}>56%</progress></label></Card>
    </div>
  </Page>
}

function Station() {
  const { facilities } = use(stationGuide)
  const [selected, setSelected] = useState(facilities[0].id)
  const facility = facilities.find(item => item.id === selected)
  return <Page title="Station guide" description="Explore the sample Mumbai BKC station layout.">
    <Action to="/map" tone="light">Open corridor map</Action>
    <div className="split">
      <Card><h2>Station facilities</h2><div className="station-grid">
        {facilities.map(item => <Button key={item.id} type="button" tone={selected === item.id ? 'primary' : 'secondary'} aria-pressed={selected === item.id} onClick={() => setSelected(item.id)}><MapPin size={15} />{item.name}</Button>)}
      </div></Card>
      <Card><h2>{facility?.name}</h2><p aria-live="polite">{facility?.location}</p><p>Sample boarding assignment</p><strong>Platform {ticket.platform} · Gate {ticket.gate} · Coach {ticket.coach}</strong></Card>
    </div>
  </Page>
}

function Assistant() {
  const answers = use(sampleAnswers)
  const [messages, setMessages] = useState<{ question: string; answer: string }[]>([])
  const [input, setInput] = useState('')
  function ask(question: string) {
    const text = question.trim()
    if (!text) return
    const answer = answers.find(item => item.question.toLowerCase() === text.toLowerCase())?.answer
    setMessages(previous => [...previous, { question: text, answer: answer ?? 'Try one of the suggested questions to view a sample answer.' }])
    setInput('')
  }
  return <Page title="Travel assistant" description="Preview the conversation interface with sample trip answers.">
    <Card className="chat-card">
      <div className="row wrap-row">{answers.map(item => <Button key={item.question} tone="secondary" type="button" onClick={() => ask(item.question)}>{item.question}</Button>)}</div>
      <div className="chat-log" role="log" aria-label="Travel assistant conversation">{messages.map((message, index) => <div key={index}><p className="chat-question">{message.question}</p><p className="chat-answer">{message.answer}</p></div>)}</div>
      <form className="row chat-form" onSubmit={event => { event.preventDefault(); ask(input) }}>
        <Field label="Message"><input required value={input} onChange={event => setInput(event.target.value)} placeholder="Ask about your sample trip" /></Field>
        <Button type="submit">Send</Button>
      </form>
    </Card>
  </Page>
}

export default function Services({ page }: { page: string }) {
  switch (page) {
    case 'dashboard': return <Dashboard />
    case 'track': return <Tracking />
    case 'station': return <Station />
    case 'assistant': return <Assistant />
    default: return <ErrorMessage>Service unavailable.</ErrorMessage>
  }
}
