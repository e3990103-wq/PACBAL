# Security Specification & Payload-First TDD (`security_spec.md`)

## 1. Data Invariants
1. **Strict Ownership**: Every document in `/users/{userId}`, `/assessments/{assessmentId}`, and `/baremConfigs/{configId}` belongs strictly to a single authenticated, email-verified user (`request.auth.uid == resource.data.ownerId`).
2. **Immutable Ownership & Timestamps**: `ownerId` and `createdAt` can never change after creation; `createdAt == request.time` on create and `updatedAt == request.time` on create/update.
3. **ID & Boundary Limits**: Every document ID (`userId`, `assessmentId`, `configId`) must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters. All strings have strict `.size()` upper bounds, and `students` arrays are capped at `<= 40` entries.
4. **No Blanket Reads or Client Delegation**: `allow list` rules explicitly enforce `resource.data.ownerId == request.auth.uid`. Unauthenticated users cannot read or write any collection.
5. **No Shadow Keys**: Both `create` and `update` enforce exact allowed field keys (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update).

## 2. The "Dirty Dozen" Adversarial Payloads
1. Unauthenticated `get` on `/assessments/doc1` -> `PERMISSION_DENIED`
2. Unauthenticated `list` on `/assessments` -> `PERMISSION_DENIED`
3. Unverified email (`email_verified == false`) attempting `create` on `/assessments/doc1` -> `PERMISSION_DENIED`
4. Identity spoofing: `userA` creating `/assessments/doc2` with `ownerId: "userB"` -> `PERMISSION_DENIED`
5. Shadow field injection: `userA` creating `/assessments/doc3` with extra field `isAdmin: true` -> `PERMISSION_DENIED`
6. Oversized schoolName (> 120 chars) -> `PERMISSION_DENIED`
7. Oversized `students` list (> 40 items) -> `PERMISSION_DENIED`
8. Invalid `course` enum (`"3r"`) -> `PERMISSION_DENIED`
9. Invalid `academicYear` format (`"2025"`) -> `PERMISSION_DENIED`
10. Client-forged `createdAt` timestamp (not `request.time`) -> `PERMISSION_DENIED`
11. Cross-user `list` query without `ownerId == uid` filter -> `PERMISSION_DENIED`
12. Mutating immutable `ownerId` or `createdAt` on `update` -> `PERMISSION_DENIED`
