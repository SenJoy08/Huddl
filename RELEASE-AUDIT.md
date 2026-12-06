# Huddl V2.0 Release Readiness Audit
Date: 2026-11-30
Baseline: aedecd27412451d023fb7b6954b8aee415e4377e
Branch: v2-migration-reconciliation
PR: https://github.com/SenJoy08/Huddl/pull/1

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
supabase migration list --remote=plyxzlcviczodyhchaev
supabase db push --remote=plyxzlcviczodyhchaev --dry-run --skip-vault
supabase db push --remote=plyxzlcviczodyhchaev --skip-vault
supabase migration list --remote=plyxzlcviczodyhchaev
supabase db advisors --remote=plyxzlcviczodyhchaev --type all --level warn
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
- [ ] Local password recovery and signup confirmation, including expired links, PKCE handling, existing-session edge cases, and retry behaviour.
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
- [ ] Configure staging Auth redirects and SMTP; verify delivery and complete online two-account QA.
- [ ] Update deployment documentation with verified configuration and recovery steps.
- [ ] Back up production and verify migration compatibility; plan rollback (application rollback alone cannot reverse schema changes).
- [ ] Obtain explicit production release approval; apply compatible production migrations, merge PR, deploy, verify domain/HTTPS and smoke test.

## Scope control
Freeze new features. Pagination improvements (chat, discovery, event listings), larger architectural refactors and cosmetic changes without functional impact can be deferred. Production changes and PR merge require explicit approval. The release is not certified until staging checks pass.

## Immediate next step
Run local Supabase status, identify the local email testing URL, verify recovery email and link in the requesting browser, then complete the remaining local functional checks. The local config currently disables signup email confirmations, so a genuine confirmation-required test needs a controlled local configuration or staging.
