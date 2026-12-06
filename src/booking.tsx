import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowRight, CircleCheck, CreditCard } from 'lucide-react'
import { cancelBooking, loadBookings, loadSeatMap, SeatConflict, submitBooking, type BookingSummary, type SeatMap } from './data/booking'
import { parseJourney, type Journey } from './data/search'
import { isPreview } from './data/supabase'
import { demoDate, inr, stationName } from './mock'
import { Action, Button, Card, ErrorMessage, Field, Loading, Modal, Page } from './ui'

const currency = (paise: number) => inr(paise / 100)
const time = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const message = (reason: unknown) => reason instanceof Error ? reason.message : 'Please try again.'

function useQuote(run: string, query: string) {
  const [quote, setQuote] = useState<{ map: SeatMap; journey: Journey } | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!run) return
    const request = new AbortController()
    async function load() {
      try {
        const journey = parseJourney(new URLSearchParams(query))
        if (!isPreview && !uuid.test(run)) throw new Error('Choose a train from the search results.')
        const map = await loadSeatMap(run, journey, request.signal)
        if (!request.signal.aborted) setQuote({ map, journey })
      } catch (reason) {
        if (!request.signal.aborted) setError(message(reason))
      }
    }
    void load()
    return () => request.abort()
  }, [run, query, attempt])

  const retry = () => {
    setQuote(null)
    setError('')
    setAttempt(value => value + 1)
  }
  return { quote, error, retry }
}

export function Seats() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  return <ChooseSeats key={`${id}?${params}`} run={id} query={params.toString()} />
}

function ChooseSeats({ run, query }: { run: string; query: string }) {
  const { quote, error, retry } = useQuote(run, query)
  const [coachId, setCoachId] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const navigate = useNavigate()
  const seats = quote?.map.seats ?? []
  const coaches = Array.from(new Set(seats.map(seat => seat.coach)))
  const currentCoach = coaches.includes(coachId) ? coachId : coaches[0]
  const layout = seats.filter(seat => seat.coach === currentCoach)
  const currentSelection = selected.filter(id => seats.some(seat => seat.id === id && seat.available))
  const columns = Math.max(1, ...layout.map(seat => seat.column))
  const aisleAfter = Math.floor(columns / 2)
  const description = quote
    ? `${quote.map.train_number} · ${quote.map.train_name} · ${quote.journey.travelClass}`
    : 'Select seats for the simulated journey.'

  function review() {
    const next = new URLSearchParams(query)
    next.set('train', run)
    next.set('checkout', crypto.randomUUID())
    next.delete('seat')
    currentSelection.forEach(seat => next.append('seat', seat))
    navigate(`/booking?${next}`)
  }

  return <Page title="Choose your seats" description={description}>
    {error ? <><ErrorMessage>{error}</ErrorMessage><Button type="button" onClick={retry}>Retry seat map</Button></> :
      !quote ? <Loading /> : !layout.length ? <p>No coaches are available in this class.</p> : <div className="split">
        <Card>
          <h2>Coach</h2>
          <div className="row wrap-row">{coaches.map(coach => <Button key={coach} type="button" tone={currentCoach === coach ? 'primary' : 'secondary'} aria-pressed={currentCoach === coach} onClick={() => setCoachId(coach)}>{coach}</Button>)}</div>
          <div className="seat-grid" aria-label={`Coach ${currentCoach} seats`} style={{
            gridTemplateColumns: columns === 1 ? 'minmax(0, 1fr)' :
              `repeat(${aisleAfter}, minmax(0, 1fr)) 12px repeat(${columns - aisleAfter}, minmax(0, 1fr))`,
          }}>
            {layout.map(seat => {
              const active = currentSelection.includes(seat.id)
              return <button type="button" className={`seat ${active ? 'picked' : ''}`} key={seat.id}
                style={{ gridRow: seat.row, gridColumn: seat.column + (aisleAfter > 0 && seat.column > aisleAfter ? 1 : 0) }}
                disabled={!seat.available || (!active && currentSelection.length >= quote.journey.party)}
                aria-pressed={active} aria-label={`${seat.coach} ${seat.label}, ${seat.type}${seat.available ? '' : ', booked'}`}
                onClick={() => setSelected(active ? currentSelection.filter(id => id !== seat.id) : [...currentSelection, seat.id])}>
                {seat.label}{seat.type === 'accessible' ? ' ♿' : ''}
              </button>
            })}
          </div>
          <p className="muted">Pale blue: available · Solid blue: selected · Struck through: booked · ♿ Accessible</p>
          <p className="muted">Outer columns are window seats. Inner columns are aisle seats.</p>
        </Card>
        <Card><h2>Seat summary</h2>
          <p aria-live="polite">{currentSelection.length} of {quote.journey.party} selected</p>
          <p>{seats.filter(seat => currentSelection.includes(seat.id)).map(seat => `${seat.coach} ${seat.label}`).join(', ') || 'Select a seat from the coach layout.'}</p>
          <p><strong>{currency(quote.map.fare_paise)}</strong> per passenger</p>
          {currentSelection.length > 0 && <p><strong>{currency(quote.map.fare_paise * currentSelection.length)}</strong> estimated total</p>}
          {currentSelection.length === quote.journey.party && <Button type="button" onClick={review}>Review booking <ArrowRight size={16} /></Button>}
        </Card>
      </div>}
    <div className="section-gap"><Action to={`/trains?${query}`} tone="light">Back to train results</Action></div>
  </Page>
}

