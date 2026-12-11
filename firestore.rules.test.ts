/**
 * Firestore Security Rules TDD Specification for Epochfall.
 * Run against the Firestore Emulator with @firebase/rules-unit-testing when emulating locally.
 */
export const DIRTY_DOZEN_CASES = [
  { name: '1. Cross-user private save read', path: '/saves/userB', op: 'get', auth: { uid: 'userA', email_verified: true }, expected: 'PERMISSION_DENIED' },
  { name: '2. Listing private saves collection', path: '/saves', op: 'list', auth: { uid: 'userA', email_verified: true }, expected: 'PERMISSION_DENIED' },
  { name: '3. Identity spoofing on save create', path: '/saves/userA', op: 'create', auth: { uid: 'userA', email_verified: true }, payload: { uid: 'userB' }, expected: 'PERMISSION_DENIED' },
  { name: '4. Shadow field injection on save', path: '/saves/userA', op: 'create', auth: { uid: 'userA', email_verified: true }, payload: { uid: 'userA', isAdmin: true }, expected: 'PERMISSION_DENIED' },
  { name: '5. Unverified email write blocked', path: '/saves/userA', op: 'create', auth: { uid: 'userA', email_verified: false }, payload: { uid: 'userA' }, expected: 'PERMISSION_DENIED' },
  { name: '6. Client timestamp forgery', path: '/saves/userA', op: 'create', auth: { uid: 'userA', email_verified: true }, payload: { updatedAt: '2020-01-01T00:00:00Z' }, expected: 'PERMISSION_DENIED' },
  { name: '7. Immutable createdAt tampering', path: '/saves/userA', op: 'update', auth: { uid: 'userA', email_verified: true }, payload: { createdAt: '2020-01-01T00:00:00Z' }, expected: 'PERMISSION_DENIED' },
  { name: '8. Disallowed path ID characters', path: '/saves/bad$id', op: 'get', auth: { uid: 'bad$id', email_verified: true }, expected: 'PERMISSION_DENIED' },
  { name: '9. Out-of-range epoch value', path: '/leaderboard/userA', op: 'create', auth: { uid: 'userA', email_verified: true }, payload: { epoch: 99 }, expected: 'PERMISSION_DENIED' },
  { name: '10. Invalid empirePower range', path: '/leaderboard/userA', op: 'create', auth: { uid: 'userA', email_verified: true }, payload: { empirePower: -50 }, expected: 'PERMISSION_DENIED' },
  { name: '11. Unsafe characters in empireName', path: '/leaderboard/userA', op: 'create', auth: { uid: 'userA', email_verified: true }, payload: { empireName: '<script>' }, expected: 'PERMISSION_DENIED' },
  { name: '12. Oversized state.techs list', path: '/saves/userA', op: 'create', auth: { uid: 'userA', email_verified: true }, payload: { state: { techs: new Array(100).fill('x') } }, expected: 'PERMISSION_DENIED' },
] as const;
