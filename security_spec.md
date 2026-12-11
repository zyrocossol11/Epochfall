# Epochfall Firestore Security Specification

## 1. Data Invariants
1. Every document in `/saves/{userId}` is strictly private to the authenticated owner whose `request.auth.uid == userId`. Listing `/saves` is unconditionally denied.
2. Every document in `/saves/{userId}` and `/leaderboard/{userId}` must store `uid == request.auth.uid == userId`, matching `^[a-zA-Z0-9_\-]+$` (1–128 chars).
3. All string fields enforce explicit `minLength` / `maxLength` bounds and regex allowlists matching `firebase-blueprint.json`.
4. All array fields inside `CloudSave.state` are strictly bounded by `.size()` caps and type-checked on index 0 when non-empty.
5. No PII (`email`, `phone`, `address`) is stored in `/leaderboard/{userId}`. Only `displayName`, `empireName`, and gameplay statistics are public when `isPublic == true`.
6. `uid` and `createdAt` are immutable after document creation. `createdAt == request.time` on create; `updatedAt == request.time` on both create and update.
7. All numeric counters enforce non-negative and sane upper bounds.
8. Writes require a verified email (`request.auth.token.email_verified == true`).
9. Updates reject unknown/shadow fields via `incoming().diff(existing()).affectedKeys().hasOnly(...)`.

## 2. The Dirty Dozen Adversarial Payloads
1. **Cross-user save read**: User B attempts `get(/saves/userA)` -> `PERMISSION_DENIED`.
2. **Private save listing**: User A attempts `list(/saves)` -> `PERMISSION_DENIED`.
3. **Identity spoofing on save create**: User A creates `/saves/userA` with `uid: "userB"` -> `PERMISSION_DENIED`.
4. **Shadow field injection on save**: User A writes `/saves/userA` with extra key `isAdmin: true` -> `PERMISSION_DENIED`.
5. **Unverified email write**: User A with `email_verified: false` writes `/saves/userA` -> `PERMISSION_DENIED`.
6. **Client timestamp forgery**: User A sets `updatedAt` to a past client timestamp instead of `request.time` -> `PERMISSION_DENIED`.
7. **Immutable `createdAt` tampering**: User A modifies `createdAt` during an update to `/saves/userA` -> `PERMISSION_DENIED`.
8. **Invalid document ID poisoning**: Attacker targets `/saves/..invalid$id!` (>128 chars or disallowed chars) -> `PERMISSION_DENIED`.
9. **Out-of-range epoch value**: User A submits `epoch: 99` to `/leaderboard/userA` -> `PERMISSION_DENIED`.
10. **Negative / astronomical empirePower**: User A submits `empirePower: -50` or `1e18` -> `PERMISSION_DENIED`.
11. **Oversized `empireName` / regex bypass**: User A submits `empireName: "<script>alert(1)</script>"` or 100-char string -> `PERMISSION_DENIED`.
12. **Unbounded array flooding**: User A writes 200 entries into `state.techs` -> `PERMISSION_DENIED`.
