/**
 * Supabase type placeholder.
 *
 * F09 Reach ships without generated database types so the app works before a
 * Supabase project exists. `any` keeps the client usable with the hand-written
 * migrations in `supabase/migrations`. After linking a project, replace this
 * file with `supabase gen types typescript --local > src/lib/supabase/types.ts`.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Database = any;