export function Booking() {
  const [params] = useSearchParams()
  return <Checkout key={params.toString()} query={params.toString()} />
}

function Checkout({ query }: { query: string }) {
  const params = new URLSearchParams(query)
  const selectedIds = params.getAll('seat')
  const run = params.get('train') ?? ''
  const key = params.get('checkout') ?? ''
  const { quote, error, retry } = useQuote(run, query)
  const [busy, setBusy] = useState(false)
  const [sendError, setSendError] = useState('')
  const [conflict, setConflict] = useState(false)
  const [receipt, setReceipt] = useState<Awaited<ReturnType<typeof submitBooking>> | null>(null)
  const selected = quote?.map.seats.filter(seat => selectedIds.includes(seat.id)) ?? []
  const validSelection = quote && selected.length === quote.journey.party && selectedIds.length === selected.length && uuid.test(key)
  const back = run ? `/seats/${encodeURIComponent(run)}?${params}` : '/plan'

  async function pay(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!quote || !validSelection || busy || conflict) return
    const fields = new FormData(event.currentTarget)
    const passengers = selected.map(seat => ({ seat_id: seat.id, name: String(fields.get(seat.id) ?? '').trim() }))
    if (passengers.some(passenger => !passenger.name)) {
      setSendError('Enter a passenger name for each seat.')
      return
    }
    setSendError('')
    setBusy(true)
    try {
      setReceipt(await submitBooking(run, quote.journey, passengers, key))
    } catch (reason) {
      setSendError(message(reason))
      setConflict(reason instanceof SeatConflict)
    } finally {
      setBusy(false)
    }
  }

  return <Page title="Review booking" description="Check your journey details, then complete the simulated payment.">
    {receipt ? <Card>
      <div className="row"><CircleCheck size={22} /><h2>{receipt.status === 'confirmed' ? 'Booking confirmed' : 'Booking cancelled'}</h2></div>
      <p>Booking reference <strong>{receipt.reference}</strong></p>
      <p>{currency(receipt.total_paise)} · Simulated payment</p>
      <div className="row wrap-row">
        {receipt.status === 'confirmed' && <Action to={`/ticket?booking=${receipt.id}`}>View digital ticket</Action>}
        <Action to="/bookings" tone="secondary">View booking history</Action>
      </div>
    </Card> : !run ? <Card><p>Choose a train and seats to begin.</p><Action to="/plan">Plan a journey</Action></Card> :
      error ? <><ErrorMessage>{error}</ErrorMessage><Button type="button" onClick={retry}>Retry booking details</Button></> :
        !quote ? <Loading /> : !validSelection ? <ErrorMessage>Return to the seat map and choose one seat per passenger.</ErrorMessage> :
          <div className="split">
            <Card><h2>Passenger details</h2>
              <form className="stack" onSubmit={pay}>
                {selected.map((seat, index) => <Field key={seat.id} label={`Passenger ${index + 1} name · ${seat.coach} ${seat.label}`}><input name={seat.id} required maxLength={100} placeholder={isPreview ? 'Demo passenger' : undefined} autoComplete="off" /></Field>)}
                <p>Simulated payment uses no card or bank details.</p>
                <Button type="submit" disabled={busy || conflict}><CreditCard size={18} /> {busy ? 'Confirming…' : 'Simulate payment and book'}</Button>
              </form>
              {sendError && <ErrorMessage>{sendError}</ErrorMessage>}
            </Card>
            <Card>
              <h2>Trip and fare summary</h2>
              <p>{stationName(quote.journey.from)} → {stationName(quote.journey.to)}</p>
              <p>{quote.map.train_number} · {quote.journey.travelClass} · {quote.map.service_date}</p>
              <p>{time.format(new Date(quote.map.departure_at))} → {time.format(new Date(quote.map.arrival_at))} IST</p>
              <p>Seats: {selected.map(seat => `${seat.coach} ${seat.label}`).join(', ')}</p>
              <p>{selected.length} × {currency(quote.map.fare_paise)} per passenger</p>
              <strong>Total · {currency(quote.map.fare_paise * selected.length)}</strong>
            </Card>
          </div>}
    {!receipt && run && <div className="section-gap"><Action to={back} tone="light">Back to seat selection</Action></div>}
  </Page>
}

