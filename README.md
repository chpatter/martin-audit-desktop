# ▶ Martin Audit System — Desktop Edition

**CloudSuite Distribution Audit Log Viewer** — A native Windows desktop app that tracks field-level changes across 10 modules in Infor CloudSuite SXe. Built to replace Agile Dragon's Dragon Pack Audit.

The app queries the Compass Data Lake's `allvariations()` function, which returns every historical version of a record. It compares consecutive versions to detect what changed, when, and by whom.

## Architecture

```
User's PC                      Company Server (VM)          Infor CloudSuite
┌────────────────────┐       ┌──────────────────────┐     ┌────────────────┐
│  Electron App      │─────▶│  Node.js Backend     │────▶│  Data Lake     │
│  (thin shell)      │ HTTPS │  + React Frontend    │     │  (Compass)     │
│                    │       │  (server/ + build/)  │     │                │
│  • No credentials  │       │                      │     │  • mingle-sso  │
│  • No frontend     │       │  • OAuth2 auth       │     │    (auth)      │
│    code bundled    │       │  • AD group checks   │     │  • mingle-ion  │
│  • Just opens the  │       │  • Compass queries   │     │    (Compass)   │
│    server URL      │       │  • Name enrichment   │     │                │
│  • app-config.json │       │  • Input sanitization│     │                │
│    (server URL)    │       │  • Rate limiting     │     │                │
└────────────────────┘       └──────────────────────┘     └────────────────┘
```

The desktop app is a thin Electron shell — it opens the server URL in a native window. No credentials, no frontend code, and no Infor access lives on user machines. Everything runs on the server.

### How It Works

1. **User opens the app** — Electron loads the React frontend from the server URL
2. **AD validates access** — the app sends the Windows username; the backend checks AD group membership
3. **Backend authenticates to Infor** via OAuth2 service account (grant_type=password)
4. **Queries Compass Data Lake** using `infor.allvariations('tablename')` — returns every historical version of every record in that table
5. **Compares consecutive versions** — for each tracked field, if the value differs between version N and version N+1, that's a change
6. **Enriches results** — looks up vendor names, customer names, and operator names from cached arsc/apsv/sasoo data
7. **Frontend displays** changes in a sortable, filterable table with CSV export

### Why Server-Hosted Frontend?

Since Electron loads the frontend from the server instead of bundling it locally, frontend and backend updates deploy to the VM — users get changes automatically on next launch. The installer only needs to be rebuilt if `app-config.json` or the Electron shell itself changes, which is rare.

## Modules

| Module | Tables | Tracked Fields | Description |
|--------|--------|---------------|-------------|
| **Catalog** | ICSC | 48 | Product catalog — pricing, descriptions, vendor info, UOM |
| **Customers** | ARSC, ARSS | 45 + 45 | Customer master and ship-to records — address, terms, reps, credit |
| **Orders** | OEEH, OEEL | 65 + 55 | Sales order headers and lines — stage, pricing, quantities, ship-to |
| **Pricing-Customer** | PDSC | 77 | Customer price/discount records — multipliers, qty breaks, contracts |
| **Pricing-Vendor** | PDSV | 44 | Vendor cost agreements and pricing |
| **Prod/Whse** | ICSP, ICSW | 12 + 20 | Product master and warehouse-level settings |
| **Purchases** | POEH, POEL | 33 + 20 | Purchase order headers and lines — stage, dates, costs, quantities |
| **Security** | SASOO, PV_USER, PV_SECURE, AUTHSECURE | 90 + 46 + 3 + 10 | Operator permissions, function security, auth settings |
| **Transfers** | WTEH, WTEL | 9 + 11 | Warehouse transfer headers and lines |
| **Vendors** | APSV, APSS | 63 + 47 | Vendor master and ship-from records — banking, 1099, freight, terms |

### Tracked Fields

Each table has a curated list of fields the app monitors for changes, defined in `server/tracked-fields.js`. Fields were selected by comparing against Agile Dragon's output plus additional fields identified as valuable from the raw Compass data.

Every tracked field includes a human-readable **label** (e.g., "Stage Code") and a **description** explaining what the field means (e.g., "0 = Quoted, 1 = Ordered, 2 = Picked...").

To add a new tracked field, add it to the appropriate table's object in `server/tracked-fields.js`. No other code changes needed — the comparison engine picks it up automatically.

## Quick Start (Development)

### Prerequisites

