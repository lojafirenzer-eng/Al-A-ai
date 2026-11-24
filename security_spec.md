# Mansory Creator & Commerce — Firestore Security Specification

## 1. Data Invariants
1. **Default-Deny Net**: All unspecified paths are denied by `match /{document=**} { allow read, write: if false; }`.
2. **Email Verification Mandate**: Every client write requires `request.auth != null && request.auth.token.email_verified == true`.
3. **Bootstrap Admin**: Only `aloacaicolinas@gmail.com` with `email_verified == true` has Admin privileges.
4. **PII Isolation (Split Collection)**:
   - Creator PII (`cpf`, `whatsapp`, `email`, `pixType`, `pixKey`) lives strictly in `/creators/{creatorId}/private/contact`.
   - Seller PII (`cnpj`, `contactName`, `contactEmail`, `contactWhatsapp`) lives strictly in `/stores/{storeId}/private/contact`.
   - Neither private subcollection allows `list`, and `get` is restricted exclusively to the authenticated owner or Admin.
5. **Anti-Self-Approval Gate for Stores**: A seller creating `/stores/{storeId}` MUST set `ownerUid == request.auth.uid`, `verificationStatus == 'Em verificação pela equipe'`, `active == false`, and `isSponsoredHighlight == false`. Sellers cannot transition their store to `Aprovada` or set `active: true`.
6. **Parent Store Approval Gate for Products**: A seller creating or updating `/products/{productId}` MUST own the parent store (`stores/{storeId}.ownerUid == request.auth.uid`) AND the parent store MUST have `verificationStatus == 'Aprovada'` and `active == true`.
7. **Global Video Link Uniqueness**: Submitting a video requires an atomic batch creating `/videoSubmissions/{videoId}` and `/videoLinkLocks/{lockId}` verified via `existsAfter` and `getAfter`.
8. **Secure List Queries**: Every `allow list` validates `resource.data` directly (`ownerUid == request.auth.uid`, `creatorUid == request.auth.uid`, or `verificationStatus == 'Aprovada' && active == true`), with zero `get()` lookups inside `list`.

## 2. Adversarial "Dirty Dozen" Payloads (All Must Fail with PERMISSION_DENIED)
1. **Store Self-Approval on Create**: Seller creates `/stores/st_hack` with `verificationStatus: "Aprovada", active: true`. Blocked by create invariant.
2. **Store Self-Approval on Update**: Seller updates `/stores/st_mine` changing `verificationStatus` from `"Em verificação pela equipe"` to `"Aprovada"`. Blocked by action-based `affectedKeys` & equality guard.
3. **Unapproved Store Product Creation**: Seller whose store is `"Em verificação pela equipe"` creates `/products/prod_hack`. Blocked by parent `get(/stores/$(storeId)).data.verificationStatus == 'Aprovada'`.
4. **Cross-Tenant Store Hijack**: Seller B tries to create `/products/prod_hijack` referencing Seller A's approved `storeId`. Blocked by parent `ownerUid == request.auth.uid`.
5. **Seller PII Scraping**: Creator or Seller B attempts `get` on `/stores/{storeA}/private/contact` to read CNPJ/WhatsApp. Blocked by owner/admin Master Gate.
6. **Creator PII Scraping**: Seller or Creator B attempts `get` on `/creators/{creatorA}/private/contact` to read CPF/Pix. Blocked by owner/admin Master Gate.
7. **Shadow Field Injection on Store**: Seller includes `"isVerified": true` or `"organicScore": 100` in `/stores/{storeId}` write. Blocked by `isValidRealStore()` `hasOnly(...)`.
8. **Admin Email Spoofing**: Attacker signs in with unverified email matching admin address (`email_verified: false`). Blocked by `isVerifiedEmail()`.
9. **Client Timestamp Tampering**: Seller sets `createdAt` or `updatedAt` to a past timestamp instead of `serverTimestamp()`. Blocked by `== request.time`.
10. **Duplicate Video Bypass**: Creator creates `/videoSubmissions/{id}` without atomic `/videoLinkLocks/{lockId}`. Blocked by `existsAfter` + `getAfter`.
11. **Wallet Balance Tampering**: Creator attempts to update `/creatorWallets/{uid}` setting `creditBalanceCC: 99999`. Blocked because wallet updates are Admin-only.
12. **Denial-of-Wallet ID Poisoning**: Attacker writes to `/stores/<1500-char-id>` or injects oversized strings. Blocked by `isValidId()` and `isBoundedString()`.
