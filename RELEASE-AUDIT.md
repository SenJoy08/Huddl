# Huddl V2.0 Release Readiness Audit
Date: 2026-11-30
Baseline: aedecd27412451d023fb7b6954b8aee415e4377e
Branch: v2-migration-reconciliation
PR: https://github.com/SenJoy08/Huddl/pull/1

## Campus release guardrails

The release migration is `20261220154327_campus_release_guardrails.sql`. It redacts private previews and decline notifications, changes future function grants, validates profile handle changes, adds chat and request limits, and uses confirmed attendance to calculate reputation. The matching client uses the paged discovery RPC and should be released alongside the migration.

Huddl-V3 is production. Use a separate test project for writes. Verify the pending migration list, the hosted password minimum, and the production deployment before closing the release. Retain the existing Google provider, Auth hook, redirect URLs and SMTP configuration.

The Vercel adapter is pinned in the lockfile so the production build and CI audit use the same dependencies. The scoped archive-library override replaces the vulnerable version selected by the adapter's dependency tree. Review the override when that upstream dependency upgrades.

## Google-only account creation for the initial release

`/login` is the Google-first entry point for new and returning users. `/signup` redirects there. Existing email/password users can expand the legacy sign-in section and request a password reset. The browser still uses Supabase-managed PKCE. The account's saved sports setup determines whether it opens onboarding. No existing account or identity rows are changed by the migration.

### Activate on staging after approval

Set `$stagingProjectRef` to the verified staging project reference. With Supabase CLI 3.5.0, review the migration ledger and dry-run output. The new migration is `20261206001944_restrict_public_registration_to_google.sql`. The three preceding refactor migrations can also appear if staging still needs them. Investigate any other differences before approving the push.

```powershell
supabase migration list "--remote=$stagingProjectRef"
supabase db push "--remote=$stagingProjectRef" --dry-run --skip-vault
supabase db push "--remote=$stagingProjectRef" --skip-vault
supabase migration list "--remote=$stagingProjectRef"
```

