import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SpeakButton } from './voice'
import { useSearchParams } from 'react-router-dom'
import { Clock3, MapPin, Ticket } from 'lucide-react'
import { confirmBoarding, loadBookings, type BookingSummary } from './data/booking'
import { Notifications } from './notifications'
import { useTracking } from './data/tracking'
import { coachDestination, coachPosition } from './data/station-routing'
import { demoDate, stations } from './mock'
import { Action, Button, Card, ErrorMessage, Loading, Modal, Page } from './ui'

const clockFormat = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})
const boardingWindowMs = 20 * 60 * 1000

function remaining(milliseconds: number) {
  const totalMinutes = Math.ceil(milliseconds / 60_000)
  const days = Math.floor(totalMinutes / 1440)
  const hours = Math.floor(totalMinutes / 60) % 24
  const minutes = totalMinutes % 60
  return [days ? `${days}d` : '', hours ? `${hours}h` : '', minutes ? `${minutes}m` : ''].filter(Boolean).join(' ') || 'Under 1 minute'
}

export function Boarding() {
  const [params] = useSearchParams()
  const id = params.get('booking')
  return <BoardingDetails key={id ?? ''} id={id} />
}

function BoardingDetails({ id }: { id: string | null }) {
  const [booking, setBooking] = useState<BookingSummary | null | undefined>(undefined)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [showConfirmation, setShowConfirmation] = useState(false)
  const [now, setNow] = useState(Date.now)
  const live = useTracking(booking?.run_id)?.snapshot
  const origin = live?.stops.find(stop => stop.code === booking?.from_code)
  const effectiveBooking = booking && origin ? {
    ...booking, departure_at: origin.departure ?? booking.departure_at,
    platform: origin.platform ?? booking.platform, gate: origin.gate ?? booking.gate,
  } : booking
  useEffect(() => {
    if (!id) return
    const request = new AbortController()
    void loadBookings(request.signal).then(rows => {
      if (!request.signal.aborted) setBooking(rows.find(item => item.id === id) ?? null)
    }).catch((reason: Error) => {
      if (!request.signal.aborted) setError(reason.message)
    })
    return () => request.abort()
  }, [id])
  useEffect(() => {
    if (!booking?.departure_at || booking.boarded_at || booking.status !== 'confirmed') return
    const interval = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(interval)
  }, [booking?.departure_at, booking?.boarded_at, booking?.status])

  async function confirm() {
    if (!booking || busy) return
    setBusy(true)
    setError('')
    try {
      const timestamp = await confirmBoarding(booking.id)
      setBooking({ ...booking, boarded_at: timestamp })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not confirm boarding.')
    } finally {
      setShowConfirmation(false)
      setBusy(false)
    }
  }

  return <Page title="Boarding assistance" description="Scheduled guidance for your simulated journey.">
    {error && <ErrorMessage>{error}</ErrorMessage>}
    {!id || booking === null ? <Card><p>Open boarding assistance from a booking in My journey.</p><Action to="/dashboard">My journey</Action></Card>
      : booking === undefined ? !error && <Loading />
        : <BoardingSummary booking={effectiveBooking ?? booking} now={now} onConfirm={() => setShowConfirmation(true)} />}
    {booking && <Notifications bookingId={booking.id} />}
    {showConfirmation && <Modal title="Confirm demo boarding?" onClose={() => { if (!busy) setShowConfirmation(false) }}>
      <p>This marks your simulated reservation as boarded.</p>
      <Button type="button" disabled={busy} onClick={() => void confirm()}>{busy ? 'Confirming…' : 'Confirm boarding'}</Button>
    </Modal>}
  </Page>
}

function BoardingSummary({ booking, now, onConfirm }: { booking: BookingSummary; now: number; onConfirm: () => void }) {
  const { t } = useTranslation()
  const instructions = [
    t('Enter the station and proceed through security.'),
    t('Keep your digital ticket ready at the boarding gate.'),
    t('Follow the platform signs to your coach position and find your assigned seat.'),
  ]
  const departure = booking.departure_at ? Date.parse(booking.departure_at) : NaN
  const opening = departure - boardingWindowMs
  const cancelled = booking.status === 'cancelled'
  const status = cancelled ? 'Cancelled' : booking.boarded_at ? 'Boarded'
    : !Number.isFinite(departure) ? 'Boarding time pending'
      : now >= departure ? 'Scheduled departure passed' : now >= opening ? 'Boarding open' : 'Boarding not started'
  const countdown = !cancelled && !booking.boarded_at && Number.isFinite(departure) && now < departure
    ? now < opening ? `Boarding opens in ${remaining(opening - now)}` : `Departure in ${remaining(departure - now)}`
    : null
  const coach = booking.seats[0]?.split(' ')[0]
  const code = booking.from_code ?? stations.find(station => station.name === booking.from_name)?.code ?? 'BKC'
  const mappedDestination = coachDestination(booking.platform, coach)
  const mapParams = new URLSearchParams({ station: code })
  if (booking.platform) mapParams.set('platform', booking.platform)
  if (coach) mapParams.set('coach', coach)

  return <div className="split">
    <Card>
      <span className="tag" role="status">{status}</span>
      <h2>{booking.from_name} → {booking.to_name}</h2>
      <p>{booking.train_number ?? booking.train_name} · {booking.service_date}</p>
      {Number.isFinite(departure) && <p>Expected departure {clockFormat.format(departure)} IST</p>}
      {countdown && <p className="row"><Clock3 size={17} /> <strong>{countdown}</strong></p>}
      <p>Booking reference {booking.reference}</p>
      <p><strong>Platform {booking.platform ?? 'not assigned'} · Gate {booking.gate ?? 'not assigned'}</strong></p>
      <ul>{booking.seats.map(label => {
        const [seatCoach, seat] = label.split(' ')
        const position = coachPosition(seatCoach)
        return <li key={label}>Coach {seatCoach} · {position === 'center' ? 'middle' : position} section · Seat {seat}</li>
      })}</ul>
    </Card>
    <Card>
      <h2>{t("Boarding instructions")}</h2>
      {cancelled ? <p>This booking has been cancelled.</p> : <>
        <ol className="station-steps">
          {instructions.map(instruction => <li key={instruction}>{instruction}</li>)}
        </ol>
        <div className="row wrap-row">
          <SpeakButton text={instructions.join(' ')} label="Read boarding instructions" />
          <Action to={`/station?${mapParams}`} tone="secondary"><MapPin size={17} /> {mappedDestination ? 'Directions to coach' : 'Open station guide'}</Action>
          <Action to={`/ticket?booking=${booking.id}`} tone="secondary"><Ticket size={17} /> Digital ticket</Action>
        </div>
        {!booking.boarded_at && booking.service_date >= demoDate() &&
          <div className="section-gap"><Button type="button" onClick={onConfirm}>Demo boarding confirmation</Button></div>}
      </>}
    </Card>
  </div>
}
