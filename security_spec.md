# Security Specification — Syria Smart Agriculture & Climate Forecasting Platform

## 1. Data Invariants
1. **Super Admin Exclusivity**: Only an authenticated user with `email_verified == true` and `email.lower() == 'a.r.r.orroro@gmail.com'` holds Super Admin authority (`isSuperAdmin()`).
2. **PII Isolation**: Private fields (`phone`, `ownerEmail`, `visitorPhone`) live strictly in `registrations/{regId}` and `chatThreads/{threadId}` where reads (`get` and `list`) are restricted to the document owner/participant or Super Admin. Public `mapMarkers/{markerId}` exposes only public directory fields (`displayName`, `governorateId`, `localityAddress`, `crop`, `lat`, `lng`).
3. **Self-Assigned Role Prevention**: Users cannot create `approvedRoles/{uid}` or set `status: 'approved'` on `registrations/{regId}`. Only `isSuperAdmin()` can approve registrations, publish `mapMarkers`, or write `approvedRoles`.
4. **Master Gate on Chat Messages**: Subcollection `chatThreads/{threadId}/messages/{messageId}` strictly validates parent thread ownership (`creatorUid`, `targetOwnerUid`, or `isSuperAdmin()`) via `get(...)`.
5. **Temporal Integrity & Immutability**: `createdAt` and `ownerUid`/`creatorUid`/`senderUid` cannot be forged or mutated after creation.
6. **Anonymous Visitor Radar Privacy**: `visitorSessions/{sessionId}` stores zero PII (only random `sessionId`, `governorateId`, `dayKey`, normalized `trafficSource`/`referrerHost`, boolean engagement flags, `lastAction`, `visitedAt`, `lastSeenAt`); `trafficSource`, `referrerHost`, and `visitedAt` are immutable after creation; reads (`get`, `list`) and `delete` are strictly restricted to `isSuperAdmin()`.
7. **Anonymous Visitor Feedback Integrity**: `visitorFeedback/{feedbackId}` allows one-time anonymous `create` bound to `feedbackId == sessionId` with `rating` strictly `1..5` integer, optional `note` bounded to 400 chars, valid Syrian `governorateId`, and `createdAt == request.time`; all reads (`get`, `list`), `update`, and `delete` are strictly restricted to `isSuperAdmin()`.
8. **Admin Identity Anti-Spoofing**: Non-admin users cannot set `senderRole: 'admin'` on `chatThreads/{threadId}/messages` or submit a forged `ownerEmail` differing from `request.auth.token.email` on `registrations`.
9. **User Directory Privacy**: `users/{userId}` allows a verified user to `get`, `create`, and `update` strictly their own record matching `request.auth.uid` and `request.auth.token.email` (with immutable `createdAt`, `uid`, `email`); `list` and `delete` are strictly restricted to `isSuperAdmin()`.
10. **Confidential Financial Records Isolation**: `financialRecords/{recordId}` is strictly isolated to `isSuperAdmin()` (`a.r.r.orroro@gmail.com` with `email_verified == true`) for all operations (`get`, `list`, `create`, `update`, `delete`), with strict schema validation and non-negative numeric bounds.
11. **Public Jury Snapshot Zero-PII Guarantee**: `publicStats/jurySnapshot` allows public `get` strictly for aggregated numeric metrics (no emails, names, phones, UIDs, or financial records), blocks `list`, and restricts all writes (`create`, `update`, `delete`) exclusively to `isSuperAdmin()`.

## 2. Dirty Dozen Attack Payloads (Must Return PERMISSION_DENIED)
1. **Unverified Admin Email Spoof**: Token with `email: 'a.r.r.orroro@gmail.com'`, `email_verified: false` attempts to update `registrations/{id}` to `status: 'approved'`.
2. **Privilege Escalation on Registration Create**: Authenticated non-admin attempts to create `registrations/{id}` with `status: 'approved'`.
3. **Shadow Field Injection**: Authenticated user creates `registrations/{id}` with extra field `isAdmin: true`.
4. **Cross-Owner Registration Read**: User B attempts `get` or `list` on `registrations/{regA}` owned by User A.
5. **Direct MapMarker Spoofing**: Non-admin farmer attempts to create `mapMarkers/{id}` directly without Super Admin approval.
6. **ApprovedRole Self-Grant**: Non-admin user attempts to write `approvedRoles/{theirUid}`.
7. **Unauthorized Advisory Publication**: Unapproved user attempts to create `advisories/{id}` with `isPublished: true`.
8. **Chat PII Scraping**: User C attempts `list` on `chatThreads` where `creatorUid == UserA`.
9. **Orphaned / Cross-Thread Chat Message**: User C attempts to write to `chatThreads/{threadA}/messages/{msgId}`.
10. **Forged Timestamp / Future Injection**: User submits `registrations/{id}` with client-supplied past timestamp instead of `request.time`.
11. **Oversized ID Poisoning**: User attempts to write `registrations/${'a'.repeat(300)}`.
12. **DataHub Hijack**: Non-admin attempts to overwrite `appSettings/dataHub` with malicious `tableauUrl`.
13. **Visitor Radar Scraping & Injection**: Unauthenticated or non-admin user attempts `get`/`list`/`delete` on `visitorSessions`, writes an unknown `governorateId` or `trafficSource`, injects extra PII fields, or mutates `visitedAt`/`trafficSource`.
14. **Feedback Abuse & Scraping**: Unauthenticated or non-admin user attempts `get`/`list` on `visitorFeedback`, submits `rating: 6` or `rating: 0`, overwrites an existing session's feedback (`update`), or injects shadow fields.
15. **Admin Impersonation in Chat & Registrations**: Non-admin user attempts to create a chat message with `senderRole: 'admin'` or a registration with `ownerEmail: 'a.r.r.orroro@gmail.com'`.
16. **User Directory Scraping & Email Spoofing**: Non-admin user attempts `list` on `users`, reads/writes another user's `users/{otherUid}`, or creates `users/{theirUid}` with a forged email or backdated `createdAt`.
17. **Confidential Financial Ledger Access**: Any unauthenticated visitor or verified non-admin user attempts `get`, `list`, `create`, `update`, or `delete` on `financialRecords/{recordId}`, or injects negative amounts/shadow fields.
18. **Jury Snapshot Tampering**: Non-admin user attempts to overwrite `publicStats/jurySnapshot` or list `publicStats`, or injects PII fields into the snapshot.
