/**
 * Security Rules Specification & Verification Matrix for InstaClub (اینستا کلاب)
 * Validates the Dirty Dozen payloads defined in security_spec.md against firestore.rules invariants.
 */

export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Self-escalation to admin on create', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'User self-upgrade to planTier pro or subscriptionExpiresAt', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Banned user self-unban update', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Shadow field injection (isVerified: true)', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Cross-user story write', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Non-admin approving own subscriptionRequest', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Re-opening finalized subscriptionRequest', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Non-admin listing all /users or /subscriptionRequests', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Third-party reading support_dm or direct_peer', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Oversized document ID poisoning (>128 chars)', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Unverified email user write', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Immutable createdAt tampering on update', expected: 'PERMISSION_DENIED' },
] as const;
