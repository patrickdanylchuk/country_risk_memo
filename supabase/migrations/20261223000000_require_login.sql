-- Limit the country data to signed-in users.
-- Run this after the version of the app with the login screen is live:
-- older versions read the data without signing in and will stop loading it.

begin;

alter policy "Public read" on public.countries    to authenticated;
alter policy "Public read" on public.indicators   to authenticated;
alter policy "Public read" on public.observations to authenticated;

alter policy "Public read" on public.countries    rename to "Signed-in read";
alter policy "Public read" on public.indicators   rename to "Signed-in read";
alter policy "Public read" on public.observations rename to "Signed-in read";

revoke select on public.countries, public.indicators, public.observations from anon;

commit;
