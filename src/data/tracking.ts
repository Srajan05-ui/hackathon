import { useEffect, useState } from 'react'
import { backendRequest } from './api'

type Point = [number, number]
export type TrackingStop = {
  code: string; name: string; coordinates: Point; arrival: string | null; departure: string | null
  platform: string | null; gate: string | null
}
export type TrackingSnapshot = {
  number: string; name: string; state: 'scheduled' | 'moving' | 'stopped' | 'arrived'
  updated_at: string; clock: string; location: Point; speed_kmh: number; progress: number
  current: string | null; previous: string | null; next: string | null
  eta: string; delay_minutes: number; stops: TrackingStop[]
  sample_events?: { kind: string; sequence: number; effective_at: string; message: string }[]
}

const time = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

export function trainTime(date: string | null | undefined) {
  return date ? `${time.format(new Date(date))} IST` : 'Pending'
}

export function useTracking(run: string | undefined) {
  const [state, setState] = useState<{ run: string; snapshot?: TrackingSnapshot; error?: string }>()
  useEffect(() => {
    if (!run) return
    const runId = run
    const controller = new AbortController()
    let timer: number
    async function refresh() {
      const result = await backendRequest<TrackingSnapshot>(`/tracking?run=${encodeURIComponent(runId)}`, { signal: controller.signal })
      if (controller.signal.aborted) return
      setState(previous => ({
        run: runId, snapshot: result.data ?? (previous?.run === runId ? previous.snapshot : undefined),
        error: result.error?.message,
      }))
      timer = window.setTimeout(() => void refresh(), 5000)
    }
    void refresh()
    return () => { controller.abort(); window.clearTimeout(timer) }
  }, [run])
  return state?.run === run ? state : undefined
}
