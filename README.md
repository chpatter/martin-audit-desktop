# ▶︎ Martin Audit System — Desktop Edition

**Electron desktop app** for the Martin Audit System. Installs as a native Windows application with a proper installer, desktop shortcut, and uninstaller.

## Architecture

```
User's PC                      Company Server (VM)          Infor CloudSuite
┌────────────────────┐       ┌──────────────────────┐     ┌────────────────┐
│  Electron App      │──────▶│  Node.js Backend     │────▶│  Data Lake     │
│  (.exe installer)  │ HTTPS │  (server/ folder)    │     │  (Compass)     │
│                    │       │                      │     │                │
│  • React frontend  │       │  • OAuth2 auth       │     │  • mingle-sso  │
│  • No credentials  │       │  • Compass queries   │     │  • mingle-ion  │
│  • app-config.json │       │  • Name enrichment   │     │                │
│    (backend URL)   │       │  • All credentials   │     │                │
└────────────────────┘       └──────────────────────┘     └────────────────┘
```

**Key:** The desktop app is just the UI. No credentials, no Infor access, no service account passwords. All of that lives on the server. The `app-config.json` file tells the app where to find the backend.

## Quick Start (Development)

### Prerequisites

- Node.js 18+
- Backend server running (locally or on a VM)

### 1. Install Dependencies

```bash
cd martin-audit-desktop
npm install
```

### 2. Configure Backend URL

Edit `app-config.json`:
```json
{
  "backendUrl": "http://localhost:3001/api"
}
```

Change this to your server address when deploying (e.g., `https://audit.martinsupply.local/api`).

### 3. Run in Development

```bash
# Terminal 1: Start the backend (if running locally)
cd server
npm start

# Terminal 2: Start the Electron app with hot reload
cd ..
npm run electron-dev
```

This launches React dev server + Electron window simultaneously. Code changes in `src/` hot reload instantly.

### 4. Run Frontend Only (browser, no Electron)

```bash
npm start
```

Opens in your browser at `http://localhost:3000` — useful for quick UI work.

## Building the Installer

### Build the .exe Installer

```bash
npm run electron-build
```

This:
1. Builds the React app into `build/`
2. Packages everything into an Electron app
3. Creates an NSIS installer in `dist/`

Output: `dist/Martin Audit System Setup 2.0.0.exe`

The installer includes:
- Install/uninstall wizard
- Desktop shortcut
- Start menu shortcut
- User-selectable install directory

### Build Without Installer (for testing)

```bash
npm run electron-pack
```

Creates an unpacked app in `dist/win-unpacked/` that you can run directly without installing.

## Deployment

### 1. Set Up the Backend Server (VM)

The `server/` folder runs on your company VM — not on user machines.

```bash
# On the VM:
cd server
npm install
cp .env.example .env
# Edit .env with your Infor credentials

# Start with PM2 for auto-restart
npm install -g pm2
pm2 start index.js --name martin-audit-api
pm2 save
pm2 startup
```

Put it behind nginx or IIS with HTTPS. See the main README for full nginx/IIS config.

### 2. Configure Active Directory (Optional)

AD integration restricts access to members of a specific security group. The Electron app detects the logged-in Windows username automatically and sends it with every request. The backend validates group membership against AD.

**Step 1 — Create an AD security group** (e.g., `Martin-Audit-Users`) and add your users to it.

**Step 2 — Create a service account** for the backend to query AD (e.g., `svc-audit-reader@martinsupply.local`). This account only needs read access to query group membership — no write permissions.

**Step 3 — Add these to `server/.env`:**
```
AD_ENABLED=true
AD_URL=ldap://your-domain-controller.martinsupply.local
AD_BASE_DN=dc=martinsupply,dc=local
AD_USERNAME=svc-audit-reader@martinsupply.local
AD_PASSWORD=your-ad-service-account-password
AD_ALLOWED_GROUPS=Martin-Audit-Users
```

