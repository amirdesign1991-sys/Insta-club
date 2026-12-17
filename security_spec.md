# InstaClub Security Specification

## 1. Data Invariants
1. A user profile at `/users/{userId}` can only be created by the verified authenticated owner (`request.auth.uid == userId`), initialized strictly with `role: 'user'`, `status: 'active'`, and `planTier: 'free'`.
2. Users can never self-escalate `role` to `'admin'`, change their `status` from `'banned'` back to `'active'`, or upgrade `planTier` from `'free'` to `'pro'` via client SDK writes. Only verified admins (`isAdmin()`) can modify moderation and role fields.
3. All user subcollections (`/stories`, `/ideas`, `/autoReplies`, `/tasks`) enforce a Master Gate checking that the parent user document exists and has `status == 'active'`. Banning a user instantly revokes write access across all subcollections.
4. Internal messages (`/communityMessages/{messageId}`) strictly isolate direct peer and support DMs to sender, recipient, or verified admin (`isAdmin()`). Admins can list and audit all internal messages to detect fraud and mark `flagged: true` or `status: 'removed'`.
5. Every string field enforces strict `.size()` caps and every document ID matches `^[a-zA-Z0-9_\-]+$`.
6. All `createdAt` / `updatedAt` timestamps are validated against `request.time`.

## 2. Dirty Dozen Payloads (Must Return PERMISSION_DENIED)
1. Self-promotion to admin on user registration (`{ role: 'admin', status: 'active' }`).
2. Self-unban update by a banned user (`{ status: 'active', banReason: '' }`).
3. Shadow field injection on profile update (`{ displayName: 'Ali', isVerified: true }`).
4. Cross-user story creation (`users/victimUid/stories/s1` written by `attackerUid`).
5. Banned user attempting to write a new story or idea.
6. Banned user attempting to post to `/communityMessages`.
7. Non-admin attempting `list` on `/users` (PII scrape).
8. Third-party non-participant reading a `direct_peer` or `support_dm` message.
9. Oversized document ID injection (`1500` character ID).
10. Unverified email user attempting to create a profile or message.
11. Spoofed `senderId` in `/communityMessages` (`senderId: 'victimUid'`).
12. Client attempting to tamper with immutable `createdAt` timestamp on update.
