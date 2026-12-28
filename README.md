# Bridges of Hope Bulacan: Staff System (concept build)

TypeScript + React (Vite) + Firebase (Authentication and Firestore). Hosted on Hostinger as static files.

## Features included

| # | Feature | Where |
|---|---------|-------|
| 1 | Resident database | `src/pages/Residents.tsx`, `ResidentDetail.tsx` (Admin / Medical / Program tabs) |
| 3 | Program timeline tracker | `src/lib/timeline.ts`, Timeline tab |
| 4 | Caseholder alerts (in-app) | `src/lib/alerts.ts`, `src/pages/Alerts.tsx` |
| 5 | Visitor log with photo | `src/pages/Visitors.tsx` |
| 11 | Role-based login | `src/lib/permissions.ts`, `firestore.rules` |
| 12 | Activity log | `src/lib/activity.ts`, `src/pages/ActivityLog.tsx` |
| 13 | Dashboard | `src/pages/Dashboard.tsx` |
| 14 | Reports + CSV export | `src/pages/Reports.tsx` |

## Run it in Visual Studio Code

1. Install **Node.js 20 or newer** (https://nodejs.org, choose LTS). Restart VS Code afterwards.
2. In VS Code: **File > Open Folder...** and choose this `bridges-of-hope` folder.
3. Open the terminal: **Terminal > New Terminal**.
4. Install packages (first time only):
   ```
   npm install
   ```
5. Set up Firebase (see below), then start the app:
   ```
   npm run dev
   ```
6. Open the address it prints, usually http://localhost:5173

## Firebase setup (about 10 minutes)

1. Go to https://console.firebase.google.com and **Add project**.
2. **Build > Authentication > Get started**, then enable **Email/Password**.
3. **Build > Firestore Database > Create database**. Pick a location near you (for example `asia-southeast1`, Singapore) and start in **production mode**.
4. Open the **Rules** tab of Firestore, delete what is there, paste the full contents of `firestore.rules`, then **Publish**.
5. **Project settings (gear icon) > Your apps > Web (</>)**: register an app and copy the config values.
6. Copy `.env.example` to a new file named `.env` and paste the values in.
7. Run `npm run dev`, open the app, click **Create an account**, and register yourself.

### Make yourself the first administrator
New accounts start as *House Staff* and switched off, waiting for approval. Approve and promote the first one by hand:
1. Firebase console > Firestore Database > `users` collection > your document.
2. Change `role` from `houseStaff` to `admin`, change `active` from `false` to `true`, then refresh the app.
3. From then on, use **Staff & Access** inside the app to approve and promote everyone else.

### Try it with sample data
Log in as admin, open **Residents**, and click **Load sample data**. It adds 6 fictional residents so the timeline, alerts and reports have something to show.

## Run with the local emulator (no Firebase account needed)
1. Install **Java JDK 25 or newer** (current firebase-tools needs it). Check with `java -version` in a terminal.
2. Create a file named `.env` containing one line: `VITE_USE_EMULATOR=true`
3. Terminal 1: `npm run emulators` (leave it running; saved data is kept in the `emulator-data` folder).
4. Terminal 2: `npm run dev`, then open http://localhost:5173
5. Register an account in the app, then open http://localhost:4000 (Emulator UI) > Firestore > `users` > your document and change `role` to `admin` and `active` to `true`.
6. Back in the app, open Residents and click **Load sample data**.

### Test on a phone or iPad (same Wi-Fi, emulator only)
1. Stop both terminals (Ctrl + C), then start them again: `npm run emulators` and `npm run dev -- --host`.
2. Allow Windows Firewall for **Java** and **Node.js** on private networks when asked.
3. Open the **Network** address from the `npm run dev` output (like http://192.168.x.x:5173) on the phone or iPad.
4. The phone talks to the emulator on your computer, so the computer must stay on. Use this for testing only.

## Deploy to Hostinger
```
npm run build
```
Upload everything inside the `dist` folder to `public_html` through Hostinger's File Manager. Because the app uses page routes, add a `.htaccess` file next to `index.html`:
```
RewriteEngine On
RewriteBase /
RewriteRule ^index\.html$ - [L]
RewriteCond %{REQUEST_FILENAME} !-f
RewriteCond %{REQUEST_FILENAME} !-d
RewriteRule . /index.html [L]
```
Then in Firebase console > Authentication > Settings > **Authorized domains**, add your Hostinger domain.

## Known limits (be honest about these in the paper)
- **Alerts are in-app only.** They appear when staff open the system. Emailing or texting before a deadline needs server code (Cloud Functions, which requires the Firebase pay-as-you-go plan).
- **Timeline milestones and day offsets are placeholders** (`src/lib/timeline.ts`). Replace them with what the client confirms.
- **Visitor photos** are shrunk and stored inside Firestore, not Firebase Storage.
- **Use fictional data only** until the privacy and consent rules (Data Privacy Act, RA 10173) are settled with the client.
- Vital signs, billing/insurance and automatic treatment plans were intentionally left out, as the client said.
