# iOS Jailbreak Assistant

A professional **Windows 10 / Windows 11** desktop application built with **Electron**, **React**, **Node.js**, and **SQLite** for authorized iOS device identification, verified jailbreak compatibility checking, trusted tool hash verification, and backup/recovery guidance.

> **Authorized Research & Maintenance Only:** This application does **not** bypass iPhone passcodes, iCloud Activation Lock, or MDM protections, does **not** extract another person's private data, does **not** include custom exploits, does **not** execute downloaded binaries, and never claims a device is jailbroken without verification.

---

## Features

- **Real Device Detection (Zero Mock Data)**
  - **OS USB Probe:** Built-in Windows PowerShell `Get-PnpDevice` (`VID_05AC`) detection for Normal (`12A8` / `12AC`), Recovery (`1281`), and DFU (`1227`) modes — works even without third-party C++ addons or `libimobiledevice`. (Uses `lsusb` on Linux.)
  - **Pure-Node Apple `usbmuxd` Client:** Directly queries Apple Mobile Device Service on `127.0.0.1:27015` (Windows) or `/var/run/usbmuxd` (Unix) using the binary header + XML plist `ListDevices` protocol.
  - **`libimobiledevice` & `libirecovery` Integration:** Safe `execFile` wrappers for `idevice_id`, `ideviceinfo`, `ideviceinfo -q com.apple.mobile.battery`, and `irecovery -q` to retrieve model, identifier (`ProductType`), iOS version, build number, and battery telemetry when installed and trusted.
  - Clearly reports unavailable fields and exact missing prerequisites instead of simulating data.
  - Sensitive identifiers (UDID, Serial Number, ECID) are masked by default with an explicit owner reveal toggle.
- **Verified Jailbreak Compatibility Checker**
  - Backed by a normalized **SQLite** database of verified upstream rules sourced from `ios.cfw.guide`, `opa334/Dopamine`, `palera1n/palera1n`, `staturnzz/amethyst`, and official project repositories (**last verified: `2026-12-15`**).
  - Evaluates exact iPhone model (`iPhone 5s` through `iPhone 18 Pro Max` / `iPhone Duo`), SoC family & architecture (`A7`–`A20 Pro`), iOS version (inclusive semver ranges), and optional Apple **build number** (e.g., `20H18` RC vs. `20H19` final, Yellow iPhone 14 `20D50`).
  - Displays matched methods, known limitations, required preparation steps, upstream source links, verification dates, and persisted check history.
- **Jailbreak Tool Manager & Hash Verifier**
  - Lists verified existing upstream projects (`Dopamine`, `palera1n`, `palen1x`, `Amethyst`, `Taurine`, `Odyssey`, `TrollStore`, `TrollInstallerX`, `TrollRestore`, `PlumeImpactor`, `NathanLR`, `Electra`, `unc0ver`).
  - Live **Check Official Releases** queries the official GitHub Releases API (allowlisted repositories only).
  - **Direct Official Downloads:** Streams artifacts exclusively from allowlisted HTTPS GitHub release hosts with progress bar and automatic SHA-256 verification (deletes file immediately on hash mismatch; **never executes** downloaded files).
  - **Local File Hash Verifier:** Computes real SHA-256 / SHA-1 digests locally using Node.js `crypto` streams and logs audit results in SQLite.
- **Backup & Recovery Module**
  - Persisted interactive backup preparation & verification checklist.
  - **Local Apple Backup Metadata Inspector:** Parses real XML and binary (`bplist00`) `Info.plist`, `Manifest.plist`, and `Status.plist` files in standard Windows Apple Devices / iTunes `MobileSync\Backup` folders (checks encryption status, `SnapshotState`, `Manifest.db`, size — **never reads messages, photos, contacts, or Keychain**).
  - Destructive-action **Data-Loss Warning Modal** before revealing restore instructions.
  - Hardware-accurate **Recovery Mode** and **DFU Mode** button sequences (`iPhone 8–18`, `iPhone 7/7+`, `iPhone 6s / SE 1st gen & earlier`) plus troubleshooting guide.
- **Structured Logging & Diagnostics**
  - JSON-structured logs persisted in SQLite + rotating `application.jsonl` file (`5 MB` rotation) with automatic scrubbing of UDIDs, serial numbers, and credential fields.
  - Filter by level/module/search, export as JSON or CSV, clear with confirmation modal, and export redacted diagnostic reports.
- **Security Hardening**
  - Electron runs with `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`, strict CSP, and a narrow `contextBridge` IPC allowlist.
  - External links open only after passing a strict HTTPS upstream domain allowlist check (`shell.openExternal`).

---

## Project Folder Structure

