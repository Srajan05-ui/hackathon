import { useState } from 'react'
import { MapPin } from 'lucide-react'
import { stations } from './mock'
import { Card, Page } from './ui'

const alignment = [
  [92, 358], [133, 329], [116, 297], [143, 270], [170, 241], [151, 209],
  [186, 185], [211, 157], [262, 139], [247, 108], [218, 72], [229, 39],
]

export function CorridorMap() {
  const [index, setIndex] = useState(0)
  const station = stations[index]
  const selection = alignment[index]
  return <Page title="Corridor map" description="Mumbai BKC to Sabarmati · Schematic route, not to scale">
    <div className="split">
      <Card>
        <svg className="corridor-map" viewBox="0 0 360 400" role="img" aria-labelledby="corridor-title corridor-description">
          <title id="corridor-title">Mumbai BKC to Sabarmati high-speed rail corridor</title>
          <desc id="corridor-description">A schematic of the twelve planned stations. The highlighted stop is {station.name}.</desc>
          <rect x="0" y="0" width="360" height="400" rx="14" fill="#edf5ff" />
          <path d="M50 256C146 251 218 288 322 249" fill="none" stroke="#9db7d5" strokeWidth="1" strokeDasharray="5 5" />
          <text x="22" y="93" fill="#405c77" fontSize="12">Gujarat</text>
          <text x="214" y="324" fill="#405c77" fontSize="12">Maharashtra</text>
          <polyline points={alignment.map(point => point.join(',')).join(' ')} fill="none" stroke="#1f55a5" strokeWidth="4" strokeLinejoin="round" />
          {alignment.map(([x, y], stop) => <circle key={stations[stop].code} cx={x} cy={y} r={stop === index ? 8 : 4}
            fill={stop === index ? '#0b695a' : '#fff'} stroke={stop === index ? '#0b695a' : '#1f55a5'} strokeWidth="2" />)}
          <text x={selection[0] > 230 ? selection[0] - 12 : selection[0] + 12} y={selection[1] + 4}
            textAnchor={selection[0] > 230 ? 'end' : 'start'} fill="#102b4d" fontWeight="700" fontSize="13">{station.name}</text>
        </svg>
      </Card>
      <Card>
        <h2>Corridor stations</h2>
        <p><MapPin size={16} /> {station.name} · {station.region} · Stop {index + 1} of {stations.length}</p>
        <ol className="map-station-list" aria-label="Select a corridor station">
          {stations.map((item, stop) => <li key={item.code}>
            <button type="button" aria-pressed={index === stop} onClick={() => setIndex(stop)}>{item.name}</button>
          </li>)}
        </ol>
      </Card>
    </div>
  </Page>
}
