import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from './auth'
import { backendRequest } from './data/api'
import { configurationError, isPreview, supabase } from './data/supabase'
import { PhoneAccount, phoneAuthEnabled } from './phone-account'
import { passenger } from './mock'
import { Action, Button, Card, ErrorMessage, Field, Loading, Modal, Page } from './ui'

const languages = { en: 'English', hi: 'Hindi', mr: 'Marathi', gu: 'Gujarati' }
type Profile = { display_name: string; locale: string }

export function Account({ mode }: { mode: 'login' | 'register' | 'recover' | 'reset' }) {
  const { session, loading } = useAuth()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [phoneMode, setPhoneMode] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const register = mode === 'register'
  const recovery = mode === 'recover'
  const reset = mode === 'reset'
  const canUsePhone = !isPreview && phoneAuthEnabled && (mode === 'login' || register)
  const title = { login: 'Sign in', register: 'Create an account', recover: 'Recover password', reset: 'Set a new password' }[mode]
  const requested = params.get('next') ?? ''
  const destination = /^\/(dashboard|profile|booking|bookings|ticket|boarding)(\?[^\\]*)?$/.test(requested) ? requested : '/dashboard'

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    setError('')
    setMessage('')
    if (!supabase) {
      form.reset()
      setMessage('This preview does not create a session. You can open the sample dashboard below.')
      return
    }

    const data = new FormData(form)
    const email = String(data.get('email') ?? '').trim()
    const password = String(data.get('password') ?? '')
    setBusy(true)
    try {
      if (recovery) {
        const result = await supabase.auth.resetPasswordForEmail(email, { redirectTo: new URL('/reset-password', location.origin).href })
        if (result.error && (result.error.status === 429 || (result.error.status ?? 0) >= 500 || result.error.name === 'AuthRetryableFetchError')) {
          setError('The recovery service is temporarily unavailable. Try again later.')
        } else {
          setMessage('If this address has an account, you will receive a reset link. Open it in this browser.')
        }
      } else if (reset) {
        const result = await supabase.auth.updateUser({ password })
        if (result.error) setError('Could not update your password. Request a new link or try again.')
        else navigate('/dashboard', { replace: true })
      } else if (register) {
        const result = await supabase.auth.signUp({
          email, password,
          options: {
            data: { display_name: String(data.get('name') ?? '').trim() },
            emailRedirectTo: new URL('/login', location.origin).href,
          },
        })
        if (result.error) setError('Could not create your account. Check the fields and try again.')
        else if (result.data.session) navigate(destination, { replace: true })
        else setMessage('Check your email for a confirmation link. Open it in this browser.')
      } else {
        const result = await supabase.auth.signInWithPassword({ email, password })
        if (result.error) setError('Could not sign in. Check your credentials and confirm your email.')
        else navigate(destination, { replace: true })
      }
    } catch {
      setError('The account service is temporarily unavailable. Try again.')
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <Loading />
  if (configurationError) return <Page title={title} description="Account service unavailable."><ErrorMessage>{configurationError}</ErrorMessage></Page>
  if (session && !reset) return <Navigate to={destination} replace />
  if (reset && !session) return <Page title={title} description="Open a valid password reset link in this browser."><Action to="/recover">Request a reset link</Action></Page>

  return <Page title={title} description={isPreview ? 'Account interface preview. Use sample details only.' : 'Manage access to your MAHSR Connect account.'}>
    <Card className="form-card">
      {canUsePhone && <div className="row wrap-row">
        <Button type="button" tone={phoneMode ? 'secondary' : 'primary'} aria-pressed={!phoneMode} onClick={() => setPhoneMode(false)}>Email</Button>
        <Button type="button" tone={phoneMode ? 'primary' : 'secondary'} aria-pressed={phoneMode} onClick={() => { setError(''); setMessage(''); setPhoneMode(true) }}>Mobile OTP</Button>
      </div>}
      {canUsePhone && phoneMode ? <PhoneAccount register={register} /> : <form className="stack" onSubmit={submit}>
        {register && <Field label="Full name"><input name="name" required maxLength={80} autoComplete="name" /></Field>}
        {!reset && <Field label="Email"><input name="email" type="email" required autoComplete="email" /></Field>}
        {!recovery && <Field label={reset ? 'New password' : 'Password'}><input name="password" type="password" required minLength={register || reset ? 8 : undefined} autoComplete={register || reset ? 'new-password' : 'current-password'} /></Field>}
        <Button type="submit" disabled={busy}>{busy ? 'Please wait…' : recovery ? 'Send reset link' : title}</Button>
      </form>}
      {error && <ErrorMessage>{error}</ErrorMessage>}
      {message && <div role="status"><p>{message}</p>{isPreview && <Action to="/dashboard">Open sample dashboard</Action>}</div>}
      <p><Action to={mode === 'login' ? '/register' : '/login'} tone="light">{mode === 'login' ? 'New passenger? Create an account' : 'Back to sign in'}</Action></p>
      {mode === 'login' && !isPreview && !phoneMode && <Action to="/recover" tone="light">Forgot password?</Action>}
    </Card>
  </Page>
}

export function ProfilePage() {
  const { session } = useAuth()
  const userId = session?.user.id
  const [profile, setProfile] = useState<Profile | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [show, setShow] = useState(false)

  useEffect(() => {
    if (!supabase || !userId) return
    let active = true
    void backendRequest<{ display_name: string; locale: string }>('/profile', {}, true).then(({ data, error }) => {
      if (!active) return
      if (error) setError('Could not load your passenger profile.')
      else setProfile(data)
    })
    return () => { active = false }
  }, [userId])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || !userId) {
      setShow(true)
      return
    }
    const fields = new FormData(event.currentTarget)
    const values = { display_name: String(fields.get('name')).trim(), locale: String(fields.get('locale')) }
    setNotice('')
    setError('')
    if (!values.display_name) {
      setError('Enter a display name.')
      return
    }
    setBusy(true)
    try {
      const { error } = await backendRequest('/profile', { method: 'PATCH', body: JSON.stringify(values) }, true)
      if (error) setError('Could not save your profile.')
      else setNotice('Profile updated.')
    } finally {
      setBusy(false)
    }
  }

  async function signOut() {
    setBusy(true)
    setError('')
    try {
      const result = await supabase?.auth.signOut({ scope: 'local' })
      if (result?.error) setError('Could not sign out. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const details = isPreview ? { display_name: passenger.name, locale: 'en' } : profile
  return <Page title="Passenger profile" description={isPreview ? 'View the fields available in the sample profile.' : 'Manage your passenger details.'}>
    <Card className="form-card">
      {error && <ErrorMessage>{error}</ErrorMessage>}
      {!details ? !error && <Loading /> : <form className="stack" onSubmit={save}>
        <Field label="Display name"><input name="name" required maxLength={80} defaultValue={details.display_name} /></Field>
        {session?.user.phone && <Field label="Mobile number"><input type="tel" value={session.user.phone} readOnly /></Field>}
        {(session?.user.email || isPreview) && <Field label="Email"><input type="email" value={session?.user.email ?? passenger.email} readOnly /></Field>}
        <Field label="Preferred language"><select name="locale" defaultValue={details.locale}>{Object.entries(languages).map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select></Field>
        <Button type="submit" disabled={busy}>{isPreview ? 'Preview profile update' : 'Save profile'}</Button>
      </form>}
      {notice && <p role="status">{notice}</p>}
      {!isPreview && <p><Button type="button" tone="secondary" onClick={signOut} disabled={busy}>Sign out</Button></p>}
    </Card>
    {show && <Modal title="Profile preview" onClose={() => setShow(false)}><p>Your edits are visible for this visit. The preview does not store account details.</p></Modal>}
  </Page>
}