export function BookingHistory() {
  const [bookings, setBookings] = useState<BookingSummary[] | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [toCancel, setToCancel] = useState<BookingSummary | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const request = new AbortController()
    void loadBookings(request.signal).then(records => {
      if (!request.signal.aborted) setBookings(records)
    }).catch(reason => {
      if (!request.signal.aborted) setError(message(reason))
    })
    return () => request.abort()
  }, [attempt])

  async function cancel() {
    if (!toCancel || busy) return
    setBusy(true)
    setError('')
    try {
      await cancelBooking(toCancel.id)
      setToCancel(null)
      setAttempt(value => value + 1)
    } catch (reason) {
      setToCancel(null)
      setError(message(reason))
    } finally {
      setBusy(false)
    }
  }

  return <Page title="Booking history" description={isPreview ? 'Sample bookings are available in this browser tab.' : 'Review or cancel your simulated reservations.'}>
    {error && <><ErrorMessage>{error}</ErrorMessage><Button type="button" onClick={() => { setError(''); setAttempt(value => value + 1) }}>Reload bookings</Button></>}
    {!bookings && !error && <Loading />}
    {bookings?.length === 0 && <Card><p>You have no bookings yet.</p><Action to="/plan">Plan a journey</Action></Card>}
    <div className="stack">{bookings?.map(booking => <Card key={booking.id}>
      <div className="row between wrap-row"><h2>{booking.from_name} → {booking.to_name}</h2><span className="tag">{booking.status === 'cancelled' ? 'Cancelled' : booking.boarded_at ? 'Boarded' : 'Confirmed'}</span></div>
      <p>{booking.train_name} · {booking.service_date} · {booking.seats.join(', ')}</p>
      <p>{booking.reference} · {currency(booking.total_paise)} simulated total</p>
      <div className="row wrap-row"><Action to={`/ticket?booking=${booking.id}`} tone="light">View digital ticket</Action>
      {booking.status === 'confirmed' && <Action to={`/boarding?booking=${booking.id}`} tone="light">Boarding assistance</Action>}
      {booking.status === 'confirmed' && !booking.boarded_at && booking.service_date >= demoDate() && <Button type="button" tone="secondary" onClick={() => setToCancel(booking)}>Cancel booking</Button>}</div>
    </Card>)}</div>
    {toCancel && <Modal title="Cancel this booking?" onClose={() => { if (!busy) setToCancel(null) }}>
      <p>This releases the seats for {toCancel.reference}.</p>
      <Button type="button" tone="secondary" disabled={busy} onClick={() => void cancel()}>{busy ? 'Cancelling…' : 'Confirm cancellation'}</Button>
    </Modal>}
  </Page>
}
