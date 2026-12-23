# Huddl Supabase Backend

The Supabase backend is now live and is the production data source for the Svelte 5 frontend.

## Current architecture

`events` is the generic object. Event categories are data-driven through `event_types`:

- `sport`
- `esports`
- `gathering`
- `other`

Type-specific information lives in dedicated one-to-one tables:

- `event_sports`
- `event_esports`
- `event_gatherings`

Shared systems remain reusable across event types:

- membership
- join requests
- chat
- friends
- notifications
- ratings/attendance
- teams

The five skill levels are:

1. Beginner
2. Amateur
3. Intermediate
4. Seasoned
5. Professional

## Production hardening already applied

The live project currently has RLS enabled across the application tables, authenticated RPC permissions hardened, realtime enabled for the event/social tables, and public player statistics exposed through a dedicated RPC.

Private profile contact fields are not selectable by authenticated clients. The public `profiles` API exposes only the public profile columns, while the signed-in user's phone/contact-visibility settings are read through a locked RPC backed by a private `SECURITY DEFINER` helper.

The public player statistics RPC includes both regular sports and esports activity.

## Migrations and verification

The checked-in migrations rebuild Huddl from an empty Supabase database. GitHub CI starts a clean local stack and runs the SQL authorization tests.

Use forward migrations for changes. Before a hosted release, compare the target migration ledger and confirm that a dry run lists only the intended migration files. Apply the schema and deploy the matching application together when a client depends on a new RPC.

Secure password changes are enabled in the local Auth configuration. Before a coordinated hosted rollout, verify the same setting on the target Auth project and test password changes and recovery using staging email delivery.
