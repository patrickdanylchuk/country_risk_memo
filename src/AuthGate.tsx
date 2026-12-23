import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import type { AuthError, Session } from '@supabase/supabase-js'
import { linkError, openedFromResetLink, supabase } from './supabase'
import { Brand, primaryButton } from './ui'

type Mode = 'signin' | 'signup' | 'forgot' | 'reset'
const copy: Record<Mode, { title: string; intro: string; button: string }> = {
  signin: { title: 'Sign in', intro: 'Sign in to open the Country Risk Explorer.', button: 'Sign in' },
  signup: { title: 'Create account', intro: "We'll email you a link to confirm your address.", button: 'Create account' },
  forgot: { title: 'Reset password', intro: "Enter your email and we'll send you a reset link.", button: 'Send reset link' },
  reset: { title: 'Choose a new password', intro: 'Set a new password for your account.', button: 'Save password' },
}
const minPassword = 8
const appUrl = () => new URL(import.meta.env.BASE_URL, window.location.origin).href

function errorText(error: AuthError) {
  switch (error.code) {
    case 'invalid_credentials': return 'That email and password do not match. Check them and try again.'
    case 'email_not_confirmed': return 'Confirm your email first. Look for the link we sent you.'
    case 'signup_disabled': return 'New accounts are turned off. Ask the owner for access.'
    case 'same_password': return 'Choose a password you have not used here before.'
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit': return 'Too many attempts. Wait a few minutes and try again.'
  }
  return error.name === 'AuthRetryableFetchError' ? "Couldn't reach the login service. Check your connection and try again." : error.message
}

const inputStyle = 'mt-1.5 h-12 w-full rounded-md border border-line bg-canvas px-3.5 text-base text-ink outline-none! focus:border-accent'
const linkStyle = 'min-h-11 rounded px-1 text-sm font-bold text-accent hover:underline'

function AuthForm({ mode, onMode, onReset }: { mode: Mode; onMode: (mode: Mode) => void; onReset: () => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(linkError ? `${linkError}. Request a new link and try again.` : '')
  const [notice, setNotice] = useState('')
  const { title, intro, button } = copy[mode]
  function change(next: Mode) { setPassword(''); setError(''); setNotice(''); onMode(next) }
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true); setError(''); setNotice('')
    const auth = supabase!.auth
    let failure: AuthError | null = null
    if (mode === 'signin') failure = (await auth.signInWithPassword({ email, password })).error
    else if (mode === 'signup') {
      failure = (await auth.signUp({ email, password, options: { emailRedirectTo: appUrl() } })).error
      // Supabase doesn't reveal whether an address already has an account, so neither does this.
      if (!failure) { setPassword(''); setNotice(`Check ${email} for a confirmation link. If you already have an account, sign in instead.`) }
    } else if (mode === 'forgot') {
      failure = (await auth.resetPasswordForEmail(email, { redirectTo: appUrl() })).error
      if (!failure) setNotice(`If ${email} has an account, a reset link is on its way.`)
    } else {
      failure = (await auth.updateUser({ password })).error
      if (!failure) onReset()
    }
    if (failure) setError(errorText(failure))
    setBusy(false)
  }
  return <form onSubmit={e => void submit(e)} className="w-full max-w-[420px] rounded-lg border border-line bg-panel p-6 shadow-[0_0_40px_#1d63ed1f] sm:p-8">
    <div className="font-mono text-xs font-medium uppercase tracking-[0.15em] text-accent">Secure access</div>
    <h1 className="mt-2 font-display text-[28px] font-extrabold tracking-tight">{title}</h1>
    <p className="mt-1.5 text-sm text-muted">{intro}</p>
    {mode !== 'reset' && <label className="mt-6 block text-sm font-bold">Email<input type="email" name="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} className={inputStyle}/></label>}
    {mode !== 'forgot' && <label className="mt-4 block text-sm font-bold">{mode === 'reset' ? 'New password' : 'Password'}<input type="password" name="password" autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} required minLength={mode === 'signin' ? undefined : minPassword} value={password} onChange={e => setPassword(e.target.value)} className={inputStyle}/>{mode !== 'signin' && <span className="mt-1.5 block font-normal text-muted">At least {minPassword} characters.</span>}</label>}
    <div aria-live="polite">
      {error && <p className="mt-4 rounded-md border border-[#7f3040] bg-[#2a121b] px-3.5 py-2.5 text-sm text-[#ffb4c0]">{error}</p>}
      {notice && <p className="mt-4 rounded-md border border-[#2b5aa8] bg-[#0d2347] px-3.5 py-2.5 text-sm text-[#a5d0ff]">{notice}</p>}
    </div>
    <button disabled={busy} className={`${primaryButton} mt-5 w-full disabled:opacity-60`}>{busy ? 'Please wait…' : button}</button>
    {mode !== 'reset' && <div className="mt-3 flex flex-wrap justify-between gap-x-4">
      {mode === 'signin' ? <><button type="button" onClick={() => change('signup')} className={linkStyle}>Create account</button><button type="button" onClick={() => change('forgot')} className={linkStyle}>Forgot password?</button></> : <button type="button" onClick={() => change('signin')} className={linkStyle}>Back to sign in</button>}
    </div>}
  </form>
}

export default function AuthGate({ children }: { children: (email: string) => ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(supabase ? undefined : null)
  const [mode, setMode] = useState<Mode>(openedFromResetLink ? 'reset' : 'signin')
  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next)
      if (event === 'PASSWORD_RECOVERY') setMode('reset')
      // Also covers a reset link that has expired and so never signed anyone in.
      else if (!next) setMode('signin')
    })
    return () => data.subscription.unsubscribe()
  }, [])
  if (session && mode !== 'reset') return children(session.user.email ?? 'Signed in')
  return <main className="flex min-h-dvh flex-col items-center justify-center gap-7 px-4 py-10">
    <Brand/>
    {!supabase ? <p role="alert" className="max-w-[420px] text-center text-sm text-muted">The app isn't connected to Supabase. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY, then rebuild or restart it.</p>
      : session === undefined ? <p role="status" className="text-sm text-muted">Loading…</p>
      : <AuthForm mode={mode} onMode={setMode} onReset={() => setMode('signin')}/>}
  </main>
}
