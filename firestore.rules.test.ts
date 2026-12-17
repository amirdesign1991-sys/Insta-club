/**
 * Security Rules Specification & Verification Matrix for InstaClub (اینستا کلاب)
 * Validates the Dirty Dozen payloads defined in security_spec.md against firestore.rules invariants.
 */

export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Self-escalation to admin on create', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Banned user self-unban update', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Shadow field injection (isVerified: true)', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Cross-user story write', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Banned user writing story or idea', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Banned user posting community message', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Non-admin listing all /users', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Third-party reading support_dm or direct_peer', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Oversized document ID poisoning (>128 chars)', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Unverified email user write', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Spoofed senderId in communityMessages', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Immutable createdAt tampering on update', expected: 'PERMISSION_DENIED' },
] as const;
