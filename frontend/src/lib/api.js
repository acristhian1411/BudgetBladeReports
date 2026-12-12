import { authStore } from './stores.js';

/**
 * API base URL.
 *
 * - Development: relative `/api`, forwarded by the Vite proxy.
 * - Production: relative `/api` too, forwarded by the SvelteKit server to the
 *   backend container (see `src/hooks.server.js`). The browser therefore always
 *   talks to a single origin and no CORS handling is needed.
 *
 * `PUBLIC_API_URL` (a runtime env var) overrides the base when the API lives
 * on another origin; the root layout injects it as `window.__API_BASE__` so
 * the image does not have to be rebuilt per domain.
 */
const resolveApiBase = () => {
  if (import.meta.env.DEV) return '/api';
  const runtime = typeof window !== 'undefined' ? window.__API_BASE__ : null;
  const base = runtime || import.meta.env.VITE_API_URL || '';
  return `${String(base).replace(/\/$/, '')}/api`;
};

let currentToken = null;

authStore.subscribe((auth) => {
  currentToken = auth.token;
});

/**
 * Fetch wrapper with Bearer token authentication
 */
async function fetchWithAuth(url, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  };

  if (currentToken) {
    headers.Authorization = `Bearer ${currentToken}`;
  }

  const response = await fetch(`${resolveApiBase()}${url}`, {
    ...options,
    headers,
  });

  if (response.status === 401) {
    // Token expired or invalid
    authStore.logout();
    if (typeof window !== 'undefined') {
      window.location.href = '/login';
    }
  }

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Error desconocido' }));
    const err = new Error(error.error || `HTTP ${response.status}`);
    err.status = response.status;
    throw err;
  }

  return response.json();
}

/**
 * GET request
 */
export async function apiGet(path) {
  return fetchWithAuth(path);
}

/**
 * POST request
 */
export async function apiPost(path, body) {
  return fetchWithAuth(path, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

/**
 * PUT request
 */
export async function apiPut(path, body) {
  return fetchWithAuth(path, {
    method: 'PUT',
    body: JSON.stringify(body),
  });
}

/**
 * PATCH request
 */
export async function apiPatch(path, body) {
  return fetchWithAuth(path, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

/**
 * DELETE request
 */
export async function apiDelete(path) {
  return fetchWithAuth(path, { method: 'DELETE' });
}

/**
 * POST multipart request (for file uploads)
 */
export async function apiPostMultipart(path, formData) {
  const headers = {};

  if (currentToken) {
    headers.Authorization = `Bearer ${currentToken}`;
  }

  const response = await fetch(`${resolveApiBase()}${path}`, {
    method: 'POST',
    headers,
    body: formData,
  });

  if (response.status === 401) {
    authStore.logout();
    if (typeof window !== 'undefined') {
      window.location.href = '/login';
    }
  }

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Error desconocido' }));
    throw new Error(error.error || `HTTP ${response.status}`);
  }

  return response.json();
}

/**
 * Auth API: Login with email and password
 */
export async function login(email, password) {
  const response = await fetch(`${resolveApiBase()}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Error de inicio de sesion' }));
    throw new Error(error.error || 'Error de inicio de sesion');
  }

  return response.json();
}

/**
 * Auth API: Fetch current user profile
 */
export async function getCurrentUser() {
  return apiGet('/auth/me');
}

/**
 * Auth API: Change the password on the auth server
 */
export async function changePassword(body) {
  return apiPost('/auth/change-password', body);
}

/**
 * Bank statement import: upload + parse (grid/mapping), review, finalize.
 */
export async function parseStatement(file, tillId) {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('till_id', String(tillId));
  return apiPostMultipart('/statement/parse', formData);
}

export async function mapStatementImport(id, mapping, saveTemplate) {
  return apiPost(`/statement/imports/${id}/map`, { mapping, save_template: saveTemplate });
}

export async function getStatementImports(tillId) {
  const query = tillId ? `?till_id=${tillId}` : '';
  return apiGet(`/statement/imports${query}`);
}

export async function getStatementImport(id) {
  return apiGet(`/statement/imports/${id}`);
}

export async function assignStatementRows(id, assignments) {
  return apiPatch(`/statement/imports/${id}/rows`, { assignments });
}

export async function importStatement(id) {
  return apiPost(`/statement/imports/${id}/import`, {});
}

export async function deleteStatementImport(id) {
  return apiDelete(`/statement/imports/${id}`);
}
