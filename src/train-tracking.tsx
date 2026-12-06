import { useEffect, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CircleMarker, MapContainer, Polyline, TileLayer, Tooltip, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import { trainTime, useTracking, type TrackingSnapshot } from './data/tracking'
import { Action, Card, ErrorMessage, Loading, Page } from './ui'

function FitRoute({ points }: { points: [number, number][] }) {
  const map = useMap()
  useEffect(() => {
    map.fitBounds(points, { padding: [24, 24], maxZoom: 9 })
  }, [map, points])
  return null
}

function RouteMap({ snapshot }: { snapshot: TrackingSnapshot }) {
  // Coordinates come from the fixed route. Use a stable string to avoid resetting user zoom on every poll.
  const routeKey = JSON.stringify(snapshot.stops.map(stop => stop.coordinates))
  const routePoints = useMemo(() => JSON.parse(routeKey) as [number, number][], [routeKey])
  return <MapContainer key={routeKey} center={snapshot.location} zoom={6} className="tracking-map" aria-label="Map of the simulated train route">
    <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' />
    <FitRoute points={routePoints} />
    <Polyline positions={snapshot.stops.map(stop => stop.coordinates)} pathOptions={{ color: '#185196', weight: 4 }} />
    {snapshot.stops.map(stop => <CircleMarker key={stop.code} center={stop.coordinates} radius={5}
      pathOptions={{ color: '#164d91', fillColor: '#fff', fillOpacity: 1 }}>
      <Tooltip>{stop.name}</Tooltip>
    </CircleMarker>)}
    <CircleMarker center={snapshot.location} radius={9} pathOptions={{ color: '#fff', fillColor: '#128460', fillOpacity: 1, weight: 3 }}>
      <Tooltip permanent direction="top" offset={[0, -9]}>{snapshot.number}</Tooltip>
    </CircleMarker>
  </MapContainer>
}

export default function TrainTracking() {
  const [params] = useSearchParams()
  const run = params.get('run') ?? 'sample'
  const state = useTracking(run)
  const snapshot = state?.snapshot
  const destination = snapshot?.stops.find(stop => stop.code === params.get('to')) ?? snapshot?.stops.at(-1)
  const stopName = (code: string | null) => snapshot?.stops.find(stop => stop.code === code)?.name ?? '—'
  const statusLabel = { scheduled: 'Awaiting departure', moving: 'En route', stopped: 'At station', arrived: 'Arrived' }

  return <Page title="Track train" description={run === 'sample' ? 'Accelerated simulation of the Mumbai–Sabarmati corridor.' : 'Simulated train location and operating updates.'}>
    <Action to="/map" tone="light">Open corridor map</Action>
    {state?.error && <ErrorMessage>{snapshot ? 'Updates are temporarily interrupted. Showing the last received position.' : state.error}</ErrorMessage>}
    {!snapshot ? !state?.error && <Loading /> : <>
      <div className="split">
        <Card><h2>{snapshot.number} · {snapshot.name}</h2><RouteMap snapshot={snapshot} /></Card>
        <Card>
          <span className="tag">{statusLabel[snapshot.state]}</span>
          <h2>Arrival estimate</h2><p className="big-number">{trainTime(destination?.arrival ?? snapshot.eta)}</p>
          <p>{destination?.name} · {snapshot.delay_minutes ? `Delayed ${snapshot.delay_minutes} min (simulated)` : 'On schedule'}</p>
          <dl className="tracking-stops">
            <dt>Previous station</dt><dd>{stopName(snapshot.previous)}</dd>
            <dt>Current station</dt><dd>{snapshot.current ? stopName(snapshot.current) : 'Between stations'}</dd>
            <dt>Next station</dt><dd>{stopName(snapshot.next)}</dd>
            <dt>Simulated speed</dt><dd>{snapshot.speed_kmh} km/h</dd>
          </dl>
          <label className="field">Train progress · {snapshot.progress}%<progress max={100} value={snapshot.progress} /></label>
          <p className="muted">Simulation clock {trainTime(snapshot.clock)} · Updated {trainTime(snapshot.updated_at)}</p>
        </Card>
      </div>
      <Card className="section-gap"><h2>Simulated station times</h2>
        <ol className="timeline">{snapshot.stops.map(stop => <li key={stop.code} className={snapshot.current === stop.code ? 'current' : ''}>
          <strong>{stop.name}</strong><span>Arrival {trainTime(stop.arrival)} · Departure {trainTime(stop.departure)}</span>
        </li>)}</ol>
      </Card>
    </>}
  </Page>
}
