# Security Specification — EPA SLEP Aconcagua (Suspensiones 2027)

## 1. Data Invariants
1. Only authenticated users with verified institutional Google emails (`@edu.slepaconcagua.gob.cl` and `email_verified == true`) can read or write any protected document.
2. Bootstrapped Encargada (`maira.serrano.ponce@edu.slepaconcagua.gob.cl`, verified) and users present in `/admins/{uid}` have full administrative access.
3. Users cannot create or mutate their own `/admins/{uid}` or `/directorProfiles/{uid}` records (zero self-assigned privileges).
4. A Director assigned to `gardenId` in `/directorProfiles/{uid}` may ONLY read/list `/suspensionRecords` where `resource.data.gardenId == profile.gardenId` and may ONLY update `['evidence', 'planning', 'updatedAt']` on records for her assigned garden.
5. Every document ID matches `^[a-zA-Z0-9_\-]+$` (<= 128 chars).
6. Every timestamp (`createdAt`, `updatedAt`) is strictly validated against `request.time`.
7. Attachment maps (`evidence`, `planning`) are strictly bounded (no raw base64 blobs stored inside Firestore documents).
8. `accessRequests/{userId}` can only be created by the authenticated owner with `status == 'pending'`, cannot be elevated by the user, and PII is isolated from non-owners/non-admins.

## 2. Dirty Dozen Adversarial Payloads
1. Unauthenticated read/write to `/suspensionRecords`.
2. Verified `@gmail.com` user attempting to read `/gardens` or create `/accessRequests`.
3. Spoofed admin email with `email_verified: false` attempting admin write.
4. Non-admin user creating `/admins/{ownUid}` to escalate privileges.
5. Non-admin user creating `/directorProfiles/{ownUid}` to assign themselves to Millahue.
6. Non-admin user submitting `/accessRequests/{ownUid}` with `status: 'approved'`.
7. Director A attempting `list` on `/suspensionRecords` without scoping to `gardenId == Director A's garden`.
8. Director A attempting to modify `reason` or `date` on her own garden's suspension record (shadow update outside `['evidence', 'planning', 'updatedAt']`).
9. Director A attempting to attach a 1MB ghost field or `isVerified: true` on `/suspensionRecords/{id}`.
10. Admin/Director injecting a 1.5KB malformed document ID into `/suspensionRecords/{badId}`.
11. Client supplying a forged `createdAt` or `updatedAt` timestamp != `request.time`.
12. Non-admin reading another user's `/accessRequests/{otherUid}` or `/directorProfiles/{otherUid}` (PII leak).