```text
ios-jailbreak-assistant/
├── electron/
│   ├── main.js                   # Electron main process, hardened BrowserWindow, IPC setup
│   ├── preload.js                # Strict contextBridge API allowlist
│   └── windowState.js            # Window size/position persistence
├── src/
│   ├── shared/
│   │   ├── constants.js          # USB VID/PIDs, allowlists, IPC channels, security policy
│   │   ├── deviceCatalog.js      # Verified Apple iPhone identifier map (iPhone6,1–iPhone19,4)
│   │   ├── validators.js         # Strict input, hash, path, setting, and URL validators
│   │   └── versionUtils.js       # iOS version comparison & build constraint matching
│   ├── main/
│   │   ├── bootstrap.js          # Shared backend initialization (SQLite + logger + toolManager)
│   │   ├── config/
│   │   │   └── paths.js          # OS-aware %APPDATA%, download, and MobileSync backup paths
│   │   ├── database/
│   │   │   ├── schema.js         # Normalized SQLite schema
│   │   │   ├── seedData.js       # Verified tools & compatibility rules (2026-12-15)
│   │   │   ├── sqliteDatabase.js # sql.js (SQLite 3 WASM) wrapper with atomic disk persistence
│   │   │   └── repositories.js   # Data-access repositories
│   │   ├── ipc/
│   │   │   └── registerHandlers.js # Validated Electron IPC handlers
│   │   └── services/
│   │       ├── backupService.js      # Local Apple backup plist inspector
│   │       ├── compatibilityEngine.js# SQLite compatibility evaluator
│   │       ├── diagnosticsService.js # Redacted diagnostic report builder
│   │       ├── logger.js             # Structured SQLite + JSONL logger
│   │       ├── securityGuard.js      # Redaction, HTTPS allowlists, path traversal guards
│   │       ├── toolManager.js        # GitHub release check, safe download, SHA-256 verifier
│   │       └── deviceDetection/
│   │           ├── index.js          # Detection orchestrator
│   │           ├── libimobiledevice.js # idevice_id, ideviceinfo, irecovery CLI wrapper
│   │           ├── plistCodec.js     # XML & binary Apple plist parser
│   │           ├── usbProbe.js       # Windows PowerShell PnP & Linux lsusb probe
│   │           └── usbmuxdClient.js  # Pure-Node Apple usbmuxd TCP/socket client
│   └── renderer/
│       ├── index.html
│       ├── main.jsx
│       ├── App.jsx
│       ├── styles/index.css
│       ├── utils/
│       │   ├── api.js            # Electron IPC + optional companion API bridge
│       │   └── formatters.js
│       ├── components/
│       │   ├── common/           # Card, StatusBadge, ProgressBar, Modal, EmptyState, CopyButton, AlertBanner
│       │   └── layout/           # Sidebar, TopBar
│       └── pages/                # Dashboard, ConnectedDevice, Compatibility, JailbreakTools, BackupRecovery, Documentation, Logs, Settings
├── scripts/
│   └── preview-server.js         # Optional local HTTP preview serving dist/ + real backend APIs
├── tests/                        # Node.js built-in test suite (unit + SQLite + integration)
├── assets/icon.svg
├── build/.gitkeep
├── electron-builder.yml
├── package.json
├── tailwind.config.js
├── postcss.config.js
└── vite.config.js
```

---

## Prerequisites (Windows 10 / Windows 11)

