# Huddl post-release backlog

These items are deferred until after the initial release. They do not waive existing security or release gates.

## High priority
- [ ] Track verified Google identity linking for existing legacy accounts before retiring email/password login and recovery. Keep the same user IDs and profiles. Handle users without a matching verified Google email individually.
- [ ] Add account security settings allowing Google-created accounts to set or change a password securely, retaining the same user ID and profile. Verify email/password login afterward.
- [ ] Verify password recovery for Google-created accounts, including same-account retention and expired links.

## Medium priority
- [ ] Phone registration and SMS verification: evaluate provider costs, abuse protection, account linking, recovery and applicable Indian SMS requirements.
- [ ] Pagination for player discovery, chat history and event listings.

## Low priority
- [ ] Reassess database performance and indexes using actual usage data. Address any genuine security defects before release, not in this backlog.
