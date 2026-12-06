import { useEffect, useState } from 'react'
import { useAuth } from './auth'
import { backendRequest } from './data/api'
import { isPreview, supabase } from './data/supabase'
import { trainTime, useTracking } from './data/tracking'
import { Button, Card, ErrorMessage } from './ui'

type Notice = {
  id: string; booking_id: string; message: string; created_at: string; read_at: string | null
}

export function Notifications({ bookingId }: { bookingId?: string }) {
  return isPreview ? <SampleUpdates /> : <PassengerNotifications bookingId={bookingId} />
}

function SampleUpdates() {
  const state = useTracking('sample')
  return <Card className="section-gap">
    <h2>Sample train notifications</h2>
    {state?.snapshot?.sample_events?.length ? <ul className="notices">
      {[...state.snapshot.sample_events].reverse().slice(0, 6).map(event =>
        <li key={`${event.kind}:${event.sequence}`}><strong>{event.message}</strong><small>{trainTime(event.effective_at)}</small></li>)}
    </ul> : <p>{state?.error ? 'Start the Python backend to see simulated notifications.' : 'No sample notifications yet.'}</p>}
  </Card>
}

function PassengerNotifications({ bookingId }: { bookingId?: string }) {
  const { session } = useAuth()
  const userId = session?.user.id
  const [notices, setNotices] = useState<Notice[]>([])
  const [error, setError] = useState('')
  useEffect(() => {
    if (!userId || !supabase) return
    let request: AbortController | undefined
    async function refresh() {
      request?.abort()
      const active = new AbortController()
      request = active
      const path = bookingId ? `/notifications?booking=${encodeURIComponent(bookingId)}` : '/notifications'
      const result = await backendRequest<Notice[]>(path, { signal: active.signal }, true)
      if (active.signal.aborted) return
      if (result.data) setNotices(result.data)
      setError(result.error?.message ?? '')
    }
    void refresh()
    const timer = window.setInterval(() => void refresh(), 15_000)
    const channel = supabase.channel(`notifications:${userId}:${bookingId ?? 'all'}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `recipient_id=eq.${userId}` },
        () => void refresh())
      .subscribe()
    return () => {
      request?.abort()
      window.clearInterval(timer)
      void supabase?.removeChannel(channel)
    }
  }, [userId, bookingId])

  async function markRead(id: string) {
    const result = await backendRequest(`/notifications/${id}`, { method: 'PATCH' }, true)
    if (result.error) setError(result.error.message)
    else setNotices(items => items.map(notice => notice.id === id ? { ...notice, read_at: new Date().toISOString() } : notice))
  }

  return <Card className="section-gap">
    <h2>Journey notifications</h2>
    {error && <ErrorMessage>{error}</ErrorMessage>}
    {notices.length ? <ul className="notices">{notices.map(notice => <li key={notice.id}>
      <strong>{notice.message}</strong><small>{trainTime(notice.created_at)}</small>
      {!notice.read_at && <Button type="button" tone="light" onClick={() => void markRead(notice.id)}>Mark read</Button>}
    </li>)}</ul> : !error && <p>No journey alerts yet.</p>}
  </Card>
}
