export type StationPath = { start: string; end: string; metres: number; kind: string }
export type RouteStep = { from: string; to: string; metres: number; kind: string }

export function findWalkingRoute(paths: StationPath[], start: string, destination: string, accessible = false) {
  const graph = new Map<string, RouteStep[]>()
  for (const path of paths) {
    if (!Number.isFinite(path.metres) || path.metres < 0) continue
    if (!graph.has(path.start)) graph.set(path.start, [])
    if (!graph.has(path.end)) graph.set(path.end, [])
    if (accessible && (path.kind !== 'walk' && path.kind !== 'lift')) continue
    graph.get(path.start)!.push({ from: path.start, to: path.end, metres: path.metres, kind: path.kind })
    graph.get(path.end)!.push({ from: path.end, to: path.start, metres: path.metres, kind: path.kind })
  }
  if (!graph.has(start) || !graph.has(destination)) return null

  const distances = new Map([[start, 0]])
  const previous = new Map<string, RouteStep>()
  const pending = new Set(graph.keys())

  while (pending.size) {
    let current: string | undefined
    let best = Infinity
    for (const node of pending) {
      const distance = distances.get(node) ?? Infinity
      if (distance < best) {
        current = node
        best = distance
      }
    }
    if (current === undefined) break
    if (current === destination) {
      const steps: RouteStep[] = []
      for (let step = previous.get(destination); step; step = previous.get(step.from)) steps.push(step)
      steps.reverse()
      return { metres: best, minutes: Math.ceil(best / (accessible ? 55 : 80)), steps }
    }
    pending.delete(current)
    for (const step of graph.get(current) ?? []) {
      if (!pending.has(step.to)) continue
      const next = best + step.metres
      if (next < (distances.get(step.to) ?? Infinity)) {
        distances.set(step.to, next)
        previous.set(step.to, step)
      }
    }
  }
  return null
}

export function coachPosition(code: string) {
  if (code === 'C1') return 'front'
  if (code === 'C2') return 'center'
  return 'rear'
}

export function coachDestination(platform: string | null | undefined, coach: string | null | undefined) {
  if (platform !== '1' && platform !== '2') return null
  return coach ? `p${platform}-${coachPosition(coach)}` : `platform-${platform}`
}
