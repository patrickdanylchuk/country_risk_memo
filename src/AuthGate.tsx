import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import type { AuthError, Session } from '@supabase/supabase-js'
import { loadSignInOptions, openedFromResetLink, returnError, supabase } from './supabase'
import type { SignInOptions } from './supabase'
import { Brand, Icon, plainButton, primaryButton } from './ui'

type Mode = 'signin' | 'signup' | 'forgot' | 'reset'
const copy: Record<Mode, { title: string; intro: string; button: string }> = {
  signin: { title: 'Sign in', intro: 'Sign in to open the Country Risk Explorer.', button: 'Sign in' },
  signup: { title: 'Create account', intro: "We'll email you a link to confirm your address.", button: 'Create account' },
  forgot: { title: 'Reset password', intro: "Enter your email and we'll send you a reset link.", button: 'Send reset link' },
  reset: { title: 'Choose a new password', intro: 'Set a new password for your account.', button: 'Save password' },
}
const minPassword = 8
const noOptions: SignInOptions = { guest: false, google: false, github: false, signup: false }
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

const logos = {
  google: <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"/><path fill="#FBBC05" d="M5.84 14.09a6.6 6.6 0 0 1 0-4.18V7.07H2.18a11 11 0 0 0 0 9.86l3.66-2.84Z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15A11 11 0 0 0 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38Z"/></svg>,
  github: <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .3a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1-.7.1-.7.1-.7 1.2 0 1.9 1.2 1.9 1.2 1 1.8 2.8 1.3 3.5 1 0-.8.4-1.3.7-1.6-2.7-.3-5.5-1.3-5.5-6 0-1.2.5-2.3 1.3-3.1-.2-.4-.6-1.6 0-3.2 0 0 1-.3 3.4 1.2a11.5 11.5 0 0 1 6 0c2.3-1.5 3.3-1.2 3.3-1.2.6 1.6.2 2.8 0 3.2.9.8 1.3 1.9 1.3 3.2 0 4.6-2.8 5.6-5.5 5.9.5.4.9 1.1.9 2.2v3.3c0 .3.1.7.8.6A12 12 0 0 0 12 .3Z"/></svg>,
}

function AuthForm({ mode, options, onMode, onReset }: { mode: Mode; options: SignInOptions; onMode: (mode: Mode) => void; onReset: () => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(returnError)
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
  async function quickSignIn(method: 'guest' | 'google' | 'github') {
    if (busy) return
    setBusy(true); setError(''); setNotice('')
    const auth = supabase!.auth
    const { error } = method === 'guest' ? await auth.signInAnonymously() : await auth.signInWithOAuth({ provider: method, options: { redirectTo: appUrl() } })
    if (error) setError(errorText(error))
    // Stay busy after a successful Google or GitHub request: the browser is leaving the page.
    if (error || method === 'guest') setBusy(false)
  }
  const providers = ([['google', 'Google'], ['github', 'GitHub']] as const).filter(([id]) => options[id])
  const quick = mode === 'signin' && (options.guest || providers.length > 0)
  return <form onSubmit={e => void submit(e)} className="w-full max-w-[420px] rounded-lg border border-line bg-panel p-6 shadow-[0_0_40px_#1d63ed1f] sm:p-8">
    <div className="font-mono text-xs font-medium uppercase tracking-[0.15em] text-accent">Secure access</div>
    <h1 className="mt-2 font-display text-[28px] font-extrabold tracking-tight">{title}</h1>
    <p className="mt-1.5 text-sm text-muted">{intro}</p>
    {quick && <div className="mt-6 grid gap-2.5">
      {options.guest && <button type="button" disabled={busy} onClick={() => void quickSignIn('guest')} className={`${primaryButton} w-full disabled:opacity-60`}>Explore as guest<Icon name="arrow" size={17}/></button>}
      {providers.map(([id, name]) => <button key={id} type="button" disabled={busy} onClick={() => void quickSignIn(id)} className={`${plainButton} min-h-12 w-full disabled:opacity-60`}>{logos[id]}Continue with {name}</button>)}
      <div className="mt-3 flex items-center gap-3 text-sm text-muted"><span className="h-px flex-1 bg-line"/>or use email<span className="h-px flex-1 bg-line"/></div>
    </div>}
    {mode !== 'reset' && <label className="mt-6 block text-sm font-bold">Email<input type="email" name="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} className={inputStyle}/></label>}
    {mode !== 'forgot' && <label className="mt-4 block text-sm font-bold">{mode === 'reset' ? 'New password' : 'Password'}<input type="password" name="password" autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} required minLength={mode === 'signin' ? undefined : minPassword} value={password} onChange={e => setPassword(e.target.value)} className={inputStyle}/>{mode !== 'signin' && <span className="mt-1.5 block font-normal text-muted">At least {minPassword} characters.</span>}</label>}
    <div aria-live="polite">
      {error && <p className="mt-4 rounded-md border border-[#7f3040] bg-[#2a121b] px-3.5 py-2.5 text-sm text-[#ffb4c0]">{error}</p>}
      {notice && <p className="mt-4 rounded-md border border-[#2b5aa8] bg-[#0d2347] px-3.5 py-2.5 text-sm text-[#a5d0ff]">{notice}</p>}
    </div>
    <button disabled={busy} className={`${quick ? `${plainButton} min-h-12` : primaryButton} mt-5 w-full disabled:opacity-60`}>{busy ? 'Please wait…' : button}</button>
    {mode !== 'reset' && <div className="mt-3 flex flex-wrap justify-between gap-x-4">
      {mode === 'signin' ? <>{options.signup && <button type="button" onClick={() => change('signup')} className={linkStyle}>Create account</button>}<button type="button" onClick={() => change('forgot')} className={linkStyle}>Forgot password?</button></> : <button type="button" onClick={() => change('signin')} className={linkStyle}>Back to sign in</button>}
    </div>}
  </form>
}

export default function AuthGate({ children }: { children: (email: string, guestId: string | null) => ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(supabase ? undefined : null)
  const [mode, setMode] = useState<Mode>(openedFromResetLink ? 'reset' : 'signin')
  const [options, setOptions] = useState<SignInOptions | null>(null)
  const signedOut = session === null
  useEffect(() => { if (supabase && signedOut) void loadSignInOptions().then(setOptions) }, [signedOut])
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
  if (session && mode !== 'reset') return children(session.user.email || (session.user.is_anonymous ? 'Guest' : 'Signed in'), session.user.is_anonymous ? session.user.id : null)
  return <main className="flex min-h-dvh flex-col items-center justify-center gap-7 px-4 py-10">
    <Brand/>
    {!supabase ? <p role="alert" className="max-w-[420px] text-center text-sm text-muted">The app isn't connected to Supabase. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY, then rebuild or restart it.</p>
      : session === undefined || (!session && !options) ? <p role="status" className="text-sm text-muted">Loading…</p>
      : <AuthForm mode={mode} options={options ?? noOptions} onMode={setMode} onReset={() => setMode('signin')}/>}
  </main>
}
