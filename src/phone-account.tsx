import { useState, type FormEvent } from 'react'
import { supabase } from './data/supabase'
import { Button, ErrorMessage, Field } from './ui'

export const phoneAuthEnabled = import.meta.env.VITE_ENABLE_PHONE_OTP === 'true'

export function PhoneAccount({ register }: { register: boolean }) {
  const [phone, setPhone] = useState('')
  const [sentTo, setSentTo] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || busy) return
    const form = event.currentTarget
    const number = phone.trim().replace(/[\s()-]/g, '')
    if (!sentTo && !/^\+[1-9]\d{7,14}$/.test(number)) {
      setError('Enter your mobile number with the country code, such as +91.')
      return
    }
    const token = sentTo ? String(new FormData(form).get('otp') ?? '') : ''
    if (sentTo) form.reset()
    setError('')
    setBusy(true)
    try {
      const response = sentTo
        ? await supabase.auth.verifyOtp({ phone: sentTo, token, type: 'sms' })
        : await supabase.auth.signInWithOtp({ phone: number, options: { shouldCreateUser: register } })
      if (sentTo) {
        if (response.error) setError('The code could not be verified. Check the SMS or request a new code.')
      } else if (response.error && (response.error.status === 429 || (response.error.status ?? 0) >= 500 || response.error.name === 'AuthRetryableFetchError')) {
        setError('SMS verification is temporarily unavailable. Try again later.')
      } else {
        setSentTo(number)
      }
    } catch {
      setError('SMS verification is temporarily unavailable. Try again later.')
    } finally {
      setBusy(false)
    }
  }

  return <>
    <form className="stack" onSubmit={submit}>
      {sentTo ? <>
        <p role="status">If this number is eligible, a verification code will arrive by SMS.</p>
        <Field label="SMS verification code"><input name="otp" type="password" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required /></Field>
      </> : <Field label="Mobile number"><input type="tel" autoComplete="tel" value={phone} onChange={event => setPhone(event.target.value)} placeholder="+91" maxLength={24} required /></Field>}
      <Button type="submit" disabled={busy}>{busy ? 'Please wait…' : sentTo ? 'Verify code' : 'Send code'}</Button>
      {sentTo && <Button type="button" tone="secondary" disabled={busy} onClick={() => { setSentTo(''); setError('') }}>Change number or request another code</Button>}
    </form>
    {error && <ErrorMessage>{error}</ErrorMessage>}
  </>
}