**How it works:**
- `AD_ENABLED=false` (default) — anyone can use the app, no AD checks
- `AD_ENABLED=true` — backend checks if the Windows user is in `AD_ALLOWED_GROUPS`
- Group membership is cached for 15 minutes so AD isn't hit on every request
- If AD is unreachable, access is denied (fail-closed for security)
- Multiple groups supported: `AD_ALLOWED_GROUPS=Group-A,Group-B` (user needs to be in at least one)

**What users see:**
- If allowed: app loads normally, no login needed (single sign-on via Windows)
- If denied: a red "Access Denied" screen showing their username and which group to request

### 3. Configure the Installer

Before building the installer, update `app-config.json` with your server URL:

```json
{
  "backendUrl": "https://audit.martinsupply.local/api"
}
```

This file gets bundled into the installer. Users don't need to configure anything.

### 4. Distribute the Installer

The `.exe` from `dist/` can be:
- Distributed via network share
- Deployed via Group Policy (GPO) / SCCM
- Emailed to users

### 5. Updating the App

Build a new installer with the updated version number in `package.json`. Users install over the existing version — settings are preserved.

## Configuring Post-Install

If the backend URL needs to change after installation, users (or IT) can edit the config file at:

```
C:\Users\<username>\AppData\Local\Programs\martin-audit-system\resources\app-config.json
```

No reinstall needed — just edit and relaunch the app.

## Project Structure

```
martin-audit-desktop/
├── electron/
│   ├── main.js              # Electron main process — window creation, config loading
│   └── preload.js           # Secure bridge — exposes config to React without Node access
├── build-resources/
│   ├── icon.ico             # Windows app icon (taskbar, installer, shortcuts)
│   └── icon.png             # PNG icon (Electron window)
├── public/
│   ├── index.html           # HTML shell
│   └── triangle.svg         # Martin logo
├── src/                     # React frontend (same as web version)
│   ├── components/          # Shared UI components
│   ├── config/              # Theme, modules, ThemeContext
│   ├── hooks/               # useChangeSearch shared hook
│   ├── pages/               # 10 audit module pages + login + dashboard
│   ├── services/
│   │   └── api.js           # API client — reads backendUrl from Electron config
│   ├── utils/               # Formatting helpers
│   ├── App.js               # Main app
│   └── index.js             # Entry point
├── server/                  # Backend (deployed separately on VM)
│   ├── index.js             # Express server
│   ├── auth-ad.js           # Active Directory middleware — group membership checks
│   ├── changes.js           # Change detection engine
│   ├── compass.js           # Compass Data Lake client
│   ├── lookups.js           # Name enrichment caches
│   ├── tracked-fields.js    # Field registry (what to track per table)
│   └── .env.example         # Backend credentials template
├── app-config.json          # Backend URL config (bundled with installer)
├── package.json             # Dependencies, scripts, electron-builder config
└── README.md
```

## Scripts

| Script | What It Does |
|--------|-------------|
| `npm start` | React dev server in browser (no Electron) |
| `npm run electron-dev` | React + Electron together with hot reload |
| `npm run electron-build` | Build React + create Windows .exe installer |
| `npm run electron-pack` | Build React + create unpacked Electron app (no installer) |
| `npm run build` | Build React only (for manual packaging or web hosting) |

## Tech Stack

| Component | Technology | Purpose |
|-----------|-----------|---------|
| Desktop Shell | Electron 32 | Native Windows app wrapper |
| Installer | electron-builder + NSIS | .exe installer with shortcuts and uninstaller |
| Frontend | React 18 | UI framework |
| Styling | Inline styles + theme tokens | Dark/light mode |
| Backend | Express.js | API server (runs on VM, not on user machines) |
| Security | helmet, rate-limit, input sanitization | Server hardening |
| Auth | OAuth2 service account | Infor CloudSuite connection |
| Data | Compass Data Lake | Historical record versions via allvariations() |

---

*Built to replace Dragon Pack Audit — because you shouldn't have to pay twice for features you already had.*
