export function isBrowserKey(value: string) {
  if (value.startsWith('sb_publishable_')) return true
  try {
    const payload = value.split('.')[1]
    return JSON.parse(atob(payload.replaceAll('-', '+').replaceAll('_', '/'))).role === 'anon'
  } catch {
    return false
  }
}
