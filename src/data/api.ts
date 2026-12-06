import { supabase } from './supabase'

type ApiError = { message: string; code?: string }

export async function backendRequest<T>(path: string, options: RequestInit = {}, authenticated = false) {
  try {
    const headers = new Headers(options.headers)
    if (options.body) headers.set('Content-Type', 'application/json')
    if (authenticated) {
      const session = await supabase?.auth.getSession()
      const token = session?.data.session?.access_token
      if (!token) return { data: null, error: { message: 'Sign in to continue' } as ApiError }
      headers.set('Authorization', `Bearer ${token}`)
    }
    const response = await fetch(`/api${path}`, { ...options, headers, cache: 'no-store' })
    const payload = await response.json()
    if (!response.ok) return { data: null, error: payload as ApiError }
    return { data: payload as T, error: null }
  } catch {
    return { data: null, error: { message: 'The Python service is unavailable.' } as ApiError }
  }
}

export function rpc<T>(name: string, data: object = {}, authenticated = false, signal?: AbortSignal) {
  return backendRequest<T>(`/rpc/${name}`, { method: 'POST', body: JSON.stringify(data), signal }, authenticated)
}
