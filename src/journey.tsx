import { useState, type FormEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeftRight, ArrowRight, Clock3, MapPin, Navigation, Search, Ticket, TrainFront } from 'lucide-react'
import { coaches, demoDate, inr, seatLetters, seatRows, stationName, stations, trains } from './mock'
import { Action, Button, Card, ErrorMessage, Field, Modal, Page } from './ui'

function JourneyForm() {
  const [query] = useSearchParams()
  const [from, setFrom] = useState(query.get('from') ?? 'BKC')
  const [to, setTo] = useState(query.get('to') ?? 'ADI')
  const [error, setError] = useState('')
  const navigate = useNavigate()

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (from === to) {
      setError('Choose two different stations.')
      return
    }
    const data = new FormData(event.currentTarget)
    const params = new URLSearchParams({ from, to, date: String(data.get('date')), party: String(data.get('party')), class: String(data.get('class')) })
    navigate(`/trains?${params}`)
  }

  return <Card className="trip-card">
    <h2>Find your train</h2>
    <form onSubmit={search}>
      <div className="trip-grid">
        <Field label="From"><select value={from} onChange={event => { setFrom(event.target.value); setError('') }}>{stations.map(station => <option key={station.code} value={station.code}>{station.name}</option>)}</select></Field>
        <button type="button" className="icon-button swap" aria-label="Swap stations" onClick={() => { setFrom(to); setTo(from); setError('') }}><ArrowLeftRight size={19} /></button>
        <Field label="To"><select value={to} onChange={event => { setTo(event.target.value); setError('') }}>{stations.map(station => <option key={station.code} value={station.code}>{station.name}</option>)}</select></Field>
        <Field label="Journey date"><input type="date" name="date" required min={demoDate()} defaultValue={query.get('date') ?? demoDate()} /></Field>
        <Field label="Passengers"><select name="party" defaultValue={query.get('party') ?? '1'}>{[1, 2, 3, 4, 5, 6].map(count => <option key={count} value={count}>{count} {count === 1 ? 'adult' : 'adults'}</option>)}</select></Field>
        <Field label="Travel class"><select name="class" defaultValue={query.get('class') ?? 'Standard'}><option>Standard</option><option>Business</option></select></Field>
        <Button type="submit"><Search size={18} /> Search trains</Button>
      </div>
      {error && <ErrorMessage>{error}</ErrorMessage>}
    </form>
  </Card>
}

const shortcuts = [
  { title: 'Live tracking', description: 'See train progress, the next stop and estimated arrival.', to: '/track', icon: Navigation, color: 'blue' },
  { title: 'Station guide', description: 'Find platforms, boarding gates and station facilities.', to: '/station', icon: MapPin, color: 'green' },
  { title: 'Digital tickets', description: 'View your sample ticket and check your coach and seat.', to: '/ticket', icon: Ticket, color: 'purple' },
]

export function Landing() {
  return <>
    <section className="hero">
      <div className="wrap hero-content">
        <span className="hero-label"><TrainFront size={15} /> Mumbai–Ahmedabad High-Speed Rail</span>
        <h1>Your journey.<br /><span>Connected.</span></h1>
        <p>Plan your trip, find your way around the station and follow your train from departure to arrival.</p>
      </div>
    </section>
    <div className="wrap landing-content">
      <JourneyForm />
      <section className="essentials"><h2>Travel essentials</h2>
        <div className="three-grid">{shortcuts.map(({ title, description, to, icon: Icon, color }) => <Card key={to}>
          <span className={`feature-icon ${color}`}><Icon size={22} /></span>
          <h3>{title}</h3><p>{description}</p><Action to={to} tone="light">Open {title.toLowerCase()} <ArrowRight size={16} /></Action>
        </Card>)}</div>
      </section>
    </div>
  </>
}

export function Planner() {
  return <Page title="Plan a journey" description="Choose your stations, travel date and class to explore sample trains."><JourneyForm /></Page>
}

export function Results() {
  const [params] = useSearchParams()
  const [sort, setSort] = useState('departure')
  const [filter, setFilter] = useState('all')
  const from = params.get('from') ?? 'BKC'
  const to = params.get('to') ?? 'ADI'
  const travelClass = params.get('class') === 'Business' ? 'Business' : 'Standard'
  const visible = trains.filter(train => filter === 'all' || train.depart < '12:00')
    .sort((left, right) => sort === 'fare' ? left.fare - right.fare : left.depart.localeCompare(right.depart))
  const start = stations.findIndex(station => station.code === from)
  const end = stations.findIndex(station => station.code === to)
  const valid = start >= 0 && end >= 0 && start !== end
  const stops = valid ? stations.slice(Math.min(start, end) + 1, Math.max(start, end)) : []
  if (start > end) stops.reverse()
  return <Page title="Train results" description={`${stationName(from)} → ${stationName(to)} · ${params.get('date') ?? demoDate()} · Simulated schedules and fares`}>
    {valid ? <>
      <div className="tools-row"><Field label="Sort by"><select value={sort} onChange={event => setSort(event.target.value)}><option value="departure">Departure</option><option value="fare">Lowest fare</option></select></Field>
        <Field label="Departure"><select value={filter} onChange={event => setFilter(event.target.value)}><option value="all">Any time</option><option value="morning">Before noon</option></select></Field>
        <Action tone="secondary" to={`/plan?${params}`}>Edit journey</Action></div>
      <div className="stack">{visible.map(train => <Card key={train.id} className="train-result">
        <div><span className="tag">HSR {train.id}</span><h2>{train.name}</h2><p>{travelClass} · {train.seats} sample seats</p></div>
        <div><strong>{train.depart} → {train.arrive}</strong><p><Clock3 size={15} /> {train.id === '103' ? '2h 25m' : '2h 07m'} · {stops.length ? stops.map(stop => stop.name).join(', ') : 'Direct'}</p></div>
        <div><strong>{inr(train.fare + (travelClass === 'Business' ? 900 : 0))}</strong><p>Per passenger</p><Action to={`/seats/${train.id}?${params}`}>Choose seats <ArrowRight size={16} /></Action></div>
      </Card>)}</div>
    </> : <><ErrorMessage>Choose two different corridor stations to see available trains.</ErrorMessage><Action to="/plan">Plan a journey</Action></>}
  </Page>
}

