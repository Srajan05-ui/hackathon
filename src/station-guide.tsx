import { use, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SpeakButton } from './voice'
import { useSearchParams } from 'react-router-dom'
import { MapPin } from 'lucide-react'
import { stationGuide } from './data/documents'
import { coachDestination, findWalkingRoute } from './data/station-routing'
import { stations } from './mock'
import { Action, Card, Field, Page } from './ui'

export function StationGuide() {
  const [params] = useSearchParams()
  return <StationNavigator key={params.toString()} params={params} />
}

function StationNavigator({ params }: { params: URLSearchParams }) {
  const { t } = useTranslation()
  const { layouts } = use(stationGuide)
  const initialStation = stations.find(station => station.code === params.get('station')) ?? stations[0]
  const [station, setStation] = useState<string>(initialStation.code)
  const { facilities, paths, floors, description } = layouts[station]
  const [start, setStart] = useState('entrance')
  const requested = facilities.find(item => item.id === params.get('destination'))?.id
  const [destination, setDestination] = useState(requested ?? coachDestination(params.get('platform'), params.get('coach')) ?? (params.has('station') ? 'help' : 'gate-b'))
  const [accessible, setAccessible] = useState(false)
  const locations = new Map(facilities.map(facility => [facility.id, facility]))
  const route = findWalkingRoute(paths, start, destination, accessible)
  const selectedStation = stations.find(item => item.code === station) ?? stations[0]
  function changeStation(code: string) {
    const next = layouts[code]
    if (!next.facilities.some(facility => facility.id === start)) setStart('entrance')
    if (!next.facilities.some(facility => facility.id === destination)) setDestination('help')
    setStation(code)
  }

  const selected = locations.get(destination)
  const directions = route?.steps.map(step => t(step.kind === 'walk' ? 'Walk to {{place}} · {{metres}} m' : 'Take the {{kind}} to {{place}} · {{metres}} m', {
    place: locations.get(step.to)?.name, kind: t(step.kind), metres: step.metres,
  })) ?? []

  return <Page title="Station guide" description={`${selectedStation.name} · ${description} · Simulated layout`}>
    <div className="row wrap-row">
      <Field label="Station"><select value={station} onChange={event => changeStation(event.target.value)}>
        {stations.map(item => <option key={item.code} value={item.code}>{item.name}</option>)}
      </select></Field>
      <Action to="/map" tone="light">Open corridor map</Action>
    </div>
    <div className="station-navigation section-gap">
      <Card>
        <h2>{t("Station map")}</h2>
        <p className="muted">Facility locations and walking distances are simulated. Select a marker or use the destination list.</p>
        <svg className="station-diagram" viewBox="0 0 716 249" aria-label={`Interactive station layout for ${selectedStation.name}`}>
          <rect x="8" y="12" width="310" height="230" rx="12" fill="#eef5fd" />
          <rect x="341" y="12" width="367" height="230" rx="12" fill="#eef7f1" />
          <text x="25" y="41" className="map-floor-label">{floors[0]}</text>
          <text x="358" y="41" className="map-floor-label">{floors[1]}</text>
          {paths.map(path => {
            const first = locations.get(path.start)!
            const last = locations.get(path.end)!
            return <line key={`${path.start}-${path.end}`} x1={first.x} y1={first.y} x2={last.x} y2={last.y} stroke="#b0c0d0"
              strokeWidth={2} strokeDasharray={path.kind === 'walk' ? undefined : '4 4'} />
          })}
          {route?.steps.map(step => {
            const first = locations.get(step.from)!
            const last = locations.get(step.to)!
            return <line key={step.to} x1={first.x} y1={first.y} x2={last.x} y2={last.y}
              stroke="#126850" strokeWidth={5} strokeLinecap="round" />
          })}
          {facilities.map((facility, index) => <g key={facility.id} role="button" tabIndex={0}
            aria-label={`Route to ${facility.name}`} aria-pressed={destination === facility.id}
            onClick={() => setDestination(facility.id)}
            onKeyDown={event => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                setDestination(facility.id)
              }
            }}>
            <title>{facility.name}</title>
            <circle cx={facility.x} cy={facility.y} r={13} fill={destination === facility.id ? '#126850' : start === facility.id ? '#214e90' : '#fff'}
              stroke="#214e90" strokeWidth={1.5} />
            <text x={facility.x} y={facility.y + 4} textAnchor="middle" className="map-marker-text"
              fill={destination === facility.id || start === facility.id ? '#fff' : '#173251'}>{index + 1}</text>
          </g>)}
        </svg>
        <h3>Station facilities</h3>
        <div className="station-facility-keys">{facilities.map((facility, index) => <button type="button" key={facility.id}
          aria-pressed={destination === facility.id} onClick={() => setDestination(facility.id)}><span aria-hidden="true">{index + 1}</span>{facility.name}</button>)}</div>
      </Card>
      <Card>
        <h2>{t("Walking directions")}</h2>
        <div className="stack">
          <Field label="Starting location"><select value={start} onChange={event => setStart(event.target.value)}>
            {facilities.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select></Field>
          <Field label="Destination"><select value={destination} onChange={event => setDestination(event.target.value)}>
            {facilities.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select></Field>
          <label className="row station-accessible"><input type="checkbox" checked={accessible}
            onChange={event => setAccessible(event.target.checked)} /> {t("Step-free route")}</label>
        </div>
        <p><MapPin size={16} /> <strong>{selected?.name}</strong></p>
        <p>{selected?.location}</p>
        <div aria-live="polite">
          {route ? <><p><strong>{route.metres} m · About {route.minutes} min</strong></p>
            {route.steps.length === 0 ? <p>You’re at your destination.</p> :
              <><ol className="station-steps">{directions.map(direction => <li key={direction}>{direction}</li>)}</ol>
              <SpeakButton text={directions.join('. ')} label="Read directions aloud" /></>}</> : <p>No route is available with these options.</p>}
        </div>
      </Card>
    </div>
  </Page>
}
