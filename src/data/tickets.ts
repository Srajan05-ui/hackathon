import { demoDate, trains } from '../mock'
import { demoHistory } from './booking'
import { isPreview, supabase } from './supabase'

export type DigitalTicket = {
  token: string; passenger_name: string; reference: string; train_number: string; train_name: string
  from_name: string; to_name: string; service_date: string; departure_at: string | null
  arrival_at: string | null; platform: string | null; coach: string; seat: string
  status: 'confirmed' | 'cancelled'
}

const sampleToken = (id: string, index: number) => `demo-${id}-${index}`
const bookingIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function loadTickets(bookingId: string | null, signal: AbortSignal): Promise<DigitalTicket[]> {
  if (bookingId && !bookingIdPattern.test(bookingId)) return []
  if (isPreview) {
    const bookings = demoHistory()
    const booking = bookingId ? bookings.find(item => item.id === bookingId) : bookings[0]
    if (!booking) return []
    return booking.seats.map((label, index) => {
      const [coach, seat] = label.split(' ')
      const train = trains.find(item => item.id === booking.run)
      return {
        token: sampleToken(booking.id, index), passenger_name: `Demo passenger ${index + 1}`,
        reference: booking.reference, train_name: booking.train_name, train_number: booking.train_number ?? `HSR ${booking.run}`,
        from_name: booking.from_name, to_name: booking.to_name, service_date: booking.service_date,
        departure_at: booking.departure_at ?? (train ? `${booking.service_date}T${train.depart}:00+05:30` : null),
        arrival_at: booking.arrival_at ?? (train ? `${booking.service_date}T${train.arrive}:00+05:30` : null),
        platform: booking.platform ?? '1', coach, seat, status: booking.status,
      }
    })
  }
  if (!supabase) throw new Error('Ticket service is unavailable until Supabase is configured.')
  const result = await supabase.rpc('booking_tickets', { requested_booking: bookingId }).abortSignal(signal)
  if (result.error) throw new Error('Could not load your ticket.')
  return result.data as DigitalTicket[]
}

export async function verifyTicket(token: string, signal: AbortSignal) {
  if (isPreview) return demoHistory().some(booking => booking.status === 'confirmed'
    && booking.service_date >= demoDate() && booking.seats.some((_, index) => sampleToken(booking.id, index) === token))
  if (!supabase) throw new Error('Ticket verification is unavailable until Supabase is configured.')
  const result = await supabase.rpc('verify_ticket', { token }, { get: false }).abortSignal(signal)
  if (result.error) throw new Error('Could not verify this ticket. Please try again.')
  return result.data === true
}