- Node.js 18+

### 1. Install Dependencies

```bash
cd martin-audit-desktop

# Frontend + Electron dependencies
npm install

# Backend dependencies
cd server
npm install
cd ..
```

### 2. Configure Environment

**Backend** — copy the template and fill in your Infor credentials:
```bash
cd server
copy .env.example .env
```

Edit `server/.env` with your Infor OAuth2 credentials. See the Environment Variables section below for details on each field.

**Frontend** (optional for dev) — only needed if running the frontend in a browser without Electron:
```bash
copy .env.example .env.local
```

### 3. Configure Server URL

Edit `app-config.json`:
```json
{
  "backendUrl": "http://localhost:3001/api",
  "serverUrl": "http://localhost:3000"
}
```

In production, both point to the VM (e.g., `https://audit.martin.local/api` and `https://audit.martin.local`).

### 4. Run in Development

```bash
# Terminal 1: Start the backend
cd server
npm start

# Terminal 2: Start the Electron app with hot reload
cd ..
npm run electron-dev
```

This launches the React dev server + Electron window simultaneously. Code changes in `src/` hot reload instantly.

### 5. Run Frontend Only (browser, no Electron)

```bash
npm start
```

Opens in your browser at `http://localhost:3000` — useful for quick UI work without Electron.

## Building the Installer

### Build the .exe Installer

Run PowerShell as Administrator:

```bash
npm run electron-build
```

This creates an NSIS installer in `dist/`.

Output: `dist/Martin Audit System Setup 2.0.0.exe`

The installer includes:
- Install/uninstall wizard
- Desktop shortcut
- Start menu shortcut
- User-selectable install directory
- Uninstaller (visible in Settings → Apps)

**Note:** The installer must be built from an Administrator PowerShell session. The `"extends": null` line must be present in the `"build"` section of `package.json` or the build will fail looking for `build/electron.js`.

### Build Without Installer (for testing)

```bash
npm run electron-pack
```

Creates an unpacked app in `dist/win-unpacked/` that you can run directly without installing.

## Environment Variables

### Backend (`server/.env`)

| Variable | Required | Description |
|----------|----------|-------------|
| `PORT` | No | Backend port (default: 3001) |
| `INFOR_TENANT_ID` | Yes | Infor CloudSuite tenant identifier |
| `INFOR_SSO_BASE` | Yes | Infor SSO auth URL (typically `https://mingle-sso.inforcloudsuite.com`) |
| `INFOR_ION_BASE` | Yes | Infor ION API base URL (typically `https://mingle-ionapi.inforcloudsuite.com`) |
| `INFOR_CLIENT_ID` | Yes | OAuth2 client ID from ION API authorized app |
| `INFOR_CLIENT_SECRET` | Yes | OAuth2 client secret |
| `INFOR_USERNAME` | Yes | Service account username (the long string from grant_type=password flow) |
| `INFOR_PASSWORD` | Yes | Service account password (may contain special characters — wrap in double quotes) |
| `INFOR_CONO` | No | Company number (default: 1) |
| `INFOR_OPER` | Yes | SXe operator code for API login (e.g., `MAUD`) |
| `ALLOWED_ORIGINS` | No | CORS allowed origins, comma-separated (default: `http://localhost:3000`) |
| `AD_ENABLED` | No | Enable Active Directory auth (default: `false`) |
| `AD_URL` | When AD enabled | LDAP URL to domain controller (e.g., `ldap://16DCFLORENCE.martin.local`) |
| `AD_BASE_DN` | When AD enabled | Domain base DN (e.g., `DC=martin,DC=local`) |
| `AD_USERNAME` | When AD enabled | AD service account for group lookups (e.g., `MartinAudit@martin.local`) |
| `AD_PASSWORD` | When AD enabled | AD service account password |
| `AD_ALLOWED_GROUPS` | When AD enabled | Comma-separated security groups (e.g., `Martin-Audit-Users`) |

### Electron Config (`app-config.json`)

| Field | Description |
|-------|-------------|
| `backendUrl` | Backend API URL (e.g., `https://audit.martin.local/api`) |
| `serverUrl` | Frontend URL that Electron opens (e.g., `https://audit.martin.local`) |

### Frontend (`.env.local`) — Development Only

| Variable | Description |
|----------|-------------|
| `REACT_APP_API_BASE` | Backend API URL for browser dev (e.g., `http://localhost:3001/api`) |

