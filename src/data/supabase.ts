import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { isBrowserKey } from './supabase-key'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()

function isBackendUrl(value: string) {
  try {
    const parsed = new URL(value)
    return parsed.origin === value.replace(/\/$/, '') &&
      (parsed.protocol === 'https:' ||
        (parsed.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname)))
  } catch {
    return false
  }
}

export const isPreview = !url && !key
export const configurationError = !isPreview && (!url || !isBackendUrl(url) || !key || !isBrowserKey(key))
  ? 'Configure a Supabase URL and a publishable or legacy anon key.'
  : null

function makeClient(): SupabaseClient | null {
  if (!url || !key || configurationError) return null
  return createClient(url, key, { auth: { flowType: 'pkce' } })
}

export const supabase = makeClient()
