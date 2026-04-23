/**
 * API Client
 *
 * In Electron: reads backend URL and Windows username from app-config.json
 * via the preload bridge. Sends X-Windows-User header with every request
 * for AD group validation on the backend.
 *
 * In browser dev: falls back to REACT_APP_API_BASE env var or /api.
 */

let API_BASE = process.env.REACT_APP_API_BASE || '/api';
let WINDOWS_USER = '';
let configLoaded = false;

// Load config from Electron if available (async, called once at startup)
async function ensureConfig() {
  if (configLoaded) return;
  configLoaded = true;
  try {
    if (window.electronAPI) {
      const config = await window.electronAPI.getConfig();
      if (config?.backendUrl) {
        API_BASE = config.backendUrl;
        console.log('[API] Backend URL from config:', API_BASE);
      }
      if (config?.windowsUser) {
        WINDOWS_USER = config.windowsUser;
        console.log('[API] Windows user:', WINDOWS_USER);
      }
    }
  } catch {
    // Not in Electron, use default
  }
}

// Build headers — always includes Windows user if available
function getHeaders(extra = {}) {
  const headers = { ...extra };
  if (WINDOWS_USER) {
    headers['X-Windows-User'] = WINDOWS_USER;
  }
  return headers;
}

class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

async function get(endpoint) {
  await ensureConfig();
  const res = await fetch(`${API_BASE}${endpoint}`, {
    headers: getHeaders(),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new ApiError(err.message || `Failed: ${res.status}`, res.status, err);
  }
  return res.json();
}

async function post(endpoint, body = {}) {
  await ensureConfig();
  const res = await fetch(`${API_BASE}${endpoint}`, {
    method: 'POST',
    headers: getHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new ApiError(err.message || `Failed: ${res.status}`, res.status, err);
  }
  return res.json();
}

// ─── Helpers ───
export function getWindowsUser() { return WINDOWS_USER; }

// ─── Auth ───
export async function checkBackendStatus() {
  try { return await get('/auth/status'); }
  catch (err) {
    if (err.status === 403) {
      return {
        authenticated: false,
        error: 'access_denied',
        message: err.data?.message || 'Access denied',
        user: err.data?.user || '',
        requiredGroups: err.data?.requiredGroups || [],
      };
    }
    return { authenticated: false, error: 'Backend not reachable' };
  }
}

export async function reconnectBackend() {
  return post('/auth/reconnect');
}

// ─── Change Log ───
export async function fetchPOChanges(pono, posuf = 0) {
  return get(`/changes/po/${pono}?posuf=${posuf}`);
}

export async function fetchRecentChanges(days = 7, whse = '') {
  let url = `/changes/recent?days=${days}`;
  if (whse) url += `&whse=${whse}`;
  return get(url);
}

export async function searchChanges(filters) {
  return post('/changes/search', filters);
}

export async function cancelSearch() {
  return post('/changes/cancel');
}

// ─── PO Inquiry (SXe API) ───
export async function fetchPOList(params = {}) {
  const body = {
    fromprinteddt: params.fromDate || null,
    toprinteddt: params.toDate || null,
    whse: params.whse || '',
    buyer: params.buyer || '',
    stage: params.stage || '',
    posuf: params.posuf || '0',
    irecordcountlimit: params.limit || 9999,
    ...params,
  };
  const res = await post('/sxe/api/po/aspoinquiry/poipbuildpolist', body);
  return res.poipbuildpolistresults || res;
}

export { ApiError };
