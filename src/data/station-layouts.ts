import { stations } from '../mock'
import template from './station-guides.json'

type Point = readonly [x: number, y: number]
type StationCode = (typeof stations)[number]['code']
type LayoutProfile = {
  // Entrance, help, security, stairs, escalator, lift, exit
  entranceLevel: readonly [Point, Point, Point, Point, Point, Point, Point]
  // Stairs landing, escalator landing, lift landing, lounge, toilets, exit
  platformLevel: readonly [Point, Point, Point, Point, Point, Point]
  metresPerUnit: number
  transfer?: { name: string; point: Point }
}

const elevatedLayouts = {
  THN: {
    entranceLevel: [[46, 168], [96, 204], [133, 135], [242, 64], [248, 120], [235, 178], [286, 209]],
    platformLevel: [[380, 66], [380, 121], [380, 179], [468, 127], [447, 199], [515, 216]],
    metresPerUnit: 0.54,
  },
  VR: {
    entranceLevel: [[48, 79], [47, 135], [133, 92], [228, 66], [235, 126], [219, 191], [277, 206]],
    platformLevel: [[372, 65], [388, 121], [400, 177], [479, 149], [445, 208], [518, 220]],
    metresPerUnit: 0.44,
  },
  BOR: {
    entranceLevel: [[57, 212], [54, 150], [138, 174], [219, 87], [252, 132], [248, 195], [288, 221]],
    platformLevel: [[407, 65], [382, 112], [385, 174], [470, 119], [449, 181], [502, 218]],
    metresPerUnit: 0.49,
  },
  VAPI: {
    entranceLevel: [[48, 115], [90, 66], [135, 133], [241, 74], [267, 130], [228, 180], [174, 217]],
    platformLevel: [[370, 81], [384, 144], [413, 201], [473, 132], [511, 208], [565, 222]],
    metresPerUnit: 0.48,
  },
  BIL: {
    entranceLevel: [[46, 139], [85, 183], [126, 110], [215, 65], [231, 122], [195, 172], [251, 210]],
    platformLevel: [[373, 60], [391, 105], [375, 160], [453, 103], [448, 170], [472, 217]],
    metresPerUnit: 0.38,
  },
  SUR: {
    entranceLevel: [[46, 102], [91, 59], [138, 112], [270, 64], [270, 120], [270, 177], [270, 223]],
    platformLevel: [[382, 71], [369, 121], [381, 194], [470, 106], [477, 175], [545, 216]],
    metresPerUnit: 0.63,
  },
  BH: {
    entranceLevel: [[47, 181], [45, 122], [126, 163], [201, 67], [252, 98], [239, 165], [278, 210]],
    platformLevel: [[406, 64], [382, 112], [380, 164], [464, 140], [444, 198], [495, 215]],
    metresPerUnit: 0.45,
  },
  BRC: {
    entranceLevel: [[55, 81], [101, 124], [151, 84], [267, 71], [258, 124], [243, 179], [184, 214]],
    platformLevel: [[371, 64], [386, 122], [377, 195], [475, 119], [443, 198], [514, 222]],
    metresPerUnit: 0.57,
    transfer: { name: 'Indian Railways interchange', point: [55, 188] },
  },
  AN: {
    entranceLevel: [[51, 154], [90, 109], [133, 161], [232, 70], [214, 122], [235, 168], [268, 212]],
    platformLevel: [[381, 65], [382, 114], [390, 161], [470, 111], [452, 176], [499, 214]],
    metresPerUnit: 0.40,
  },
  ADI: {
    entranceLevel: [[49, 67], [48, 123], [144, 92], [263, 67], [274, 123], [253, 181], [213, 219]],
    platformLevel: [[376, 66], [367, 130], [385, 202], [473, 125], [466, 178], [518, 220]],
    metresPerUnit: 0.67,
    transfer: { name: 'Indian Railways interchange', point: [58, 201] },
  },
  SBI: {
    entranceLevel: [[52, 192], [46, 132], [142, 162], [259, 71], [269, 125], [263, 182], [282, 225]],
    platformLevel: [[376, 65], [386, 131], [385, 208], [467, 103], [471, 168], [518, 218]],
    metresPerUnit: 0.72,
    transfer: { name: 'Multimodal hub connection', point: [62, 62] },
  },
} satisfies Record<Exclude<StationCode, 'BKC'>, LayoutProfile>

const entranceIds = ['entrance', 'help', 'security', 'stairs', 'escalator', 'lift', 'exit']
const platformIds = ['stairs-up', 'escalator-up', 'lift-up', 'lounge', 'toilets', 'exit-up']

function buildLayout(code: StationCode) {
  if (code === 'BKC') {
    return {
      facilities: template.facilities.map(facility => ({
        ...facility,
        location: facility.x < 320 ? 'Public concourse · B2' :
          facility.location.replace(/^Platform level( concourse)?$/, 'Platform level · B3'),
      })),
      paths: template.paths,
      floors: ['Public concourse · B2', 'Underground platforms · B3'],
      description: 'Underground station',
    }
  }

  const profile: LayoutProfile = elevatedLayouts[code]
  const positions = new Map<string, Point>()
  entranceIds.forEach((id, index) => positions.set(id, profile.entranceLevel[index]))
  platformIds.forEach((id, index) => positions.set(id, profile.platformLevel[index]))

  const facilities = template.facilities.map(facility => {
    const [x, y] = positions.get(facility.id) ?? [facility.x, facility.y]
    return { ...facility, x, y }
  })
  const connections = [...template.paths]
  if (profile.transfer) {
    const { name, point: [x, y] } = profile.transfer
    facilities.push({ id: 'transfer', name, location: 'Ground level', x, y })
    connections.push({ start: 'transfer', end: 'entrance', kind: 'walk', metres: 0 })
  }

  const locations = new Map(facilities.map(facility => [facility.id, facility]))
  const paths = connections.map(path => {
    if (path.kind !== 'walk') return path
    const start = locations.get(path.start)!
    const end = locations.get(path.end)!
    return { ...path, metres: Math.round(Math.hypot(end.x - start.x, end.y - start.y) * profile.metresPerUnit) }
  })
  return { facilities, paths, floors: ['Ground level', 'Elevated platforms'], description: 'Elevated station' }
}

export const stationLayouts = {
  version: template.version + 1,
  layouts: Object.fromEntries(stations.map(({ code }) => [code, buildLayout(code)])),
}
