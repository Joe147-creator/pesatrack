# PesaTrack

**Take Control. Track Every Shilling.**

[![Open Graph Image](https://pesatrack.vercel.app/og-image.jpg)](https://pesatrack.com)

PesaTrack is a browser-based personal expense and smart budget manager built with vanilla HTML5, CSS3, and ES modules. Authentication and per-user records use Firebase Authentication and Cloud Firestore. The default display currency is Tanzanian shillings (TZS).

## ✨ Features

- **Expense & Income Tracking** — Record and categorize transactions with TZS formatting
- **Budgets** — Set monthly spending limits with progress visualizations and threshold alerts
- **Savings Goals & Challenges** — Create goals, add contributions, track milestones (25%, 50%, 75%, 100%)
- **Recurring Schedules** — Define repeating transactions; manually record due occurrences to prevent duplicates
- **Analytics** — Daily, weekly, monthly, yearly periods; category filtering; CSV and PDF export
- **Notifications** — Mark alerts read, filter unread, delete notifications
- **Profile Management** — Avatar initials, profile picture upload/resize (JPEG, 256px max), display name/preferences
- **Light/Dark Theme** — Toggle between themes using CSS variables
- **Responsive Design** — Mobile-first layout that works across devices
- **Role-Based Feature Flags** — FREE tier with all features unlocked; PRO features reserved for future premium upgrade

## Tech Stack

- **HTML5** — Semantic markup with accessible ARIA labels
- **CSS3** — CSS variables for theming, responsive design, design system tokens
- **Vanilla JavaScript** — ES modules, modular architecture
- **Firebase** — Authentication, Cloud Firestore with security rules, Hosting

## 🚀 Setup

1. Open this folder in VS Code.
2. Install the **Live Server** extension, then right-click `index.html` and choose **Open with Live Server**.
3. Use the local HTTP URL (not `file://`). Firebase sign-in domains must include the host, such as `localhost`.
4. Firebase configuration is in `js/firebase/firebase-config.js` — replace placeholders with your Firebase project values.
5. Enable Email/Password and Google sign-in methods in Firebase Console, and add your development domain to Authorized domains.
6. Create a Cloud Firestore database and publish rules/indexes.

### Firebase Deployment

```powershell
npm install -g firebase-tools
firebase login
firebase use --add
firebase deploy --only hosting
```

## 📦 v1.0 polish (Stage 8)

- Added Open Graph (`og:title`, `og:description`, `og:type`) and meta tags (`description`, `theme-color`) to `index.html`, `login.html`, and `register.html` for proper social sharing.
- Created `js/config/plans.js` with `FREE`/`PRO` tier constants and `USER_PLAN_DEFAULTS` for future onboarding flow.
- Ensured Firestore user profile schema supports optional fields (`plan`, `planStatus`, `billingProvider`) with safe defaults.
- Verified `js/modal.js` and `js/toast.js` are free of unused imports/warnings.
- Updated README with comprehensive features, tech stack, setup instructions, and v1.0 polish highlights.
- Fixed `description` meta tag formatting in `register.html`.

## Run locally

1. Open this folder in VS Code.
2. Install the **Live Server** extension, then right-click `index.html` and choose **Open with Live Server**. Any static HTTP server that serves ES modules is also suitable.
3. Use the local HTTP URL (not `file://`). Firebase sign-in domains must include the host, such as `localhost`.

The app remains navigable with placeholder Firebase credentials, but account-protected pages cannot load or save records until Firebase is configured.

## Firebase setup

1. Create a Firebase project at [Firebase Console](https://console.firebase.google.com/).
2. Register a Web App and copy its web configuration.
3. Replace the clearly labeled placeholder values in `js/firebase/firebase-config.js`. These are client configuration values, not server secrets. Never put service-account credentials or Admin SDK keys in this browser app.
4. In **Authentication → Sign-in method**, enable Email/Password and Google. Add your development and production domains under **Authentication → Settings → Authorized domains**.
5. Create a Cloud Firestore database.
6. Publish the rules and indexes from this project. The rules require an authenticated request and restrict `/users/{userId}` plus all its subcollections to the matching `request.auth.uid`. Review the rules before deployment; never replace them with public access rules.

Install and authenticate with the Firebase CLI if it is not already available:

```powershell
npm install -g firebase-tools
firebase login
firebase use --add
firebase deploy --only firestore:rules,firestore:indexes
```

For local rule testing, use the Firebase Local Emulator Suite and a non-production project. This repository does not include credentials or an emulator configuration.

## Firebase Hosting deployment

`firebase.json` serves this static project from the workspace root. After selecting the correct Firebase project with `firebase use --add`, deploy:

```powershell
firebase deploy --only hosting
```

To publish the static app and Firestore configuration together:

```powershell
firebase deploy --only hosting,firestore:rules,firestore:indexes
```

Add the deployed Hosting domain to Firebase Authentication's authorized domains. Keep `js/firebase/firebase-config.js` aligned with the intended Firebase project before deployment.

## Firestore data and demo isolation

Each signed-in user's live records are stored below `users/{uid}` (including `income`, `expenses`, `budgets`, `savingsGoals`, `recurring`, `challenges`, and `notifications`). Rules deny all other database paths.

New email accounts start with the initials avatar; registration creates their `users/{uid}` profile without requiring a photo. Pictures selected later in Settings are resized to at most 256 pixels per side, JPEG-compressed, and saved as `users/{uid}.profilePhotoData`. Settings can also remove the saved photo, restoring the initials avatar and clearing the profile photo fields. Source images are limited to 5 MB, decoded images to 25 megapixels, and compressed data to 150,000 characters, keeping the value well below Firestore's document limit. A user-scoped local profile cache is applied before the Firestore refresh, then reconciled with the latest document; profile name and avatar updates sync to other open PesaTrack tabs through `BroadcastChannel` and the storage event. Existing Google/Firebase profile photo URLs remain available as a fallback unless the profile explicitly removed its photo.

The optional **Seed separate demo data** button in Settings requires a user click and confirmation. It writes one sample document under `users/{uid}/demoData/tanzania-classroom-v1`; normal financial services and reports do not read this demo namespace. Repeating the action does not overwrite the existing demo document.

Recurring schedules are not posted automatically. The user must choose **Record due item**; the schedule and corresponding transaction are updated in a Firestore transaction with a deterministic occurrence ID to prevent duplicate records on reload or retry.

## Testing checklist

- [ ] With placeholders, open the landing and authentication pages and verify that protected pages show a setup message instead of crashing.
- [ ] With a Firebase test project, register, sign in with email/password and Google, reset a password, and sign out.
- [ ] Show and hide every password input using its keyboard-accessible visibility toggle.
- [ ] Create and edit income, expenses, budgets, and savings goals; verify TZS display and owner-only access using a second test account.
- [ ] Confirm analytics daily, weekly, monthly, and yearly periods; category filtering; CSV download; and PDF download.
- [ ] Review calendar month navigation, day details, and upcoming recurring schedules.
- [ ] Add a recurring schedule, verify it is not posted automatically, record a due occurrence, and retry/reload to confirm no duplicate.
- [ ] Create a savings challenge, add contributions, and verify 25%, 50%, 75%, and 100% milestone behavior.
- [ ] Search and filter unified transactions, change sort direction, and use pagination.
- [ ] Mark one/all notifications read, filter unread, and delete an alert.
- [ ] Create an account without a photo, then save and remove a resized profile picture in Settings; verify initials fallback, top-bar/sidebar sync in open tabs and after reload, change display preferences, update password with reauthentication, then sign out.
- [ ] Click the demo seeder and confirm its document is separate from dashboard, analytics, and ledger records.
- [ ] Check mobile navigation, responsive layouts, keyboard operation, and browser console for failed module imports.
- [ ] Inspect Firestore rules and indexes before deploying; test unauthorized reads and writes with the Emulator Suite when available.

Actual authentication and Firestore integration checks require Firebase project credentials and authorized domains.

## 12-step classroom demo guide

1. Introduce the goal: take control and track every shilling.
2. Open the landing page and point out the app navigation and light/dark theme control.
3. Register a classroom test account, or sign in with a prepared non-production account.
4. Add sample income in TZS and select a Tanzanian payment method such as M-Pesa or Cash.
5. Add a few expenses using categories such as Market & groceries, LUKU, transport, or school fees.
6. Open Transactions and demonstrate search, date/category filters, sorting, and pagination.
7. Create a monthly or category budget and show its spending progress and threshold alerts.
8. Create a savings goal or challenge, add a contribution, and discuss the progress milestones.
9. Open Calendar and locate the days with recorded income and expenses.
10. Create a recurring schedule; explain that it is not automatic, then manually record a due occurrence.
11. Open Analytics, compare periods, filter by category, and export a CSV or PDF report.
12. Show Notifications and Settings, explain the separate demo-data namespace, and sign out.

Use only a classroom/test Firebase project and sample values during demonstrations. Do not enter real students' personal or financial information.
