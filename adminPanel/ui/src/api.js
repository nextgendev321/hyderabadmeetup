export class ApiError extends Error {
  constructor(message, status, details = []) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

async function request(method, url, body, { isForm = false } = {}) {
  const headers = { 'X-Requested-With': 'hm-admin' };
  if (body && !isForm) headers['Content-Type'] = 'application/json';
  let res;
  try {
    res = await fetch(url, {
      method,
      headers,
      credentials: 'same-origin',
      body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
    });
  } catch {
    throw new ApiError('Cannot reach the admin server. Is it running?', 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error || `Request failed (${res.status})`, res.status, data.details || []);
  return data;
}

export const api = {
  me: () => request('GET', '/api/admin/me'),
  login: (username, password) => request('POST', '/api/admin/login', { username, password }),
  logout: () => request('POST', '/api/admin/logout'),
  changePassword: (currentPassword, newPassword) => request('POST', '/api/admin/password', { currentPassword, newPassword }),
  getContent: () => request('GET', '/api/admin/content'),
  sections: () => request('GET', '/api/admin/sections'),
  savePhotos: (photos, version) => request('PUT', '/api/admin/photos', { photos, version }),
  siteInfo: () => request('GET', '/api/admin/site-info'),
  /** Every profile, plus the home page's "Profiles in focus" ({ heading, slugs }). */
  saveProfiles: (profiles, focus, version) => request('PUT', '/api/admin/profiles', { profiles, focus, version }),
  upload: (file) => {
    const form = new FormData();
    form.append('image', file);
    return request('POST', '/api/admin/upload', form, { isForm: true });
  },
  history: () => request('GET', '/api/admin/history'),
  restore: (id) => request('POST', `/api/admin/history/${id}/restore`),
  reset: () => request('POST', '/api/admin/reset'),
};

export const SITE_URL = (import.meta.env.VITE_SITE_URL || 'http://localhost:5180').replace(/\/$/, '');
