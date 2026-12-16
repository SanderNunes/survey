// Luanda surveys are hidden unless explicitly enabled at build time.
// Flag off => the app behaves exactly as before (existing pre-launch form only).
export const LUANDA_SURVEYS_ENABLED = import.meta.env.VITE_LUANDA_SURVEYS_ENABLED === 'true';

// Browser sync of completed Luanda interviews. Off by default: interviews are
// still saved on the device, but nothing is sent anywhere.
export const LUANDA_SYNC_ENABLED = import.meta.env.VITE_LUANDA_SYNC_ENABLED === 'true';

// Supabase destination for Luanda. Off until decision D1 and verified RLS with
// Entra-authenticated users. It must never use the legacy anonymous client.
export const LUANDA_SUPABASE_ENABLED = import.meta.env.VITE_LUANDA_SUPABASE_ENABLED === 'true';
