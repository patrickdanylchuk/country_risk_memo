import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

// Links in Supabase emails return here with details after the "#". Read them first,
// because creating the client consumes them and clears the address bar.
const link = new URLSearchParams(window.location.hash.slice(1))
export const openedFromResetLink = link.get('type') === 'recovery'
export const linkError = link.get('error_description')
if (linkError) window.history.replaceState(null, '', window.location.pathname + window.location.search)

// Null when the settings are missing (.env.local for local development).
export const supabase = url && key ? createClient(url, key) : null
