import { useState } from 'react'
import { ArrowRight, MapPin, MessageCircle, Printer, QrCode, Ticket, TrainFront } from 'lucide-react'
import { answers, demoDate, facilities, passenger, stations, ticket, trains } from './mock'
import { Action, Button, Card, ErrorMessage, Field, Modal, Page } from './ui'

function Account({ register }: { register: boolean }) {
  const [message, setMessage] = useState('')
  const title = register ? 'Create an account' : 'Sign in'
  return <Page title={title} description="Account interface preview. Use sample details only.">
    <Card className="form-card">
      <form className="stack" onSubmit={event => { event.preventDefault(); event.currentTarget.reset(); setMessage('This preview does not create a session. You can open the sample dashboard below.') }}>
        {register && <Field label="Full name"><input required autoComplete="name" /></Field>}
        <Field label="Email"><input type="email" required autoComplete="email" /></Field>
        <Field label="Password"><input type="password" required minLength={8} autoComplete={register ? 'new-password' : 'current-password'} /></Field>
        <Button type="submit">{title}</Button>
      </form>
      <p><Action to={register ? '/login' : '/register'} tone="light">{register ? 'Already have an account? Sign in' : 'New passenger? Create an account'}</Action></p>
      {message && <div role="status"><p>{message}</p><Action to="/dashboard">Open sample dashboard</Action></div>}
    </Card>
  </Page>
}

function Dashboard() {
  return <Page title="My journey" description={`Welcome, ${passenger.name}. This dashboard uses a sample itinerary.`}>
    <Card className="journey-banner">
      <span className="tag">Upcoming journey</span><h2>Mumbai BKC <ArrowRight size={20} /> Ahmedabad</h2>
      <p>HSR {trains[0].id} · {trains[0].depart} departure · {demoDate()}</p>
      <div className="row wrap-row"><span>Platform {ticket.platform}</span><span>Gate {ticket.gate}</span><span>Coach {ticket.coach}</span><span>Seat {ticket.seat}</span></div>
      <Action to="/ticket" tone="secondary"><Ticket size={18} /> Open sample ticket</Action>
    </Card>
    <div className="three-grid section-gap">
      <Card><TrainFront /><h3>Train status</h3><p>See arrival estimates and station progress.</p><Action to="/track" tone="light">Track train</Action></Card>
      <Card><MapPin /><h3>Station guide</h3><p>Find the boarding gate and station facilities.</p><Action to="/station" tone="light">Explore station</Action></Card>
      <Card><MessageCircle /><h3>Passenger services</h3><p>View your sample profile or ask a travel question.</p><div className="row wrap-row"><Action to="/profile" tone="light">Profile</Action><Action to="/assistant" tone="light">Assistant</Action></div></Card>
    </div>
  </Page>
}

function DigitalTicket() {
  return <Page title="Digital ticket" description="Sample ticket for the frontend preview. It cannot be used for boarding.">
    <Card className="ticket-card">
      <div className="row between"><h2>Mumbai BKC → Ahmedabad</h2><span className="tag">Sample</span></div>
      <p>{trains[0].name} · HSR {trains[0].id} · {demoDate()}</p>
      <div className="ticket-info">
        <dl><dt>Reference</dt><dd>{ticket.reference}</dd><dt>Passenger</dt><dd>{passenger.name}</dd><dt>Boarding</dt><dd>Platform {ticket.platform}, Gate {ticket.gate}</dd><dt>Coach and seat</dt><dd>{ticket.coach} · {ticket.seat}</dd></dl>
        <div className="qr-placeholder"><QrCode size={82} aria-hidden="true" /><span>QR preview</span></div>
      </div>
      <Button type="button" tone="secondary" onClick={() => window.print()}><Printer size={17} /> Print sample ticket</Button>
    </Card>
  </Page>
}

function Tracking() {
  return <Page title="Track train" description="Simulated snapshot for HSR 101 · Corridor Express">
    <div className="split">
      <Card><h2>Corridor timeline</h2><ol className="timeline">{stations.slice(0, 5).map((station, index) => <li key={station.code} className={index === 2 ? 'current' : ''}><strong>{station.name}</strong><span>{index === 2 ? 'Current stop' : index < 2 ? 'Departed' : index === 3 ? 'Next stop' : 'Destination'}</span></li>)}</ol></Card>
      <Card><span className="tag">On schedule</span><h2>Arrival estimate</h2><p className="big-number">{trains[0].arrive}</p><p>Ahmedabad · 214 km/h sample speed</p><label className="field">Journey progress <progress max={100} value={56}>56%</progress></label></Card>
    </div>
  </Page>
}

function Station() {
  const [selected, setSelected] = useState(facilities[0].name)
  const facility = facilities.find(item => item.name === selected)
  return <Page title="Station guide" description="Explore the sample Mumbai BKC station layout.">
    <div className="split">
      <Card><h2>Station facilities</h2><div className="station-grid">
        {facilities.map(item => <Button key={item.name} type="button" tone={selected === item.name ? 'primary' : 'secondary'} aria-pressed={selected === item.name} onClick={() => setSelected(item.name)}><MapPin size={15} />{item.name}</Button>)}
      </div></Card>
      <Card><h2>{facility?.name}</h2><p aria-live="polite">{facility?.location}</p><p>Sample boarding assignment</p><strong>Platform {ticket.platform} · Gate {ticket.gate} · Coach {ticket.coach}</strong></Card>
    </div>
  </Page>
}

function Assistant() {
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

function Profile() {
  const [show, setShow] = useState(false)
  return <Page title="Passenger profile" description="View the fields available in the sample profile.">
    <Card className="form-card"><form className="stack" onSubmit={event => { event.preventDefault(); setShow(true) }}>
      <Field label="Display name"><input required defaultValue={passenger.name} /></Field>
      <Field label="Email"><input required type="email" defaultValue={passenger.email} /></Field>
      <Field label="Preferred language"><select defaultValue="English"><option>English</option><option>Hindi</option><option>Marathi</option><option>Gujarati</option></select></Field>
      <Button type="submit">Preview profile update</Button>
    </form></Card>
    {show && <Modal title="Profile preview" onClose={() => setShow(false)}><p>Your edits are visible for this visit. The preview does not store account details.</p></Modal>}
  </Page>
}

export default function Services({ page }: { page: string }) {
  switch (page) {
    case 'login': return <Account key={page} register={false} />
    case 'register': return <Account key={page} register />
    case 'dashboard': return <Dashboard />
    case 'ticket': return <DigitalTicket />
    case 'track': return <Tracking />
    case 'station': return <Station />
    case 'assistant': return <Assistant />
    case 'profile': return <Profile />
    default: return <ErrorMessage>Service unavailable.</ErrorMessage>
  }
}
