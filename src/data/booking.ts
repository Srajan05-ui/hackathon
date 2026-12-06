import { coaches, demoDate, seatLetters, seatRows, stationName, stations, trains } from '../mock'
import type { Journey } from './search'
import { isPreview, supabase } from './supabase'

export type Seat = {
  id: string; coach: string; label: string; row: number; column: number
  type: 'window' | 'aisle' | 'accessible'; available: boolean
}
export type SeatMap = {
  train_number: string; train_name: string; service_date: string
  departure_at: string; arrival_at: string; fare_paise: number; seats: Seat[]
}
type BookingReceipt = { id: string; reference: string; total_paise: number; status: 'confirmed' | 'cancelled' }
export type BookingSummary = BookingReceipt & {
  service_date: string; train_name: string; from_name: string; to_name: string; seats: string[]
  train_number?: string; departure_at?: string | null; arrival_at?: string | null; platform?: string | null
  gate?: string | null; from_code?: string; boarded_at?: string | null
}
type Passenger = { seat_id: string; name: string }

const demoHistoryKey = 'mahsr:sample-bookings'
type DemoBooking = BookingSummary & { run: string; from: string; to: string; seatIds: string[] }

export function demoHistory(): DemoBooking[] {
  return JSON.parse(sessionStorage.getItem(demoHistoryKey) ?? '[]') as DemoBooking[]
}

export function sampleSeatMap(run: string, journey: Journey): SeatMap {
  const train = trains.find(train => train.id === run)
  if (!train) throw new Error('Choose a train to view its seat map.')
  const selectedCoaches = journey.travelClass === 'Business'
    ? [{ id: 'C4', occupied: ['2A'] }] : coaches
  const from = stations.findIndex(station => station.code === journey.from)
  const to = stations.findIndex(station => station.code === journey.to)
  const reserved = new Set(demoHistory()
    .filter(booking => booking.status === 'confirmed' && booking.run === run && booking.service_date === journey.date)
    .filter(booking => {
      const start = stations.findIndex(station => station.code === booking.from)
      const end = stations.findIndex(station => station.code === booking.to)
      return (start < end) === (from < to)
        && Math.max(Math.min(start, end), Math.min(from, to)) < Math.min(Math.max(start, end), Math.max(from, to))
    })
    .flatMap(booking => booking.seatIds))
  return {
    train_number: `HSR ${train.id}`, train_name: train.name, service_date: journey.date,
    departure_at: `${journey.date}T${train.depart}:00+05:30`,
    arrival_at: `${journey.date}T${train.arrive}:00+05:30`,
    fare_paise: (train.fare + (journey.travelClass === 'Business' ? 900 : 0)) * 100,
    seats: selectedCoaches.flatMap(coach => seatRows.flatMap(row => seatLetters.map((letter, index): Seat => {
      const label = `${row}${letter}`
      const id = `${coach.id} ${label}`
      return {
        id, coach: coach.id, label, row, column: index + 1,
        type: label === '1B' ? 'accessible' : letter === 'A' || letter === 'D' ? 'window' : 'aisle',
        available: !coach.occupied.includes(label) && !reserved.has(id),
      }
    }))),
  }
}

function bookingClient() {
  if (!supabase) throw new Error('Booking is unavailable until Supabase is configured.')
  return supabase
}

export async function loadSeatMap(run: string, journey: Journey, signal: AbortSignal): Promise<SeatMap> {
  if (isPreview) return sampleSeatMap(run, journey)
  const result = await bookingClient().rpc('get_seat_map', {
    run_id: run, from_code: journey.from, to_code: journey.to, travel_class: journey.travelClass.toLowerCase(),
  }).abortSignal(signal)
  if (result.error) throw new Error('Could not load the seat map. Please retry.')
  if (!result.data || result.data.service_date !== journey.date) {
    throw new Error('This train does not serve the selected journey or date.')
  }
  return result.data as SeatMap
}

export class SeatConflict extends Error {
  constructor() { super('One or more selected seats are no longer available. Choose new seats to continue.') }
}

export async function submitBooking(run: string, journey: Journey, passengers: Passenger[], key: string): Promise<BookingReceipt> {
  if (isPreview) {
    const history = demoHistory()
    const existing = history.find(booking => booking.id === key)
    if (existing) return existing
    const map = sampleSeatMap(run, journey)
    const seatIds = passengers.map(passenger => passenger.seat_id)
    if (passengers.length !== journey.party || new Set(seatIds).size !== seatIds.length ||
      passengers.some(passenger => !passenger.name.trim() || passenger.name.trim().length > 100)) {
      throw new Error('Enter a passenger name for each selected seat.')
    }
    if (seatIds.some(id => !map.seats.some(seat => seat.available && seat.id === id))) throw new SeatConflict()
    const reservation: DemoBooking = {
      id: key, reference: `DEMO-${key.replaceAll('-', '').toUpperCase()}`, total_paise: map.fare_paise * passengers.length,
      status: 'confirmed', service_date: journey.date, train_name: map.train_name, train_number: map.train_number,
      departure_at: map.departure_at, arrival_at: map.arrival_at, platform: '1', gate: 'A', from_code: journey.from,
      from_name: stationName(journey.from), to_name: stationName(journey.to),
      seats: seatIds, run, from: journey.from, to: journey.to, seatIds,
    }
    sessionStorage.setItem(demoHistoryKey, JSON.stringify([reservation, ...history]))
    return reservation
  }

  const { data, error } = await bookingClient().rpc('create_booking', {
    run_id: run, from_code: journey.from, to_code: journey.to, travel_class: journey.travelClass.toLowerCase(),
    passengers, idempotency_key: key,
  })
  if (error?.code === '23505') throw new SeatConflict()
  if (error?.code === '22023') {
    throw new Error(error.message === 'Booking request already used'
      ? 'This checkout was already used with different details. Return to seat selection to start again.'
      : 'The passengers or seats do not match this journey. Check your details and try again.')
  }
  if (error || !data) throw new Error('Could not confirm this booking. Retry with the same passenger details.')
  return data as BookingReceipt
}

export async function loadBookings(signal: AbortSignal): Promise<BookingSummary[]> {
  if (isPreview) return demoHistory()
  const { data, error } = await bookingClient().rpc('booking_history').abortSignal(signal)
  if (error) throw new Error('Could not load booking history. Please retry.')
  return data as BookingSummary[]
}

export async function cancelBooking(id: string): Promise<void> {
  if (isPreview) {
    const history = demoHistory().map(booking => booking.id === id && !booking.boarded_at ? { ...booking, status: 'cancelled' } : booking)
    sessionStorage.setItem(demoHistoryKey, JSON.stringify(history))
    return
  }
  const { error } = await bookingClient().rpc('cancel_booking', { booking_id: id })
  if (error) throw new Error('Could not cancel this booking.')
}

export async function confirmBoarding(id: string): Promise<string> {
  if (isPreview) {
    const history = demoHistory()
    const booking = history.find(item => item.id === id && item.status === 'confirmed' && item.service_date >= demoDate())
    if (!booking) throw new Error('This booking is unavailable for boarding.')
    const timestamp = booking.boarded_at ?? new Date().toISOString()
    const updated = history.map(item => item.id === id ? { ...item, boarded_at: timestamp } : item)
    sessionStorage.setItem(demoHistoryKey, JSON.stringify(updated))
    return timestamp
  }
  const { data, error } = await bookingClient().rpc('confirm_boarding', { booking_id: id })
  if (error || typeof data !== 'string') throw new Error('Could not confirm boarding for this booking.')
  return data
}
