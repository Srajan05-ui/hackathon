import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeftRight, ArrowRight, Clock3, MapPin, Navigation, Search, Ticket, TrainFront } from 'lucide-react'
import { demoDate, inr, stationName, stations } from './mock'
import { lastSearchDate, loadStations, parseJourney, searchRuns, type SearchResult, type Station } from './data/search'
import { isPreview } from './data/supabase'
import { Action, Button, Card, ErrorMessage, Field, Loading, Page } from './ui'

function JourneyForm() {
  const [query] = useSearchParams()
  const [from, setFrom] = useState(query.get('from') ?? 'BKC')
  const [to, setTo] = useState(query.get('to') ?? 'ADI')
  const [error, setError] = useState('')
  const [availableStations, setStations] = useState<Station[]>(isPreview ? stations : [])
  const [stationError, setStationError] = useState('')
  const [stationRetry, setStationRetry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    void loadStations(controller.signal).then(rows => {
      if (!controller.signal.aborted) setStations(rows)
    }).catch((reason: Error) => {
      if (!controller.signal.aborted) setStationError(reason.message)
    })
    return () => controller.abort()
  }, [stationRetry])
  const navigate = useNavigate()

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const params = new URLSearchParams({ from, to, date: String(data.get('date')), party: String(data.get('party')), class: String(data.get('class')) })
    try {
      parseJourney(params)
      navigate(`/trains?${params}`)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Check your journey details.')
    }
  }

  return <Card className="trip-card">
    <h2><TrainFront size={22} aria-hidden="true" /> Find your train</h2>
    {stationError && <><ErrorMessage>{stationError}</ErrorMessage><Button type="button" onClick={() => { setStationError(''); setStationRetry(retries => retries + 1) }}>Retry station list</Button></>}
    {!stationError && !availableStations.length && <Loading />}
    {availableStations.length > 0 && <form onSubmit={search}>
      <div className="trip-grid">
        <Field label="From"><select value={from} onChange={event => { setFrom(event.target.value); setError('') }}>{availableStations.map(station => <option key={station.code} value={station.code}>{station.name}</option>)}</select></Field>
        <button type="button" className="icon-button swap" aria-label="Swap stations" onClick={() => { setFrom(to); setTo(from); setError('') }}><ArrowLeftRight size={19} /></button>
        <Field label="To"><select value={to} onChange={event => { setTo(event.target.value); setError('') }}>{availableStations.map(station => <option key={station.code} value={station.code}>{station.name}</option>)}</select></Field>
        <Field label="Journey date"><input type="date" name="date" required min={demoDate()} max={lastSearchDate()} defaultValue={query.get('date') ?? demoDate()} /></Field>
        <Field label="Passengers"><select name="party" defaultValue={query.get('party') ?? '1'}>{[1, 2, 3, 4, 5, 6].map(count => <option key={count} value={count}>{count} {count === 1 ? 'adult' : 'adults'}</option>)}</select></Field>
        <Field label="Travel class"><select name="class" defaultValue={query.get('class') ?? 'Standard'}><option>Standard</option><option>Business</option></select></Field>
        <Button type="submit" className="trip-submit"><Search size={20} aria-hidden="true" /> Search trains</Button>
      </div>
      {error && <ErrorMessage>{error}</ErrorMessage>}
    </form>}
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
        <h1>Book your<br /> high-speed train</h1>
        <p>Search trains, compare fares and choose your seat for a trip between Mumbai and Ahmedabad.</p>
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
  return <JourneyResults key={params.toString()} query={params.toString()} />
}

function JourneyResults({ query }: { query: string }) {
  const [sort, setSort] = useState('departure')
  const [filter, setFilter] = useState('all')
  const [results, setResults] = useState<SearchResult[] | null>(null)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const params = new URLSearchParams(query)
  const from = params.get('from') ?? 'BKC'
  const to = params.get('to') ?? 'ADI'
  const travelClass = params.get('class') ?? 'Standard'

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const rows = await searchRuns(parseJourney(new URLSearchParams(query)), controller.signal)
        if (!controller.signal.aborted) setResults(rows)
      } catch (reason) {
        if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Train search is unavailable.')
      }
    }
    void load()
    return () => controller.abort()
  }, [query, retry])

  const visible = (results ?? []).filter(train => filter === 'all' || (filter === 'morning' ? train.depart < '12:00' : train.depart >= '12:00'))
    .sort((left, right) => sort === 'fare' ? left.fare - right.fare :
      sort === 'duration' ? left.minutes - right.minutes : left.depart.localeCompare(right.depart))

  return <Page title="Train results" description={`${stationName(from)} → ${stationName(to)} · ${params.get('date') ?? demoDate()} · Simulated schedules and fares`}>
    <div className="tools-row"><Field label="Sort by"><select value={sort} onChange={event => setSort(event.target.value)}><option value="departure">Departure</option><option value="fare">Lowest fare</option><option value="duration">Shortest journey</option></select></Field>
      <Field label="Departure"><select value={filter} onChange={event => setFilter(event.target.value)}><option value="all">Any time</option><option value="morning">Before noon</option><option value="later">Noon or later</option></select></Field>
      <Action tone="secondary" to={`/plan?${params}`}>Edit journey</Action>
    </div>
    {error ? <><ErrorMessage>{error}</ErrorMessage><Button type="button" onClick={() => { setError(''); setRetry(value => value + 1) }}>Retry search</Button></> : !results ? <Loading /> : <>
      <p role="status">{visible.length === 0 ? 'No trains match this journey and filters.' : `${visible.length} simulated trains`}</p>
      <div className="stack">{visible.map(train => <Card key={train.id} className="train-result">
        <div><span className="tag">{train.number}</span><h2>{train.name}</h2><p>{travelClass} · {train.seats} sample seats</p></div>
        <div><strong>{train.depart} → {train.arrive}</strong><p><Clock3 size={15} /> {Math.floor(train.minutes / 60)}h {train.minutes % 60}m · {train.stops.length ? train.stops.join(', ') : 'Direct'}</p></div>
        <div><strong>{inr(train.fare)}</strong><p>Estimated per passenger</p>
          <Action to={`/seats/${train.id}?${params}`}>{isPreview ? 'Choose seats' : 'Select train'} <ArrowRight size={16} /></Action>
          {!isPreview && <Action to={`/track?run=${train.id}&to=${to}`} tone="light">Track train</Action>}
        </div>
      </Card>)}</div>
    </>}
  </Page>
}