1. **Node.js 18.18+ (LTS 20 or 22 recommended)** — [nodejs.org](https://nodejs.org/)
2. **Apple USB Drivers / Mobile Device Service** (for real iPhone detection & backups):
   - Install **Apple Devices** from the Microsoft Store **or** standalone **iTunes** for Windows.
   - This provides USB drivers and runs Apple Mobile Device Service on `127.0.0.1:27015`.
3. **Optional: `libimobiledevice` & `libirecovery` binaries** (for full lockdownd telemetry — model, iOS version, build number, battery level):
   - Place `idevice_id.exe`, `ideviceinfo.exe`, and `irecovery.exe` (plus required DLLs) either on your Windows `PATH` or in a dedicated folder (e.g., `C:\Tools\libimobiledevice`) and configure the folder inside **Settings**.
   - Without `libimobiledevice`, built-in Windows PnP still detects Normal, Recovery (`PID_1281`), and DFU (`PID_1227`) modes.

> **Why `sql.js` (SQLite 3 WASM)?** It runs real SQLite 3 (full SQL schema, foreign keys, transactions, indexes, `.sqlite` binary database files on disk) with **zero** native C++ compilation requirements on Windows (`node-gyp` / Visual Studio Build Tools are not required).

---

## Installation & Development

```bash
# 1. Install dependencies
npm install

# 2. Run automated unit & integration tests (SQLite, compatibility, hashing, plist, usbmuxd)
npm test

# 3. Launch in Electron development mode (Vite HMR + Electron desktop window)
npm run dev
```

To build the production React renderer only:

```bash
npm run build
```

To launch the production Electron app locally after building:

```bash
npm start
```

Optional companion web preview (uses the exact same real Node.js + SQLite backend without opening an Electron window):

```bash
npm run build
npm run preview:backend
# Open http://127.0.0.1:4177
```

---

## Windows Build Instructions (Installer & Portable `.exe`)

Packaging is configured via `electron-builder.yml` to produce both an **NSIS installer** (`x64` & `arm64`) and a **portable executable** (`x64`).

1. *(Optional)* Convert `assets/icon.svg` to a multi-size Windows `build/icon.ico` (16–256px) for a custom `.exe` icon.
2. Run on Windows 10/11 (PowerShell or Command Prompt):

```powershell
npm install
npm test
npm run dist:win
```

Output artifacts are created under `release/`:
- `iOS Jailbreak Assistant-1.0.0-win-x64.exe` (NSIS Installer)
- `iOS Jailbreak Assistant-1.0.0-win-arm64.exe` (NSIS Installer for Windows on ARM)
- For a portable build only: `npm run dist:win:portable`
- For an unpacked directory build (fast testing): `npm run dist:win:dir`

> **Code Signing Note:** Unsigned Windows executables trigger a SmartScreen warning on other PCs. Configure `WIN_CSC_LINK` and `WIN_CSC_KEY_PASSWORD` environment variables before running `npm run dist:win` to sign releases for distribution.

---

## Data Storage Locations

On Windows, user data is stored in:
- **SQLite Database:** `%APPDATA%\iOS Jailbreak Assistant\ios-jb-assistant.sqlite`
- **Structured Log File:** `%APPDATA%\iOS Jailbreak Assistant\logs\application.jsonl`
- **Window State:** `%APPDATA%\iOS Jailbreak Assistant\window-state.json`
- **Default Official Downloads:** `%USERPROFILE%\Downloads\iOS-Jailbreak-Assistant\`

---

## Vercel Web Deployment (Optional Cloud Companion)

The repository also includes `vercel.json` and `api/jb.js` so deploying to **Vercel** runs the real SQLite 3 (`sql.js` WASM in-memory) compatibility engine, tool catalog, and live GitHub Releases checker without 404 errors:

- **`api/jb.js`** serves `/jb-api/*` and `/api/*` via `vercel.json` rewrites (`includeFiles` bundles `sql-wasm.wasm`).
- **Browser SHA-256 / SHA-1 Hashing:** Clicking **Browse** in **Jailbreak Tools** hashes a local file privately in the browser via the Web Crypto API (zero upload).
- **Persistence:** Checklist toggles, compatibility check history, hash verification history, and settings persist in browser `localStorage` in cloud mode.
- **Honest Hardware Limitations:** Cloud web deployments have no access to your PC's USB ports or local Windows `MobileSync\Backup` folders; use the Windows Electron build (`npm run dist:win`) for real USB/usbmuxd/`libimobiledevice` detection and backup inspection.

---

## Running Tests

```bash
npm test
```

The test suite (`tests/*.test.js`) validates:
- Product identifier, iOS version, Apple build number, SHA-256/SHA-1, and setting validators
- Strict HTTPS domain & GitHub download host allowlists + filename sanitization
- Verified compatibility matrix evaluation across A7–A20 iPhone families, including build-specific rules (`20H18` RC vs `20H19` final, Yellow iPhone 14 `20D50`)
- Real SHA-256 hashing (`verified_match`, `mismatch`, `no_reference`) & SQLite audit trail
- Real Apple MobileSync XML plist backup inspection & folder UDID privacy redaction
- Pure-Node `usbmuxd` binary packet encode/decode roundtrip & Windows PnP / Linux `lsusb` VID/PID parsing
- File-backed SQLite persistence across restarts, log scrubbing, CSV export, path-traversal guards, and user-data reset

---

## Official Upstream References

Compatibility data and release digests in this repository were verified on **`2026-12-15`** against:
- [ios.cfw.guide](https://ios.cfw.guide/faq/)
- [opa334/Dopamine](https://github.com/opa334/Dopamine/releases)
- [palera1n/palera1n](https://github.com/palera1n/palera1n/releases) & [palera1n/palen1x](https://github.com/palera1n/palen1x/releases)
- [staturnzz/amethyst](https://github.com/staturnzz/amethyst/releases)
- [opa334/TrollStore](https://github.com/opa334/TrollStore/releases)
- [claration/impactor (PlumeImpactor)](https://github.com/claration/impactor/releases)
- [Odyssey-Team/Taurine](https://github.com/Odyssey-Team/Taurine/releases) & [Odyssey-Team/Odyssey](https://github.com/Odyssey-Team/Odyssey/releases)
- [alfiecg24/TrollInstallerX](https://github.com/alfiecg24/TrollInstallerX/releases) & [JJTech0130/TrollRestore](https://github.com/JJTech0130/TrollRestore/releases)
- [The Apple Wiki — Models](https://theapplewiki.com/wiki/Models)
- [libimobiledevice](https://libimobiledevice.org/)

Always re-check upstream documentation before performing any firmware or jailbreak operation.

## License

MIT
