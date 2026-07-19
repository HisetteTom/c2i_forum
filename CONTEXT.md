# C2I Support Forum Domain Context

This document defines the core domain models, glossary, and business rules for the C2I (Club Informatique de l'ISEN) support forum.

---

## Glossary of Terms

- **C2I**: Club Informatique de l'ISEN. The student IT association at the ISEN engineering school.
- **Junia**: The engineering school group that ISEN belongs to.
- **User (Student / Staff)**: Any user with a valid Junia email address (`*junia.com`) seeking technical support.
- **Technician**: A member of C2I with moderator and technician status. They answer technical queries, update ticket statuses, and manage categories.
- **Post / Ticket**: A help request submitted by a user describing a technical problem.
- **Comment / Reply**: A message left on a Post by a student, C2I technician, or external affiliate.
- **Category**: The classification of a technical issue (e.g., `WiFi`, `Software`, `Hardware`, `School Accounts`).

---

## Domain Model & Entities

### User

- **ID**: Unique identifier.
- **Email**: Must match the domain pattern `*junia.com`.
- **Name**: Display name of the user.
- **Role**: Either `STUDENT`, `TECHNICIAN`, or `ADMIN`.
- **CreatedAt**: Timestamp.

### Post (Ticket)

- **ID**: Unique identifier.
- **Title**: Short description of the issue.
- **Body**: Detailed description of the problem (supports Markdown).
- **AuthorId**: Foreign key linking to the User who created it.
- **CategoryId**: Category classification.
- **Status**: Current state of the ticket:
  - `OPEN`: Created, waiting for technician review.
  - `IN_PROGRESS`: A technician has responded or assigned the ticket.
  - `RESOLVED`: The issue has been fixed and confirmed.
  - `CLOSED`: Ticket closed without a direct fix.
- **AssignedTechnicianId**: ID of the technician currently handling the ticket (optional).
- **CreatedAt** / **UpdatedAt**: Timestamps.

### Comment (Reply)

- **ID**: Unique identifier.
- **PostId**: Foreign key linking to the parent Post.
- **AuthorId**: Foreign key linking to the User who wrote it.
- **Body**: Markdown content of the reply.
- **IsSolution**: Flag indicating if this reply solved the ticket (optional).
- **CreatedAt**: Timestamp.

---

## Business & Validation Rules

1.  **Email Domain Policy**: Registration and authentication are restricted to email addresses containing `junia.com` (e.g. `@student.junia.com`, `@ext.junia.com`, `@junia.com`).
2.  **Technician Action Permissions**: Only C2I Technicians and Admins can change a ticket's status (e.g., marking it as `RESOLVED` or `IN_PROGRESS`) or assign a ticket.
3.  **Ticket Ownership**: The ticket author can mark a comment as the "Solution", which automatically updates the ticket status to `RESOLVED`.