## Deployment

### 1. Set Up the Backend Server (VM)

The `server/` folder and the React build both run on the VM — not on user machines.

```bash
# On the VM:
cd martin-audit-desktop

# Install all dependencies
npm install
cd server
npm install
cd ..

# Configure backend credentials
copy server\.env.example server\.env
# Edit server\.env with Infor and AD credentials

# Build the React frontend
npm run build

# Install PM2 globally for process management
npm install -g pm2

# Start the backend with PM2 (auto-restart on crash)
cd server
pm2 start index.js --name martin-audit-api
pm2 save
pm2 startup
```

The React `build/` folder contains the static frontend files. Your web server (IIS or nginx) serves these to Electron clients and proxies `/api/*` requests to the Node.js backend on port 3001.

### 2. Configure Active Directory

AD integration restricts access to members of a specific security group. The Electron app detects the logged-in Windows username automatically and sends it as an `X-Windows-User` header with every request. The backend validates group membership via LDAP.

**Step 1 — Create an AD security group** in ADUC (on-prem so it syncs to Entra in hybrid environments):
- Group name: `Martin-Audit-Users`
- Group scope: Global
- Group type: Security
- Add your users as members

**Step 2 — Create or designate a service account** for the backend to query AD (e.g., `MartinAudit@martin.local`). This account only needs default domain user read access — no special permissions.

**Step 3 — Configure `server/.env`:**
```
AD_ENABLED=true
AD_URL=ldap://16DCFLORENCE.martin.local
AD_BASE_DN=DC=martin,DC=local
AD_USERNAME=MartinAudit@martin.local
AD_PASSWORD=your-ad-service-account-password
AD_ALLOWED_GROUPS=Martin-Audit-Users
```

**How it works:**
- `AD_ENABLED=false` (default) — no AD checks, anyone can access the app
- `AD_ENABLED=true` — backend checks if the Windows user is in `AD_ALLOWED_GROUPS`
- Group membership is cached for 15 minutes so AD isn't queried on every request
- If AD is unreachable, access is denied (fail-closed for security)
- Multiple groups supported: `AD_ALLOWED_GROUPS=Group-A,Group-B` (user needs to be in at least one)

**What users see:**
- If allowed: app loads normally, no login needed (single sign-on via Windows)
- If denied: an "Access Denied" screen showing their username and which group to request

### 3. Set Up HTTPS (IIS or nginx)

The server needs HTTPS so the `X-Windows-User` header and audit data aren't transmitted in plaintext.

**IIS (Windows Server):**
1. Build the frontend: `npm run build`
2. Create an IIS site pointing to the `build/` folder
3. Add a URL Rewrite rule for SPA fallback (all non-file requests → `index.html`)
4. Configure Application Request Routing (ARR) to reverse proxy `/api/*` → `http://localhost:3001`
5. Add an SSL binding with an internal certificate from your AD Certificate Authority

**nginx (Linux):**
```nginx
server {
    listen 443 ssl;
    server_name audit.martin.local;

    ssl_certificate     /etc/ssl/certs/your-cert.pem;
    ssl_certificate_key /etc/ssl/private/your-key.pem;

    # Serve React frontend
    root /path/to/martin-audit-desktop/build;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    # Proxy API calls to Node.js backend
    location /api/ {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 120s;
    }
}

server {
    listen 80;
    server_name audit.martin.local;
    return 301 https://$host$request_uri;
}
```

### 4. Configure and Build the Installer

Update `app-config.json` with the VM's URL before building:

```json
{
  "backendUrl": "https://audit.martin.local/api",
  "serverUrl": "https://audit.martin.local"
}
```

Build the installer from an Administrator PowerShell:

```bash
npm run electron-build
```

### 5. Distribute the Installer

The `.exe` from `dist/` can be:
- Distributed via network share
- Deployed via Group Policy (GPO) / SCCM
- Emailed to users

Users install it, open it, and they're in — no configuration needed. Windows SSO handles authentication.

### 6. Updating the App

**Frontend or backend changes:** Deploy updated code to the VM. Users get changes automatically on next launch — no reinstall needed.

**Electron shell or config changes:** Rebuild the installer and redistribute. Users install over the existing version.

## Security

