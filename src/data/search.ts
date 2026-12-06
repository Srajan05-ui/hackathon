import { demoDate, stations, trains } from '../mock'
import { sampleSeatMap } from './booking'
import { isPreview, supabase } from './supabase'

export type Station = { code: string; name: string; region: string }
export type Journey = { from: string; to: string; date: string; party: number; travelClass: 'Standard' | 'Business' }
export type SearchResult = {
  id: string; number: string; name: string; depart: string; arrive: string
  minutes: number; fare: number; seats: number; stops: string[]
}

export function lastSearchDate() {
  const date = new Date(demoDate() + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() + 90)
  return date.toISOString().slice(0, 10)
}

export function parseJourney(params: URLSearchParams): Journey {
  const from = params.get('from') ?? 'BKC'
  const to = params.get('to') ?? 'ADI'
  if (!stations.some(station => station.code === from) || !stations.some(station => station.code === to) || from === to) {
    throw new Error('Choose two different stations.')
  }
  const date = params.get('date') ?? demoDate()
  const calendarDate = new Date(date + 'T00:00:00Z')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(calendarDate.valueOf()) ||
      calendarDate.toISOString().slice(0, 10) !== date || date < demoDate() || date > lastSearchDate()) {
    throw new Error('Choose a valid travel date within the next 90 days.')
  }
  const partyInput = params.get('party') ?? '1'
  if (!/^[1-6]$/.test(partyInput)) throw new Error('Choose between one and six passengers.')
  const travelClass = params.get('class') ?? 'Standard'
  if (travelClass !== 'Standard' && travelClass !== 'Business') throw new Error('Choose an available travel class.')
  return { from, to, date, party: Number(partyInput), travelClass }
}

export async function loadStations(signal: AbortSignal): Promise<Station[]> {
  if (isPreview) return stations
  if (!supabase) throw new Error('Train search is unavailable until Supabase is configured.')
  const result = await supabase.from('stations').select('code,name,region').order('corridor_order').abortSignal(signal)
  if (result.error || !result.data.length) throw new Error('Could not load corridor stations. Check the database and retry.')
  return result.data
}

export async function searchRuns(journey: Journey, signal: AbortSignal): Promise<SearchResult[]> {
  if (isPreview) {
    const start = stations.findIndex(station => station.code === journey.from)
    const end = stations.findIndex(station => station.code === journey.to)
    const stops = stations.slice(Math.min(start, end) + 1, Math.max(start, end)).map(station => station.name)
    if (start > end) stops.reverse()
    return trains.map(train => {
      const map = sampleSeatMap(train.id, journey)
      return {
        ...train, number: map.train_number, minutes: train.id === '103' ? 145 : 127,
        fare: map.fare_paise / 100, seats: map.seats.filter(seat => seat.available).length, stops,
      }
    }).filter(train => train.seats >= journey.party)
  }
  if (!supabase) throw new Error('Train search is unavailable until Supabase is configured.')
  const result = await supabase.rpc('search_runs', {
    from_code: journey.from, to_code: journey.to, travel_date: journey.date,
    travel_class: journey.travelClass.toLowerCase(), party_size: journey.party,
  }).abortSignal(signal)
  if (result.error) throw new Error('Could not search the simulated timetable. Please retry.')
  const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' })
  return (result.data as {
    run_id: string; train_number: string; train_name: string; departure_at: string; arrival_at: string
    duration_minutes: number; fare_paise: number; available_seats: number; intermediate_stations: string[]
  }[]).map(run => ({
    id: run.run_id, number: run.train_number, name: run.train_name,
    depart: time.format(new Date(run.departure_at)), arrive: time.format(new Date(run.arrival_at)),
    minutes: run.duration_minutes, fare: run.fare_paise / 100, seats: run.available_seats,
    stops: run.intermediate_stations,
  }))
}
