import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

// Email links and Google/GitHub sign-in return here with details after the "#". Read them
// first, because creating the client consumes them and clears the address bar.
const returned = new URLSearchParams(window.location.hash.slice(1))
export const openedFromResetLink = returned.get('type') === 'recovery'
const problem = returned.get('error_description')
export const returnError = !problem ? '' : returned.get('error_code') === 'otp_expired' ? 'That email link is invalid or has expired. Request a new one and try again.' : `Sign-in didn't finish: ${problem}`
if (problem) window.history.replaceState(null, '', window.location.pathname)

// Null when the settings are missing (.env.local for local development).
export const supabase = url && key ? createClient(url, key) : null

export type SignInOptions = { guest: boolean; google: boolean; github: boolean; signup: boolean }

// Ask Supabase what is turned on in the dashboard, so the login screen only offers what works.
export async function loadSignInOptions(): Promise<SignInOptions> {
  try {
    const response = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key! }, signal: AbortSignal.timeout(4000) })
    if (!response.ok) throw new Error(`Login settings request failed (${response.status})`)
    const { external, disable_signup } = await response.json()
    return { guest: !!external.anonymous_users && !disable_signup, google: !!external.google, github: !!external.github, signup: !disable_signup }
  } catch (error) {
    console.error(error)
    return { guest: false, google: false, github: false, signup: true }
  }
}