After the database push, make the following changes in the staging Supabase dashboard. Prefer these targeted changes over `supabase config push`, which can apply unrelated local Auth settings. [Supabase CLI v3 migration guide](https://supabase.com/docs/guides/local-development/cli/migrating-to-v3)

1. In **Authentication → Sign In / Providers**, leave **Allow new users to sign up** enabled. Keep **Email** enabled with email confirmation and leave the existing SMTP configuration and templates in place for legacy recovery. Keep **Phone**, **Allow anonymous sign-ins**, and **Allow manual linking** off. Google should be the only enabled external registration provider.
2. In **Authentication → Sign In / Providers → Google**, verify the enabled provider and its existing credentials. In Google Cloud, the authorized redirect URI must match the Supabase callback shown there, typically `https://plyxzlcviczodyhchaev.supabase.co/auth/v1/callback`. In **Authentication → URL Configuration**, allow the staging app's exact `/auth/callback` and `/reset-password` URLs. [Supabase Google OAuth](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)
3. In **Authentication → Auth Hooks**, enable **Before User Created** with type **Postgres**. Select schema `private` and function `require_google_registration`. Its URI is `pg-functions://postgres/private/require_google_registration`. Confirm it is active before serving the matching Preview build. The hook uses Auth-generated provider metadata and grants execution to the Auth service role. [Supabase Auth Hooks](https://supabase.com/docs/guides/auth/auth-hooks/before-user-created-hook)
4. Verify a new Google user completes onboarding, then returns to their original profile on the next sign-in. Separately record the ID of an existing, confirmed legacy test account and sign in with Google using the same verified email. Confirm the user ID is identical, the Google identity is attached, and there is still one profile with the same saved data. Use Supabase's automatic linking and leave legacy login and recovery available. [Supabase identity linking](https://supabase.com/docs/guides/auth/auth-identity-linking)
5. Test cancellation and verify the public email signup API rejects creation with the hook message. Confirm legacy password sign-in and SMTP recovery using staging test accounts.

### Local evidence

Supabase CLI v3 replayed the migrations in a disposable stack with the hook active. The live local Auth API rejected password and OTP email creation, phone registration, and anonymous registration. Legacy password sign-in, logout, Mailpit delivery and single-use PKCE recovery passed. All four integration results, 62 pgTAP assertions, database lint and advisors, 22 app regressions, Svelte check, build and npm audit passed. A 360 px Edge smoke test passed for the redirect, legacy sign-in UI, logout, and mocked Google PKCE cancellation, errors, onboarding and returning-user profile reuse. The browser test used synthetic local sessions. Genuine hosted Google OAuth and same-email identity linking remain staging gates.


## December 6 refactor verification

The feature branch was synchronized at `84dd16bacb230a344610cddc3abb02dd0c60399c`. The pre-refactor release gates below remain the staging and production checklist. The post-release backlog remains in `POST-RELEASE-BACKLOG.md`.

### Frontend and authentication

- The root route went from 3,118 to 93 lines. It loads the account, determines onboarding, and mounts a workspace keyed by authenticated user ID. `src/lib/features/HuddlWorkspace.svelte` coordinates navigation, shared datasets and cross-feature actions.
- Feature views cover discovery, event details and join requests, create/edit, friends, statistics, profile and sports editing, account and notification settings, notifications, chat and ratings. The shared sheet keeps the existing backdrop and transition timings. Existing cards, detail/participant panels, navigation and icons are reused. Discovery, calendar controls, chat and ratings own their feature state. Data access is in `src/lib/data/`.
- Password recovery requires a successful single-use PKCE exchange and a recovery auth event for the same token. The update uses an isolated client tied to the verified account. The ordinary signup and Google PKCE callback keeps browser-managed exchange. Local email confirmation and recovery passed. Staging still needs the real Google signup/login, returning-user onboarding, email-first linking, SMTP delivery, expired email links and password policy checks.

### Authorization model and migrations

| Migration | Change |
| --- | --- |
| `20261205224115_restrict_huddl_write_and_private_membership.sql` | Restricts notification updates to `read` plus recipient RLS. Removes direct event and related metadata/team writes, retains guarded creation/editing RPCs, removes obsolete write policies, and hides private member identities while returning a preview count. |
| `20261205224117_save_profile_sports_atomically.sql` | Replaces sports in one authenticated transaction, with per-profile locking and full catalogue/duplicate validation. Keeps unchanged rows and supports clearing a completed profile. Onboarding fills missing legacy rows in the same transaction and preserves existing settings. Backfills the sports setup marker for profiles with saved sports. |
| `20261205225305_harden_realtime_and_transactional_ratings.sql` | Restricts notification actor UUIDs and private esports free text. Limits Realtime publication columns and publishes inserts and updates only. Routes chat sends through a membership-checked RPC and applies ratings, attendance and the host marker together. |

The clean replay confirmed RLS on all 21 public tables, no anonymous table access in the evaluated grants, and no anonymous execution of public or private definer functions. The only authenticated direct table writes in the examined grants are profile fields on the caller's own row and notification read state on the recipient's own rows. Catalogues are read-only. Public player profile fields and sports stay readable. Contact details use an own-profile RPC or the configured visibility rules. Public event metadata and private preview fields stay available through their existing discovery flow. Private location, description, host identity, membership and chat require the applicable role. Sport and esports writes go through transactional RPCs. Ratings and friendship use caller identity from PostgreSQL auth claims.

The local catalog showed 22 authenticated-executable public definer functions and 8 authenticated-executable definer functions in the non-exposed private schema. Elevated execution is used for guarded writes, protected fields and non-recursive policy helpers. Review hosted advisor results against the deployed definitions and exposed schema configuration after migration. The final local security/performance advisor run reported no warning-or-higher findings. Supabase documents that Realtime does not apply RLS to deletes, which is why the app publication excludes them. [Supabase Postgres Changes](https://supabase.com/docs/guides/realtime/postgres-changes)

A staging catalog read found 21 public tables with RLS, zero tables with anonymous access in the evaluated grants, 59 public policies, 17 authenticated-callable public definer functions, and 62 recorded migrations through `20261127100000`. It also confirmed the old authenticated table-wide notification UPDATE and event INSERT grants. The production catalog connection timed out. The refactor migrations were applied only to temporary local stacks.

### Validation

| Check | Result |
| --- | --- |
| `npm ci`, `npm run check`, `npm test`, `npm run build`, `npm audit --audit-level=low` | Clean install in a temporary copy, because the original checkout's running Vite process held a native dependency open. Svelte check reported zero errors and warnings. The 22 existing regressions passed, the production build completed, and npm reported zero known vulnerabilities. |
| Clean local migration replay and migration dry run | All repository migrations replayed on a separate Supabase PostgreSQL 17 stack. A local push dry run identified the pending migration before applying it to a disposable stack. |
| Database lint, advisors and pgTAP | Public/private lint passed, advisors reported no warning-or-higher findings, and all 55 pgTAP assertions passed. The suite includes actor/column grants, private previews, member access, rating permission and rollback, and sports retention, empty replacement, validation and rollback. |
| Local Auth, PostgREST and Realtime integration | Three test results passed. Synthetic accounts verified private event request approval, denied cross-account writes, retained notification read access, phone visibility, atomic sports saves, capacity under concurrent joins, esports masking, and chat delivery to the authorized member only. Mailpit verified email confirmation, PKCE replay rejection, expired callback handling with an existing account, and recovery password change. |
| 360 px Edge browser smoke | Email login and onboarding, discovery, public event join, chat send and persistence, create sheet, calendar and time wheel, horizontal overflow check, expired recovery with an active account, and logout passed. |

### Manual staging deployment

Use Supabase CLI 3.5.0 from the updated branch. Obtain approval before the write command. Check the migration ledger and confirm the dry run lists exactly the three migrations above. Apply schema changes before serving the corresponding Preview build. Old tabs can still hold bundles that call retired write RPCs and select retired columns, so perform the two steps together and reload existing tabs.

```powershell
supabase migration list "--remote=$stagingProjectRef"
supabase db push "--remote=$stagingProjectRef" --dry-run --skip-vault
supabase db push "--remote=$stagingProjectRef" --skip-vault
supabase migration list "--remote=$stagingProjectRef"
supabase db advisors "--remote=$stagingProjectRef" --type all --level warn
```

For the local suite, start a clean, separately named Supabase stack from a temporary copy of `supabase/`. Enable email confirmation in that temporary config and allow the local callback origin `http://127.0.0.1:5191`. Use the isolated stack's API URL, publishable key, server-only test key, and Mailpit URL as `HUDDL_TEST_URL`, `HUDDL_TEST_KEY`, `HUDDL_TEST_ADMIN_KEY` and `HUDDL_TEST_MAIL_URL`. Keep the server-only key in the test process environment.

```powershell
supabase test db --workdir $testWorkdir --stack $testStack
supabase db lint --workdir $testWorkdir --stack $testStack --schema public,private --fail-on error
node --test supabase/integration/huddl.mjs
```

Verify real Android/iOS browsers, live Google and email-first account linking, notification delivery/preferences, private event workflows with three accounts, event completion/ratings, and chat reconnect on Preview before release. Reconcile production history and take a recoverable backup as part of the separate production approval.


## Evidence and limitations
User reports local build and previous functional checks passing (friends, chat, profile, settings and stats). Authentication email delivery and password change have not been demonstrated. This is a targeted repository and prior QA review, not a fresh full runtime or database security audit. Hosted project state and migration history have not been verified. The branch contains 62 migration files, one regression test file, and no GitHub Actions workflow at the baseline.

## Release gates
- [ ] Legacy password recovery, including expired links, PKCE handling, existing-session edge cases, and retry behaviour.
- [ ] Event lifecycle: edit, cancel, complete, leave, capacity and concurrent joins.
- [ ] Ratings: host-only attendance, participant star ratings, partial submissions and retry, stats consistency.
- [ ] Discovery: search, filters, sorting, empty states, stale events.
- [ ] Notifications: delivery, preferences, read state, expected read-history behaviour (currently unread-only).
- [ ] UI: desktop, narrow mobile, Android/iOS browser, keyboard, error/loading states and connection loss.
- [ ] GitHub CI: clean install, Svelte check, tests, production build; targeted additional tests as needed.
- [ ] Audit dependencies and complete Git history for credentials.
- [ ] Reconcile migration history against hosted staging; inspect pending migrations and run dry-run before applying. Never reset hosted databases.
- [ ] Staging security: test unauthenticated access, cross-account access, private event details, profile contacts, chat membership, direct table writes, RPC permissions.
- [ ] Configure Vercel Preview with staging project URL and publishable key; never expose service-role keys.
- [ ] Verify staging Auth redirects, Google-only creation, automatic linking, and legacy SMTP recovery with test accounts.
- [ ] Update deployment documentation with verified configuration and recovery steps.
- [ ] Back up production and verify migration compatibility; plan rollback (application rollback alone cannot reverse schema changes).
- [ ] Obtain explicit production release approval; apply compatible production migrations, merge PR, deploy, verify domain/HTTPS and smoke test.

## Scope control
Freeze new features. Pagination improvements (chat, discovery, event listings), larger architectural refactors and cosmetic changes without functional impact can be deferred. Production changes and PR merge require explicit approval. The release is not certified until staging checks pass.

## Immediate next step
Use the Google-only staging activation checklist above. Keep the previous refactor release gates in scope for Preview verification.