export function Seats() {
  const { id } = useParams()
  const train = trains.find(item => item.id === id)
  const [params] = useSearchParams()
  const [coachId, setCoachId] = useState(coaches[0].id)
  const [selected, setSelected] = useState<string[]>([])
  const count = Number(params.get('party'))
  const limit = count >= 1 && count <= 6 && Number.isInteger(count) ? count : 1
  const coach = coaches.find(item => item.id === coachId) ?? coaches[0]
  const next = new URLSearchParams(params)
  next.set('train', id ?? '')
  next.delete('seat')
  selected.forEach(seat => next.append('seat', seat))

  if (!train) return <Page title="Train unavailable" description="Choose a sample service to preview its coach layout."><Action to="/trains">See train results</Action></Page>
  return <Page title="Choose your seats" description={`${train.name} · HSR ${train.id} · Sample coach layout`}>
    <div className="split">
      <Card>
        <h2>Coach</h2>
        <div className="row wrap-row">{coaches.map(item => <Button key={item.id} type="button" tone={coachId === item.id ? 'primary' : 'secondary'} aria-pressed={coachId === item.id} onClick={() => setCoachId(item.id)}>{item.id}</Button>)}</div>
        <div className="seat-grid" aria-label={`Coach ${coachId} seats`}>
          {seatRows.flatMap(row => seatLetters.map(letter => {
            const label = `${row}${letter}`
            const key = `${coachId} ${label}`
            const booked = coach.occupied.includes(label)
            const active = selected.includes(key)
            const type = label === '1B' ? 'accessible' : letter === 'A' || letter === 'D' ? 'window' : 'aisle'
            return <button className={`seat ${active ? 'picked' : ''}`} key={label} disabled={booked || (!active && selected.length >= limit)} aria-pressed={active} aria-label={`${key}, ${type}${booked ? ', booked' : ''}`} onClick={() => setSelected(active ? selected.filter(item => item !== key) : [...selected, key])}>{label}{label === '1B' ? ' ♿' : ''}</button>
          }))}
        </div>
        <p className="muted">A and D are window seats. B and C are aisle seats. Struck-through seats are booked.</p>
      </Card>
      <Card><h2>Seat summary</h2><p aria-live="polite">{selected.length} of {limit} selected</p>
        <p>{selected.join(', ') || 'Select a seat from the coach layout.'}</p>
        {selected.length > 0 && <p><strong>{inr((train.fare + (params.get('class') === 'Business' ? 900 : 0)) * selected.length)}</strong> estimated fare</p>}
        {selected.length === limit && <Action to={`/booking?${next}`}>Review booking <ArrowRight size={16} /></Action>}
      </Card>
    </div>
  </Page>
}

export function Booking() {
  const [params] = useSearchParams()
  const [show, setShow] = useState(false)
  const train = trains.find(item => item.id === params.get('train')) ?? trains[0]
  const seats = params.getAll('seat')
  const fare = train.fare + (params.get('class') === 'Business' ? 900 : 0)
  return <Page title="Review booking" description="Preview the passenger details and fare summary for a sample journey.">
    <div className="split">
      <Card><h2>Passenger details</h2><form className="stack" onSubmit={event => { event.preventDefault(); setShow(true) }}>
        {(seats.length ? seats : ['Sample seat']).map((seat, index) => <Field key={`${seat}-${index}`} label={`Passenger ${index + 1} name`}><input required placeholder="Demo passenger" autoComplete="off" /></Field>)}
        <Button type="submit">Preview confirmation</Button>
      </form></Card>
      <Card><h2>Trip summary</h2><p>{stationName(params.get('from') ?? 'BKC')} → {stationName(params.get('to') ?? 'ADI')}</p><p>{train.name} · {params.get('date') ?? demoDate()}</p><p>Seats: {seats.join(', ') || 'C1 4A'}</p><strong>{inr(fare * Math.max(seats.length, 1))} estimated total</strong></Card>
    </div>
    {show && <Modal title="Confirmation preview" onClose={() => setShow(false)}><p>This screen previews the confirmation layout. Open the sample ticket to see the passenger view.</p><p><Action to="/ticket" tone="secondary">Open sample ticket</Action></p></Modal>}
  </Page>
}
