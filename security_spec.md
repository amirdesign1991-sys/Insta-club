# InstaClub Security Specification

## 1. Data Invariants
1. A user profile at `/users/{userId}` can only be created by the verified authenticated owner (`request.auth.uid == userId`), initialized strictly with `role: 'user'`, `status: 'active'`, and `planTier: 'free'`.
2. Users can never self-escalate `role` to `'admin'`, change their `status` from `'banned'` back to `'active'`, or upgrade `planTier` / `subscriptionExpiresAt` via client SDK writes. Only verified admins (`isAdmin()`) can modify moderation, subscription, and role fields.
3. Subscription requests at `/subscriptionRequests/{requestId}` can only be created by the verified owner with `status == 'pending'`, and can only transition from `'pending'` to `'approved'` or `'rejected'` by a verified admin (`isAdmin()`). Once finalized, requests are immutable to prevent replay attacks.
4. All user subcollections (`/stories`, `/ideas`, `/autoReplies`, `/tasks`) enforce a Master Gate checking that the parent user document exists and has `status == 'active'`. Banning a user instantly revokes write access across all subcollections.
5. Internal messages (`/communityMessages/{messageId}`) strictly isolate direct peer and support DMs to sender, recipient, or verified admin (`isAdmin()`). Admins can list and audit all internal messages to detect fraud and mark `flagged: true` or `status: 'removed'`.
6. Every string field enforces strict `.size()` caps and every document ID matches `^[a-zA-Z0-9_\-]+$`.
7. All `createdAt` / `updatedAt` timestamps are validated against `request.time`.

## 2. Dirty Dozen Payloads (Must Return PERMISSION_DENIED)
1. Self-promotion to admin on user registration (`{ role: 'admin', status: 'active' }`).
2. Self-upgrade to Pro plan or altering `subscriptionExpiresAt` by user (`{ planTier: 'pro' }`).
3. Self-unban update by a banned user (`{ status: 'active', banReason: '' }`).
4. Shadow field injection on profile update (`{ displayName: 'Ali', isVerified: true }`).
5. Cross-user story creation (`users/victimUid/stories/s1` written by `attackerUid`).
6. Non-admin approving their own `/subscriptionRequests/{requestId}` (`{ status: 'approved' }`).
7. Replay update on an already approved `/subscriptionRequests/{requestId}` by non-admin or re-opening terminal state.
8. Non-admin listing all `/users` or all `/subscriptionRequests` (PII scrape).
9. Third-party non-participant reading a `direct_peer` or `support_dm` message.
10. Oversized document ID injection (`1500` character ID).
11. Unverified email user attempting to create a profile, message, or subscription request.
12. Client attempting to tamper with immutable `createdAt` timestamp on update.
