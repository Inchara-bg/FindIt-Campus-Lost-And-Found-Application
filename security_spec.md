# Campus Lost & Found — Security Specification (Phase 0)

## 1. Data Invariants
1. **Identity Integrity**: Every write requires `request.auth != null && request.auth.token.email_verified == true`. A user cannot create or modify a profile, item report, claim, inquiry, message, notification, or abuse report with another user's `uid`.
2. **PII Isolation**: User email, phone number, and student ID live strictly in `/users/{userId}/private/{docId}` readable only by the owner or verified admins. Public item cards never expose reporter email or phone.
3. **Valuable Item Verification Protection**: Sensitive identifying details for valuable items live in `/foundItems/{itemId}/private/{docId}` and `/lostItems/{itemId}/private/{docId}`, readable only by the item's reporter or an admin.
4. **Privilege Escalation Prevention**: Users cannot self-assign `role: 'admin'`, `status: 'suspended'`, or create `/admins/{uid}` documents. Admin status is verified via bootstrapped owner email (`email_verified == true`) or existence in `/admins/{uid}`.
5. **Temporal & Relational Integrity**: All `createdAt` and `updatedAt` timestamps must equal `request.time`. Claims must reference an existing item in `/foundItems` or `/lostItems`, and `claimantId` cannot equal `ownerReporterId`.
6. **Terminal State Locking**: Once a found item reaches `availabilityStatus == 'returned'`, a lost item reaches `status == 'closed'`, or a claim reaches `status == 'resolved'` or `'approved'`, non-admins cannot mutate it further.
7. **Suspended User Guard**: Suspended users (`users/{uid}.status == 'suspended'`) are blocked from creating new items, claims, or inquiries.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unverified Email Write**: Creating `/lostItems/item1` when `request.auth.token.email_verified == false`.
2. **Self-Assigned Admin Role**: Creating `/users/{uid}` with `role: "admin"`.
3. **Shadow Ghost Field Injection**: Creating `/foundItems/item2` with extra shadow key `isOfficialVerified: true`.
4. **Cross-User PII Read**: Non-admin user reading `/users/{otherUid}/private/contact`.
5. **Valuable Secret Snooping**: Non-owner, non-admin student reading `/foundItems/{itemId}/private/verification`.
6. **Impersonated Reporter**: User A creating `/lostItems/item3` with `reporterId: "userB"`.
7. **Self-Claim Exploitation**: Item owner creating `/claims/claim1` where `claimantId == ownerReporterId`.
8. **Orphan Claim**: Creating `/claims/claim2` referencing a non-existent `itemId: "does_not_exist"`.
9. **State Shortcutting / Claim Hijack**: Claimant updating `/claims/claim1` directly to `status: "approved"`.
10. **Terminal State Re-opening**: Non-admin updating a `foundItems` doc where `availabilityStatus == "returned"` back to `"available"`.
11. **Timestamp Forgery**: Creating `/notifications/n1` with a backdated client `createdAt` instead of `request.time`.
12. **Blanket Query Scraping**: Listing `/claims` or `/notifications` without scoping to `claimantId`/`ownerReporterId` or `recipientId`.
