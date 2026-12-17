# Security Specification & Payload-First TDD

## 1. Data Invariants
1. User public profiles (`/users/{userId}`) never contain PII (`email`); PII is isolated in `/users/{userId}/private/info`.
2. Users cannot self-assign an admin role; `role` is strictly constrained to `'learner' | 'creator'`.
3. Every `Course`, `Lesson`, and `LessonMedia` document enforces strict `authorId == request.auth.uid` on creation and immutability of `authorId`, `courseId`, `lessonId`, and `createdAt` on update.
4. Subcollections `lessons` and `media` enforce the Master Gate by checking parent `/courses/{courseId}` ownership and existence.
5. All `createdAt` and `updatedAt` timestamps must match `request.time`.
6. Every string field is bounded with explicit `.size()` limits, and all path IDs match `^[a-zA-Z0-9_\-]+$`.

## 2. Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read of `/users/u1/private/info`.
2. Cross-user read of `/users/u2/stats/summary` by `u1`.
3. Self-escalation creating `/users/u1` with `role: "admin"`.
4. Unverified email user creating `/courses/c1`.
5. Shadow field injection creating `/courses/c1` with extra field `isFeatured: true`.
6. Oversized string DoW payload creating `/courses/c1` with 5000-char `title`.
7. Poisoned document ID `/courses/bad..id!!` containing path traversal characters.
8. Spoofing `authorId: "victim_uid"` while authenticated as `"attacker_uid"`.
9. Client-forged timestamp creating `/courses/c1` with static past `createdAt`.
10. Non-owner updating `/courses/c1` authored by another creator.
11. Unauthenticated `list` on `/courses` without `isPublished == true`.
12. Creating `/courses/c1/lessons/l1` when parent `/courses/c1` belongs to another user.
