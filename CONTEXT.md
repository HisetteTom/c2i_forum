# C2I Support Forum Domain Context

This document defines the core domain models, glossary, and business rules for the C2I (Club Informatique de l'ISEN) support forum.

---

## Glossary of Terms

- **C2I**: Club Informatique de l'ISEN. The student IT association at the ISEN engineering school.
- **Junia**: The engineering school group that ISEN belongs to.
- **User (Student / Staff)**: Any user with an email address at `junia.com` or one of its subdomains seeking technical support.
- **Technician**: A member of C2I with moderator and technician status. They answer technical queries, update ticket statuses, and manage categories.
- **Ticket**: A help request submitted by a user describing a technical problem.
- **Comment / Reply**: A message left on a Ticket by a User, Technician, or Admin.
- **Category**: A named classification of a technical issue, managed by Technicians and Admins.
- **Image**: An inline visual artifact embedded in a Ticket or Comment to provide technical context.
- **Report**: A moderation request identifying a Ticket or Comment that may violate forum rules.

---

## Domain Model & Entities

### User

- **ID**: Unique identifier.
- **Email**: Must match `junia.com` or one of its subdomains.
- **Name**: Display name of the user.
- **Role**: Either `STUDENT`, `TECHNICIAN`, or `ADMIN`.
- **CreatedAt**: Timestamp.

### Category

- **ID**: Unique identifier.
- **Name**: Human-readable category name.
- **Slug**: Stable unique identifier used when referring to a Category.
- **Description**: Optional explanation of the category's scope.
- **Lifecycle**: Categories may be active or archived; archived Categories remain attached to historical Tickets but cannot be selected for new Tickets.

### Ticket

- **ID**: UUID used as the public identifier.
- **Title**: Short description of the issue.
- **Body**: Detailed description of the problem (supports Markdown).
- **AuthorId**: Foreign key linking to the User who created it.
- **CategoryId**: Category classification.
- **Status**: Current state of the ticket:
  - `OPEN`: Created, waiting for technician review.
  - `IN_PROGRESS`: A Technician has responded and active support is underway.
  - `RESOLVED`: The issue has been fixed and confirmed.
  - `CLOSED`: Administratively closed after resolution or final disposition.
- **CreatedAt** / **UpdatedAt**: Timestamps.

### Comment (Reply)

- **ID**: Unique identifier.
- **TicketId**: Foreign key linking to the parent Ticket.
- **AuthorId**: Foreign key linking to the User who wrote it.
- **Body**: Markdown content of the reply.
- **IsSolution**: Flag indicating if this reply solved the ticket (optional).
- **CreatedAt** / **UpdatedAt**: Timestamps.

---

## Business & Validation Rules

1.  **Forum Access**: Only authenticated Users with an approved Junia email address can view Tickets and Comments or participate in discussions.
2.  **Email Domain Policy**: Registration and authentication are restricted to `junia.com` and its subdomains.
3.  **Technician Action Permissions**: Only C2I Technicians and Admins can change a Ticket's status; all Technicians and Admins may answer any Ticket.
4.  **Ticket Ownership**: The Ticket author can mark a Comment as the "Solution" while the Ticket is `OPEN` or `IN_PROGRESS`, which automatically updates the Ticket status to `RESOLVED`.
5.  **Account Activation**: A User may access the forum immediately after registering with a valid Junia email address and password; mailbox verification is not required for the MVP.
6.  **Role Assignment**: Self-registration creates a `STUDENT`; only an existing Admin can promote a User to `TECHNICIAN` or `ADMIN`.
7.  **Status Lifecycle**: Tickets follow adjacent transitions `OPEN` → `IN_PROGRESS` → `RESOLVED` → `CLOSED`; the only reopen path is Technician/Admin action from `RESOLVED` or `CLOSED` to `OPEN` or `IN_PROGRESS`.
8.  **Category Management**: Technicians and Admins can manage the set of Categories used to classify Tickets.
9.  **Comment Participation**: Any authenticated User may comment on any Ticket; only the Ticket author can mark a Comment as the solution while the Ticket is active.
10. **Ticket Immutability**: After creation, a Ticket's content and Category cannot be edited or deleted; corrections are captured through Comments, while status remains managed separately.
11. **Comment Ownership**: Comment authors may edit or delete their own Comments after posting; author deletion leaves a redacted entry in the discussion.
12. **Solution Integrity**: A Ticket has at most one active solution Comment; the Ticket author may clear or replace it, and an active solution Comment cannot be deleted or have its body changed until cleared.
13. **Category Lifecycle**: Categories are archived rather than deleted; archival preserves historical Ticket classifications and prevents selection for new Tickets.
14. **Staff Response Transition**: The first Comment from a Technician or Admin changes an `OPEN` Ticket to `IN_PROGRESS` automatically; later Comments do not change its status.
15. **Content Safety**: Ticket and Comment bodies support Markdown formatting, but executable or unsafe embedded content is not part of the forum’s authored content.
16. **Authentication Lifecycle**: The MVP supports account registration, sign-in, session lookup, sign-out, and session revocation; password recovery is deferred until an email-delivery path exists.
17. **Initial Administration**: A fresh forum is initialized through an explicit operator-controlled bootstrap that establishes the first Admin; no account gains elevated privileges implicitly.
18. **Ticket Categorization**: Every Ticket must have one active Category at creation; normal Ticket creation begins after the taxonomy has been configured.
19. **Content Bounds**: Ticket titles are limited to 160 characters; Ticket and Comment bodies are limited to 20,000 characters and must contain non-whitespace content.
20. **Category Identity**: Each Category has a stable unique slug for API references; changing its display name does not change the slug.
21. **Image Bounds**: A Ticket or Comment may include up to five JPEG, PNG, WebP, or GIF Images, each no larger than 10 MB; Images are private authenticated assets and external image URLs are not allowed.
22. **Moderation**: Admins may soft-remove abusive Comments or soft-hide abusive Tickets while preserving audit records; Technicians may submit Reports for Admin review. Moderated content is excluded from normal forum feeds.

23. **Closed Discussion Boundary**: `CLOSED` Tickets are read-only; `RESOLVED` Tickets may receive follow-up Comments, while a Technician/Admin must reopen a closed Ticket before discussion resumes.
24. **Abuse Protection**: The forum uses layered automated abuse protection without CAPTCHA; normal submissions publish immediately, while rate-limited or high-confidence suspicious activity may be throttled, temporarily restricted, or held for Admin review. Held content is visible only to its submitter and Admins until approved.
25. **Moderation Queue**: Admins can review held content and Reports, then approve, reject, or soft-remove them through the forum; rejected submitters see a generic policy reason while the private audit record is retained.
26. **Image Safety**: Images are validated by their actual content and dimensions, then sanitized before becoming visible; declared browser MIME types alone are insufficient.
27. **Role Administration**: Admins may promote or demote Users, but the forum must always retain at least one Admin.
28. **Notifications**: The MVP has no outbound or persisted notification system; Users and staff discover activity through the authenticated forum views.
29. **Ticket Activity Time**: A Ticket's `updatedAt` reflects meaningful activity, including status changes, Comments or Images, and moderation changes; it supports recent-activity ordering.
30. **User Privacy**: Ticket and Comment views expose display name and role, not email; email is limited to the User's own session/profile and secured Admin user management.
31. **Report Classification**: Each Report has a required fixed reason and may include optional explanatory detail so Admins can triage consistently without losing context.
32. **Password Policy**: Account registration requires a password of at least eight characters; passphrases are accepted without additional composition requirements.
33. **Auditability**: Status changes and moderation decisions record the responsible User, transition or decision, and time; the detailed history is available to staff.
34. **Image Retention**: Unattached Images remain private in quarantine for 24 hours before cleanup; Images belonging to soft-removed content are also removed from normal access.
35. **Image Access**: Authenticated image URLs are short-lived, expiring after one hour; access is refreshed through the forum API when needed.
36. **Language Support**: The forum provides French and English interface/system content; Users may choose their language, with browser preferences used as the initial default. User-authored Tickets and Comments remain in their original language.
37. **Category Language**: Each Category has one Admin-defined display name and description; the values are shown unchanged in both supported interface languages.
