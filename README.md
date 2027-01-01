# Campus Lost & Found

A production-ready university Lost & Found web application built with React, TypeScript, Tailwind CSS, Firebase Authentication, Cloud Firestore, Firebase Storage, and Firebase Hosting.

## Features
- **Firebase Authentication**: Student registration and login (Google Sign-In + Email/Password), mandatory email verification gate, password reset emails, and private profile management.
- **Lost & Found Reporting**: Report lost or found belongings with Firebase Storage image uploads (JPEG/PNG/WebP up to 5 MB), campus building locations, drop-off custody notes, and edit/delete/status tracking.
- **Valuable Item Protection**: Sensitive identifying details (serial numbers, wallet contents, lockscreen notes) are isolated in `lostItems/{id}/private/verification` and `foundItems/{id}/private/verification`, readable only by the item reporter and verified admins.
- **Search & Filtering**: Search by item name and keywords, filter by report type (Lost/Found), category, campus location, date, and sort order.
- **Claim Management & Disputes**: Submit ownership claims with proof, review incoming claims side-by-side with private verification notes, accept/reject claims, and escalate rejected claims to admins for dispute resolution.
- **Secure In-App Communication & Notifications**: Item-scoped inquiry chat threads (`inquiries/{threadId}/messages`) and real-time notifications without exposing personal email addresses or phone numbers publicly.
- **Admin Moderation Console**: Role-protected dashboard for moderating reports, resolving claim disputes, handling flagged listings (`reports`), managing user accounts (suspend/reactivate, grant/revoke admin), and viewing immutable audit logs (`moderationLogs`).

## Project Structure
- `src/firebase.ts`: Firebase SDK initialization (`getAuth`, `getFirestore` with explicit `firestoreDatabaseId`, `getStorage`), startup connection check, and structured error handling.
- `src/context/AuthContext.tsx`: Auth readiness gate, verification flow, profile hydration, and real-time notifications subscription.
- `src/services/firestoreService.ts`: Typed Firestore queries and mutations across all collections.
- `src/services/storageService.ts`: Image MIME/size validation and Firebase Storage upload/delete helpers.
- `src/components/`: Modular UI components (`AuthPortal`, `VerifyEmailGate`, `ItemCard`, `ItemDetailModal`, `ReportItemModal`, `MessagingCenter`, `StudentDashboard`, `AdminDashboard`, `SetupGuideModal`, `ErrorBoundary`).
- `firebase-blueprint.json`: JSON Schema blueprint for all Firestore entities and paths.
- `firestore.rules` & `storage.rules`: Hardened security rules enforcing verified users, PII isolation, ownership checks, and admin RBAC.
- `firebase.json` & `firestore.indexes.json`: Firebase Hosting and Firestore deployment configuration.

## Running Locally
1. Install dependencies:
   ```bash
   npm install
   ```
2. Start the development server:
   ```bash
   npm run dev
   ```
3. Run typechecking and security rules lint/tests:
   ```bash
   npm run lint
   npx eslint firestore.rules
   npx tsx firestore.rules.test.ts
   ```

## Firebase Configuration & Deployment
1. **Authentication Providers**: In the Firebase Console under **Authentication → Sign-in method**, ensure **Google** is enabled and enable **Email/Password** if students will register directly with email/password.
2. **Firebase Storage**: Enable **Storage** in the Firebase Console so item photographs can be uploaded.
3. **Deploy to Firebase Hosting, Firestore & Storage**:
   ```bash
   npm run build
   firebase login
   firebase deploy --only firestore,storage,hosting
   ```
4. **Security Rules Review**: Before sharing broadly, review `firestore.rules` and `storage.rules` in the Firebase Console to confirm admin bootstrap emails and storage quotas match your campus policy.