- **Helmet** — sets HTTP security headers (X-Frame-Options, X-Content-Type-Options, HSTS, etc.)
- **Rate limiting** — 100 requests per minute per IP via `express-rate-limit`
- **Input sanitization** — all user inputs are sanitized before being interpolated into Compass SQL queries
- **Error message sanitization** — internal error details logged server-side, never sent to clients
- **CORS restriction** — only origins listed in `ALLOWED_ORIGINS` can call the backend
- **SXe proxy whitelisting** — `/api/sxe/*` only forwards to pre-approved endpoint paths
- **Active Directory** — group-based access control with 15-minute membership cache and fail-closed behavior
- **Credential isolation** — all secrets live in `server/.env` on the VM; Electron clients have zero credentials
- **Context isolation** — Electron's `contextIsolation: true` and `nodeIntegration: false` prevent the renderer from accessing Node.js APIs

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/health` | Server status — uptime and auth state |
| `GET` | `/api/auth/status` | Infor connection status — operator, cono, Windows user |
| `POST` | `/api/auth/reconnect` | Force re-authentication to Infor |
| `GET` | `/api/changes/po/:pono` | All POEH + POEL changes for a specific PO |
| `GET` | `/api/changes/recent` | Recent changes (default: last 7 days) |
| `POST` | `/api/changes/search` | Full filter search across any module |
| `POST` | `/api/changes/cancel` | Cancel an in-progress Compass query |
| `POST` | `/api/sxe/*` | Proxy to SXe REST APIs (whitelisted paths only) |

### Search Parameters (`POST /api/changes/search`)

| Parameter | Type | Description |
|-----------|------|-------------|
| `pono` | string | Single record number |
| `posuf` | string | Record suffix |
| `ponos` | array | Multiple records: `[{ pono: "123" }, { pono: "456", posuf: "2" }]` |
| `fromDate` | string | Start date (YYYY-MM-DD) |
| `toDate` | string | End date (YYYY-MM-DD) |
| `whse` | string | Single warehouse filter |
| `whses` | array | Multiple warehouses |
| `vendno` | string | Vendor number filter |
| `custno` | string | Customer number filter |
| `prod` | string | Product number filter |
| `limit` | number | Max records to return |
| `source` | string | Single table to query |
| `tables` | array | Multiple tables to query |
| `includeNew` | boolean | Include initial record creation entries (default: true) |

## How to Add a New Module

1. **Add table config** in `server/tracked-fields.js` — define the primary key mapping:
   ```js
   tablename: { recordKey: 'keyfield', suffixKey: null, lineKey: null, recordKeyType: 'number' }
   ```

2. **Add tracked fields** in `server/tracked-fields.js`:
   ```js
   tablename: {
     fieldname: { label: 'Human Label', desc: 'What this field means' },
   }
   ```

3. **Create a page** in `src/pages/NewModulePage.js` — follow any existing page as a template. Each page defines: `SOURCE_TABLES`, `SOURCE_OPTIONS`, `FILTER_KEYS`, `FILTER_LABELS`, `COLUMNS`, `CSV_HEADERS`, `csvRowMapper`.

4. **Register the module** in `src/config/modules.js`:
   ```js
   { id: 'newmodule', label: 'New Module', icon: '📌', active: true, badge: 'CHANGES', description: 'Description' }
   ```

5. **Add the import and route** in `src/App.js` — add to imports and the `PAGE_MAP` object.

The shared `useChangeSearch` hook, `FilterBar`, `ChangesTable`, `ResultFilters`, and `StatsBar` components handle everything else automatically.

## Project Structure

```
martin-audit-desktop/
├── electron/
│   ├── main.js              # Electron main process — loads server URL, detects Windows user
│   └── preload.js           # Secure bridge — exposes config to React via contextBridge
├── build-resources/
│   ├── icon.ico             # Windows app icon (taskbar, installer, shortcuts)
│   └── icon.png             # PNG icon (Electron window)
├── public/
│   ├── index.html           # HTML shell
│   └── triangle.svg         # Martin red triangle logo
├── src/
│   ├── components/
│   │   ├── ChangesTable.js  # Main data table — sortable columns, expandable rows
│   │   ├── ExpandedRow.js   # Expanded row detail view
│   │   ├── FilterBar.js     # Search bar — record #, source, warehouse, dates, etc.
│   │   ├── MultiSelect.js   # Multi-select dropdown for column filters
│   │   ├── PODetail.js      # PO detail drawer with timeline and costing tabs
│   │   ├── ResultFilters.js # Column filter dropdowns (post-search, client-side)
│   │   ├── Sidebar.js       # Navigation sidebar with module list and theme toggle
│   │   ├── StatsBar.js      # Summary bar showing change counts by source table
│   │   └── UI.js            # Shared primitives (Badge, GlowDot, StageBadge, etc.)
│   ├── config/
│   │   ├── ThemeContext.js  # React context for dark/light theme with localStorage
│   │   ├── modules.js       # Module definitions (id, label, icon, tables, badge)
│   │   └── theme.js         # Design tokens — colors, fonts, radii, shadows
│   ├── hooks/
│   │   └── useChangeSearch.js # Shared hook — search, filter, sort, CSV export logic
│   ├── pages/
│   │   ├── CatalogPage.js   # ICSC catalog changes
│   │   ├── CustomersPage.js # ARSC + ARSS customer changes
│   │   ├── LoginPage.js     # Auto-connect login with AD denial handling
│   │   ├── OrdersPage.js    # OEEH + OEEL order changes
│   │   ├── PricingCustPage.js # PDSC customer pricing changes
│   │   ├── PricingVendPage.js # PDSV vendor pricing changes
│   │   ├── ProdWhsePage.js  # ICSP + ICSW product/warehouse changes
│   │   ├── PurchasesPage.js # POEH + POEL purchase order changes
│   │   ├── SecurityPage.js  # SASOO + PV_USER + PV_SECURE + AUTHSECURE
│   │   ├── TransfersPage.js # WTEH + WTEL warehouse transfer changes
│   │   └── VendorsPage.js   # APSV + APSS vendor changes
│   ├── services/
│   │   └── api.js           # API client — reads config from Electron, sends X-Windows-User
│   ├── utils/
│   │   └── format.js        # Date/time formatting helpers
│   ├── App.js               # Main app — dashboard, routing, header
│   └── index.js             # React entry point, ThemeProvider wrapper
├── server/
│   ├── index.js             # Express server — auth, queries, rate limiting, proxy
│   ├── auth-ad.js           # Active Directory middleware — LDAP group membership checks
│   ├── changes.js           # Change detection engine — compares record versions
│   ├── compass.js           # Compass Data Lake client — submit, poll, fetch pattern
│   ├── lookups.js           # Name enrichment — caches vendor/customer/operator names
│   ├── tracked-fields.js    # Field registry — which fields to track per table (19 tables)
│   ├── package.json         # Backend dependencies
│   └── .env.example         # Backend environment template
├── app-config.json          # Server URL config (bundled with Electron installer)
├── .env.example             # Frontend environment template (dev only)
├── .gitignore               # Ignores .env, node_modules, build, dist
├── package.json             # Frontend deps, Electron config, build scripts
└── README.md
```

## Scripts

| Script | What It Does |
|--------|-------------|
| `npm start` | React dev server in browser (no Electron) |
| `npm run electron-dev` | React + Electron together with hot reload |
| `npm run electron-build` | Build React + create Windows .exe installer (run as Admin) |
| `npm run electron-pack` | Build React + create unpacked Electron app (no installer) |
| `npm run build` | Build React only (for deploying frontend to VM) |

## Tech Stack

| Component | Technology | Purpose |
|-----------|-----------|---------|
| Desktop Shell | Electron 32 | Native Windows app — opens server URL in a native window |
| Installer | electron-builder + NSIS | .exe installer with shortcuts and uninstaller |
| Frontend | React 18 | UI framework |
| Styling | Inline styles + theme tokens | Dark/light mode, no CSS build step |
| Backend | Express.js | API server (runs on VM) |
| Security | helmet, express-rate-limit, input sanitization | HTTP headers, rate limiting, SQL injection prevention |
| Auth (Infor) | OAuth2 service account (grant_type=password) | Compass Data Lake and SXe API access |
| Auth (Users) | Active Directory via LDAP | Security group-based access control with Windows SSO |
| Data | Compass Data Lake (allvariations) | Historical record versions across 19 tables |
| Enrichment | Cached ARSC, APSV, SASOO lookups | Vendor/customer/operator display names |

## Credential Rotation

If credentials are compromised:

**Infor:** Regenerate OAuth2 client credentials in the ION API portal, update `server/.env`, restart backend.

**Active Directory:** Reset the AD service account password, update `server/.env`, restart backend.

---

*Built to replace Dragon Pack Audit — because you shouldn't have to pay twice for features you already had.*
