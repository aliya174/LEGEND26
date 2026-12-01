# LEGEND'26 — Firebase Setup & Safe Emulator Testing Guide (Free Spark Plan)

LEGEND'26 uses **Firebase Authentication** (Email/Password + Email Verification) and **Cloud Firestore** on the **free Spark tier** (no billing or paid services required).

---

## Option A: Safe Local Testing with Firebase Emulator Suite (Recommended First)

The Emulator Suite runs Auth (`127.0.0.1:9099`) and Firestore (`127.0.0.1:8080`) completely offline using the demo project `demo-legend26` defined in [`.firebaserc`](./.firebaserc) and [`firebase.json`](./firebase.json).

### Prerequisites
1. **Java JDK 17 or 21** installed and on `PATH` (required by Firebase Firestore Emulator).
2. Project devDependencies installed (`firebase-tools` and `@firebase/rules-unit-testing`).

### Running the Security Rules & Transaction Test Suite
```bash
npm run test:rules
```
This launches the Firestore Emulator cleanly, executes all tests in [`tests/firestore.rules.test.ts`](./tests/firestore.rules.test.ts), and shuts down automatically.

### Running the Web App Against Local Emulators
1. Copy `.env.example` to `.env` and enable emulator mode:
   ```env
   VITE_USE_FIREBASE_EMULATOR=true
   ```
2. Start the Auth + Firestore emulators in one terminal:
   ```bash
   npm run emulators
   ```
   (Emulator UI is available at `http://127.0.0.1:4000`, where you can view verification email links logged locally by the Auth Emulator!)
3. Start the Vite dev server in a second terminal:
   ```bash
   npm run dev
   ```

---

## Option B: Connecting Your Live Firebase Project (Production)

1. Go to the [Firebase Console](https://console.firebase.google.com/) and create/open your project (free **Spark** plan).
2. **Enable Authentication**:
   * Go to **Authentication -> Sign-in method** and enable **Email/Password**.
   * Customize **Authentication -> Templates -> Email address verification** so RIT students receive a clear LEGEND'26 verification email.
   * Ensure your hosting domain (and `localhost` during local tests) is listed under **Authentication -> Settings -> Authorized domains**.
3. **Create Cloud Firestore**:
   * Create a Firestore database in production mode.
   * Paste [`firestore.rules`](./firestore.rules) into **Firestore Database -> Rules** (or run `npx firebase deploy --only firestore:rules`).
4. **Configure `.env`**:
   ```env
   VITE_USE_FIREBASE_EMULATOR=false
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=...
   VITE_FIREBASE_PROJECT_ID=...
   VITE_FIREBASE_STORAGE_BUCKET=...
   VITE_FIREBASE_MESSAGING_SENDER_ID=...
   VITE_FIREBASE_APP_ID=...
   ```
5. **Grant UBA Club Admin Access**:
   * Register the admin account via **Register free** using an official `@ritchennai.edu.in` (or `*.ritchennai.edu.in`) email and verify the email link.
   * In **Firestore Database -> `users` -> `<admin-uid>`**, change `role` from `"student"` to `"admin"`.
   * Sign in via **Club admin** in the footer, open **Sports & Limits**, and click **Sync / Seed 15 provisional sports in Firestore**.
