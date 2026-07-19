Status: ready-for-human

## What to build

Deliver runtime Category setup for the authenticated forum. A fresh environment starts with no Categories, an operator establishes the first Admin, and Technicians/Admins can create, rename, describe, and archive Categories through secured API and web surfaces. Active Categories are available to Users for Ticket creation and filtering.

## Acceptance criteria

- [x] A controlled bootstrap path establishes the first Admin without elevating the first registered User implicitly.
- [x] Category data supports a unique stable slug, one Admin-defined display name, optional description, active state, and archived state.
- [ ] A fresh database has no seeded Categories and cannot create a normal Ticket until at least one active Category exists. Ticket creation is delivered by issue 04.
- [x] Authenticated Users can list active Categories; only Technicians/Admins can create, rename, describe, or archive them.
- [ ] Archiving preserves historical references and prevents selection for new Tickets; hard deletion is unavailable. Historical Ticket references are delivered by issue 04.
- [x] Category API errors use stable structured codes for invalid slugs, duplicate slugs, missing Categories, and forbidden actions.
- [x] The web UI provides the staff Category setup/management flow and the User-facing active Category list.
- [ ] HTTP integration tests cover first-Admin bootstrap, role authorization, empty taxonomy, slug stability, archive behavior, and historical references. Historical-reference coverage is delivered by issue 04.

## Blocked by

- `.scratch/c2i-support-forum/issues/01-authenticated-forum-entry.md`
- `.scratch/c2i-support-forum/issues/04-ticket-creation-and-drafts.md`
