/**
 * Martin Audit System — Electron Main Process
 *
 * Creates the native window and loads the React app.
 * Reads backend URL from app-config.json so IT can configure
 * without rebuilding.
 */

const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

// ─── Windows User ───
const windowsUser = os.userInfo().username || process.env.USERNAME || 'unknown';

// ─── Config ───
// Reads from app-config.json next to the executable (production)
// or from project root (development)
function loadConfig() {
  const configPaths = [
    // Production: config sits next to the .exe in the install directory
    path.join(process.resourcesPath || '', 'app-config.json'),
    // Dev: project root
    path.join(__dirname, '..', 'app-config.json'),
  ];

  for (const p of configPaths) {
    try {
      if (fs.existsSync(p)) {
        const raw = fs.readFileSync(p, 'utf-8');
        console.log(`[CONFIG] Loaded from ${p}`);
        return JSON.parse(raw);
      }
    } catch (err) {
      console.warn(`[CONFIG] Failed to read ${p}:`, err.message);
    }
  }

  console.warn('[CONFIG] No app-config.json found, using defaults');
  return {};
}

const config = loadConfig();
const BACKEND_URL = config.backendUrl || 'http://localhost:3001/api';
// Frontend URL — derived from backend URL (same server, no /api)
const SERVER_URL = config.serverUrl || BACKEND_URL.replace(/\/api\/?$/, '');

// ─── Window ───

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1000,
    minHeight: 600,
    title: 'Martin Audit System',
    icon: path.join(__dirname, '..', 'build-resources', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
    // Clean look — no menu bar
    autoHideMenuBar: true,
  });

  // In dev, load from the React dev server
  // In production, load from the hosted server (not local files)
  const isDev = !app.isPackaged;

  if (isDev) {
    mainWindow.loadURL('http://localhost:3000');
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadURL(SERVER_URL);
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// ─── IPC: Expose config to renderer ───

ipcMain.handle('get-config', () => {
  return { backendUrl: BACKEND_URL, windowsUser };
});

// ─── App Lifecycle ───

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  app.quit();
});

app.on('activate', () => {
  if (mainWindow === null) createWindow();
});
