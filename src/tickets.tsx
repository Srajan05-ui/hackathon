import { useEffect, useState } from 'react'
import { useHref, useLocation, useSearchParams } from 'react-router-dom'
import { Download, Printer } from 'lucide-react'
import { toDataURL } from 'qrcode'
import { loadTickets, verifyTicket, type DigitalTicket } from './data/tickets'
import { isPreview } from './data/supabase'
import { Action, Button, Card, ErrorMessage, Field, Loading, Page } from './ui'

const formatTime = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const displayTime = (value: string | null) => value ? `${formatTime.format(new Date(value))} IST` : 'Not scheduled'

function ticketFields(ticket: DigitalTicket) {
  return [
    ['Reference', ticket.reference], ['Passenger', ticket.passenger_name],
    ['Train', `${ticket.train_number} · ${ticket.train_name}`],
    ['From', ticket.from_name], ['To', ticket.to_name], ['Journey date', ticket.service_date],
    ['Departure', displayTime(ticket.departure_at)], ['Arrival', displayTime(ticket.arrival_at)],
    ['Platform', ticket.platform ?? 'Not assigned'], ['Coach', ticket.coach], ['Seat', ticket.seat],
    ['Booking status', ticket.status === 'confirmed' ? 'Confirmed' : 'Cancelled'],
  ]
}

function downloadTicket(ticket: DigitalTicket, qr: string) {
  const doc = document.implementation.createHTMLDocument('MAHSR Connect ticket')
  const charset = doc.createElement('meta')
  charset.setAttribute('charset', 'utf-8')
  doc.head.prepend(charset)
  const title = doc.createElement('h1')
  title.textContent = 'MAHSR Connect · Simulated ticket'
  const details = doc.createElement('dl')
  for (const [label, value] of ticketFields(ticket)) {
    const term = doc.createElement('dt')
    term.textContent = label
    const description = doc.createElement('dd')
    description.textContent = value
    details.append(term, description)
  }
  const image = doc.createElement('img')
  image.src = qr
  image.alt = 'Ticket verification QR code'
  image.width = 220
  image.height = 220
  const note = doc.createElement('p')
  note.textContent = isPreview ? 'Sample ticket. Verification requires the original demo browser tab.' : 'Scan the QR code to verify the current booking status.'
  doc.documentElement.lang = 'en'
  doc.body.append(title, details, image, note)
  const url = URL.createObjectURL(new Blob(['<!doctype html>', doc.documentElement.outerHTML], { type: 'text/html;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `mahsr-ticket-${ticket.reference}-${ticket.coach}-${ticket.seat}.html`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function TicketCard({ ticket }: { ticket: DigitalTicket }) {
  const verifier = useHref('/verify-ticket')
  const [qr, setQr] = useState('')
  const [error, setError] = useState('')
  const verificationPath = `/verify-ticket${verifier.startsWith('#') ? '?token=' : '#'}${encodeURIComponent(ticket.token)}`
  const verificationHref = useHref(verificationPath)
  const verificationUrl = new URL(verificationHref, window.location.href).toString()

  useEffect(() => {
    let active = true
    void toDataURL(verificationUrl, { errorCorrectionLevel: 'M', width: 256 }).then(result => {
      if (active) setQr(result)
    }).catch(() => {
      if (active) setError('Could not generate the ticket QR code.')
    })
    return () => { active = false }
  }, [verificationUrl])

  return <Card className="ticket-card">
    <h2>{ticket.from_name} → {ticket.to_name}</h2>
    <div className="ticket-info">
      <dl>{ticketFields(ticket).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <div className="qr-placeholder">{qr ? <img src={qr} alt="Ticket verification QR code" width={200} height={200} /> :
        error ? <ErrorMessage>{error}</ErrorMessage> : <Loading />}</div>
    </div>
    <div className="row wrap-row ticket-actions">
      <Button type="button" tone="secondary" disabled={!qr} onClick={() => downloadTicket(ticket, qr)}><Download size={17} /> Download ticket</Button>
      <Button type="button" tone="secondary" disabled={!qr} onClick={() => window.print()}><Printer size={17} /> Print ticket</Button>
      <Action to={verificationPath} tone="light">Verify ticket</Action>
    </div>
  </Card>
}

export function TicketPage() {
  const [params] = useSearchParams()
  return <TicketList key={params.get('booking') ?? ''} bookingId={params.get('booking')} />
}

function TicketList({ bookingId }: { bookingId: string | null }) {
  const [tickets, setTickets] = useState<DigitalTicket[] | null>(null)
  const [index, setIndex] = useState(0)
  const [error, setError] = useState('')
  useEffect(() => {
    const request = new AbortController()
    void loadTickets(bookingId, request.signal).then(rows => {
      if (!request.signal.aborted) setTickets(rows)
    }).catch((reason: Error) => {
      if (!request.signal.aborted) setError(reason.message)
    })
    return () => request.abort()
  }, [bookingId])
  return <Page title="Digital ticket" description={isPreview ? 'Sample ticket. Verify it in the same demo browser tab.' : 'View, download or print your ticket for this simulated journey.'}>
    {error ? <ErrorMessage>{error}</ErrorMessage> : !tickets ? <Loading /> : tickets.length === 0 ?
      <Card><p>No ticket is available for this booking.</p><Action to="/bookings">Open booking history</Action></Card> : <>
        {tickets.length > 1 && <div className="ticket-selector"><Field label="Passenger ticket">
          <select value={index} onChange={event => setIndex(Number(event.target.value))}>{tickets.map((ticket, item) => <option key={ticket.token} value={item}>{ticket.passenger_name} · {ticket.coach} {ticket.seat}</option>)}</select>
        </Field></div>}
        <TicketCard key={tickets[index].token} ticket={tickets[index]} />
      </>}
  </Page>
}

export function VerifyTicketPage() {
  const [params] = useSearchParams()
  const { hash } = useLocation()
  const token = params.get('token') ?? hash.slice(1)
  return <Verification key={token} token={token} />
}

function Verification({ token }: { token: string }) {
  const [result, setResult] = useState<boolean | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!token) return
    const request = new AbortController()
    void verifyTicket(token, request.signal).then(valid => {
      if (!request.signal.aborted) setResult(valid)
    }).catch((reason: Error) => {
      if (!request.signal.aborted) setError(reason.message)
    })
    return () => request.abort()
  }, [token])
  return <Page title="Ticket verification" description="Check the current status of a simulated travel ticket.">
    <Card>{error ? <ErrorMessage>{error}</ErrorMessage> : !token ? <p>Open a ticket verification link to check its status.</p> :
      result === null ? <Loading /> : <div role="status"><h2>{result ? 'Ticket verified' : 'Ticket not valid'}</h2>
        {isPreview && <p>Sample verification uses bookings from this browser tab.</p>}
      </div>}</Card>
  </Page>
}
