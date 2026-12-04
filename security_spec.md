# Local Chat Security Rules Specification

## Access Model & Design Rationale
Local Chat uses a username + password account model with **no email required** so users on Chromebooks, desktops, and static web hosts can chat across devices in real time without creating an email-based account.

To keep the database safe without email auth:
1. **Default-Deny Catch-All**: Every path not explicitly matched is denied (`allow read, write: if false`).
2. **Credential Isolation**:
   - Public profiles live in `/chat_accounts/{usernameKey}` with zero password fields.
   - PBKDF2-SHA256 credential verifiers live in `/chat_credentials/{usernameKey}` with `allow list: if false` (no credential dumping/enumeration) and `allow update, delete: if false` (passwords cannot be overwritten or hijacked once registered).
3. **Strict Schema & Bounds Validation**:
   - Every write enforces `keys().hasOnly(...)`, exact field types, strict string length bounds, valid regex IDs/keys, and valid enum values.
4. **Immutability Enforcement**:
   - Account `username`, `usernameKey`, `avatarColor`, and `createdAt` are immutable on update; only moderation fields (`role`, `mutedUntil`, `banned`) may be updated, and `role` cannot be escalated to `'owner'`.
   - Message `id`, `roomId`, `authorKey`, `authorUsername`, `authorColor`, and `createdAt` are immutable on update; only `text` (1..1000 chars) and `editedAt` may change.
   - Rooms are immutable once created (`allow update, delete: if false`).
5. **Bounded Queries**:
   - List operations on `/chat_accounts`, `/chat_rooms`, `/chat_messages`, and `/chat_presence` require bounded query limits (`request.query.limit <= ...`) to prevent unbounded collection scrapes.

## Dirty Dozen Adversarial Payloads (Must All Be Denied)
1. `list /chat_credentials` -> DENIED (`allow list: if false`)
2. `update /chat_credentials/alice` (password hijack) -> DENIED (`allow update: if false`)
3. `delete /chat_credentials/alice` -> DENIED (`allow delete: if false`)
4. `create /chat_accounts/alice` with `passwordHash` extra field -> DENIED (`hasOnly`)
5. `update /chat_accounts/bob` escalating `role: 'owner'` -> DENIED (`role in ['member', 'moderator']`)
6. `update /chat_accounts/bob` modifying `createdAt` or `username` -> DENIED (`affectedKeys().hasOnly(['role', 'mutedUntil', 'banned'])`)
7. `create /chat_messages/m1` with 5000-char `text` -> DENIED (`text.size() <= 1000`)
8. `update /chat_messages/m1` spoofing `authorKey` or `createdAt` -> DENIED (`affectedKeys().hasOnly(['text', 'editedAt'])`)
9. `create /chat_rooms/r1` with invalid type `'admin'` -> DENIED (`type in ['channel', 'dm']`)
10. `update /chat_rooms/general` -> DENIED (`allow update: if false`)
11. `write /chat_meta/unknown_doc` -> DENIED (`docId == 'moderation'`)
12. `read /any_other_collection/doc` -> DENIED (catch-all `allow read, write: if false`)
