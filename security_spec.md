# MERSAD Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Identity & Email Verification**: Every read/write on operational collections (`users`, `businesses`, `discoveryJobs`, `auditLogs`) requires `request.auth != null` and `request.auth.token.email_verified == true`.
2. **Strict Ownership**: Every document in `businesses`, `discoveryJobs`, and `auditLogs` must carry `ownerId == request.auth.uid`. Users can never read, list, update, or delete records belonging to another UID.
3. **Parent-Child Master Gate**: Subcollections `/businesses/{businessId}/notes/{noteId}` and `/businesses/{businessId}/statusHistory/{historyId}` must verify via `get(...)` that the parent `/businesses/{businessId}` document exists and belongs to `request.auth.uid`.
4. **PII Isolation**: User email is isolated in `/users/{userId}/private/info` and strictly readable/writable only by `request.auth.uid == userId`.
5. **Temporal Integrity & Immutability**: `createdAt` must equal `request.time` on creation and remain unchanged on updates; `updatedAt` must equal `request.time` on creates and updates; `ownerId` is immutable.
6. **Terminal State Locking**: Once a `discoveryJobs` document reaches a terminal status (`completed`, `cancelled`, `failed`), subsequent client updates are denied.
7. **Shadow Field & Type Rejection**: Every entity enforces `keys().hasAll(...)` and `keys().hasOnly(...)` on creation, `affectedKeys().hasOnly(...)` on action-branched updates, strict string `.size()` bounds, regex `isValidId()` checks on document IDs, and bounded array limits.

## 2. "Dirty Dozen" Adversarial Payloads
1. Unauthenticated read or list on `/businesses`.
2. Authenticated read/write with `email_verified == false`.
3. Creating a `/businesses/{id}` document with `ownerId` spoofed to another UID.
4. Creating a `/businesses/{id}` document with a ghost field (`isAdmin: true` or `shadowFlag: 1`).
5. Creating a `/businesses/{id}` document with an oversized ID (> 128 chars or invalid characters).
6. Creating a `/businesses/{id}` document with `createdAt` forged to a past client timestamp (`createdAt != request.time`).
7. Updating a `/businesses/{id}` document to change `ownerId` or `createdAt`.
8. Updating a `/businesses/{id}` document with a forbidden `opportunityScore` (> 100 or < 0) or invalid `leadStatus`.
9. Updating a `/businesses/{id}` document with an oversized `tags` array (> 15 items) or non-string first element.
10. Creating a `/businesses/{businessId}/notes/{noteId}` under a parent business owned by a different user.
11. Modifying a `discoveryJobs/{jobId}` record after its status has reached `'completed'`.
12. Deleting an immutable `statusHistory` or `auditLogs` record.
