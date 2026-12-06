import { useEffect, useState } from 'react'
import { MapPin, MessageCircle, TrainFront } from 'lucide-react'
import { demoDate } from './mock'
import { loadBookings, type BookingSummary } from './data/booking'
import { trainTime, useTracking } from './data/tracking'
import { Notifications } from './notifications'
import { isPreview } from './data/supabase'
import { Action, Card, ErrorMessage, Loading, Page } from './ui'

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
        <div className="stack section-gap">{journeys.map(booking => <JourneyCard key={booking.id} booking={booking} />)}</div>}
    </section>
    <Notifications />
    <div className="three-grid section-gap">
      <Card><TrainFront /><h3>Train status</h3><p>See arrival estimates and station progress.</p><Action to="/track" tone="light">Track train</Action></Card>
      <Card><MapPin /><h3>Station guide</h3><p>Find the boarding gate and station facilities.</p><Action to="/station" tone="light">Explore station</Action><Action to="/map" tone="light">Corridor map</Action></Card>
      <Card><MessageCircle /><h3>Passenger services</h3><p>Ask a travel question.</p><Action to="/assistant" tone="light">Assistant</Action></Card>
    </div>
  </Page>
}

function JourneyCard({ booking }: { booking: BookingSummary }) {
  const live = useTracking(booking.status === 'confirmed' && booking.service_date === demoDate() ? booking.run_id : undefined)?.snapshot
  const origin = live?.stops.find(stop => stop.code === booking.from_code)
  const destination = live?.stops.find(stop => stop.code === booking.to_code)
  return <Card>
    <div className="row between wrap-row"><h3>{booking.from_name} → {booking.to_name}</h3><span className="tag">{booking.status === 'cancelled' ? 'Cancelled' : booking.boarded_at ? 'Boarded' : 'Confirmed'}</span></div>
    <p>{booking.train_number} · {booking.train_name} · {booking.service_date}</p>
    {booking.departure_at && <p>Departure {dashboardTime.format(new Date(booking.departure_at))} IST{booking.arrival_at ? ` · Scheduled arrival ${dashboardTime.format(new Date(booking.arrival_at))} IST` : ''}</p>}
    {destination?.arrival && <p>Simulated arrival estimate {trainTime(destination.arrival)}{live?.delay_minutes ? ` · ${live.delay_minutes} min delay` : ''}</p>}
    <p>Platform {origin?.platform ?? booking.platform ?? 'not assigned'}{origin?.gate && ` · Gate ${origin.gate}`} · {booking.seats.join(', ')}</p>
    <p>{booking.reference}</p>
    <div className="row wrap-row">
      <Action to={`/ticket?booking=${booking.id}`} tone="secondary">View digital ticket</Action>
      {booking.run_id && <Action to={`/track?run=${booking.run_id}&to=${booking.to_code ?? ''}`} tone="light">Track this train</Action>}
      {booking.status === 'confirmed' && <Action to={`/boarding?booking=${booking.id}`} tone="secondary">Boarding assistance</Action>}
    </div>
  </Card>
}

export default function Services({ page }: { page: string }) {
  switch (page) {
    case 'dashboard': return <Dashboard />
    default: return <ErrorMessage>Service unavailable.</ErrorMessage>
  }
}
