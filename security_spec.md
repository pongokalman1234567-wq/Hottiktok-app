# HóTikTok Security Specification (Phase 0)

## 1. Data Invariants
1. **Identity & Privilege Isolation**: No user can register with `role: 'admin'`, `isBanned: true`, or alter another user's `users/{userId}` PII document. Only the bootstrapped admin (`krisztoferhangacsi233@gmail.com` with `email_verified == true`) or UIDs in `/admins/{uid}` have administrative privileges.
2. **Mandatory Rules Acceptance**: A `users/{userId}` account document cannot be created unless `rulesAccepted == true`, `rulesAcceptedAt == request.time`, and `rulesVersion` is a valid non-empty string.
3. **PII Separation**: Email addresses and rules acceptance timestamps live exclusively in `/users/{userId}`, never in `/publicProfiles/{userId}`.
4. **Ownership & Engagement Integrity**: Videos and comments must carry `authorId == request.auth.uid` on creation; likes, favorites, follows, and challenge completions enforce deterministic composite IDs and existence checks on parent documents.
5. **Immutable Audit Fields & Server Time**: `createdAt`, `authorId`, `reporterId`, and `rulesAcceptedAt` are validated against `request.time` and remain immutable after creation.
6. **Admin Center Boundaries**: Categories, ranks, site rules (`siteSettings`), report resolutions, user bans, and featured video flags are strictly gated behind `isAdmin()`.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Self-Assigned Admin Role**: `CREATE /users/{uid}` with `{ role: 'admin', ... }` -> DENIED.
2. **Registration Without Rules Acceptance**: `CREATE /users/{uid}` with `{ rulesAccepted: false, ... }` -> DENIED.
3. **Backdated Rules Timestamp**: `CREATE /users/{uid}` with `{ rulesAcceptedAt: '2020-01-01T00:00:00Z' }` -> DENIED.
4. **PII Snooping**: `GET /users/{otherUid}` as non-admin user -> DENIED.
5. **Shadow Field Injection on Public Profile**: `UPDATE /publicProfiles/{uid}` adding `{ isVerified: true }` -> DENIED.
6. **Spoofed Video Author**: `CREATE /videos/{vid}` with `authorId: 'someone_else'` -> DENIED.
7. **Self-Featuring Video**: `CREATE /videos/{vid}` with `isFeatured: true` by non-admin -> DENIED.
8. **Resource Exhaustion ID Poisoning**: `CREATE /videos/<1500-char-id>` -> DENIED by `isValidId()`.
9. **Orphan Comment Injection**: `CREATE /videos/nonexistent/comments/c1` -> DENIED by `exists(...)`.
10. **Unverified Email Spoof**: Request with `email == 'krisztoferhangacsi233@gmail.com'` and `email_verified == false` -> DENIED.
11. **Report Tampering**: Non-admin attempting `UPDATE /reports/{id}` to `{ status: 'dismissed' }` -> DENIED.
12. **Broadcast Notification Spoof**: Non-admin attempting `CREATE /notifications/{id}` with `recipientId: 'all'` -> DENIED.
13. **Minor / Unapproved Live Stream Spoof**: User with `isMinorRestricted: true` or `ageConfirmed18Plus: false` attempting `CREATE /liveStreams/{id}` -> DENIED.
14. **Self-Granted Streaming Permission**: Regular user trying to set `isMinorRestricted: false` or overwrite an admin-revoked `canGoLive: false` -> DENIED.
15. **Live Gift Balance Inflation**: Viewer attempting to send a live gift without atomically debiting own `hocoinWallets/{uid}` -> DENIED.
