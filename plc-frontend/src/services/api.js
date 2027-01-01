import axios from 'axios';

const useProxy = import.meta.env.VITE_USE_PROXY === 'true';
export const API_BASE_URL = useProxy
  ? ''
  : import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

export const SOCKET_BASE_URL = useProxy
  ? undefined
  : import.meta.env.VITE_SOCKET_URL || import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

export const ADMIN_TOKEN_STORAGE_KEY = 'plc_admin_token';

export function getStoredAdminToken() {
  try {
    return window.sessionStorage.getItem(ADMIN_TOKEN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredAdminToken(token) {
  try {
    if (token) window.sessionStorage.setItem(ADMIN_TOKEN_STORAGE_KEY, token);
    else window.sessionStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = getStoredAdminToken();
  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => {
    const body = response.data;
    if (body && body.success === false) {
      return Promise.reject(new Error(body.error || `Request failed (${response.status})`));
    }
    return body;
  },
  (error) => {
    const serverMsg = error?.response?.data?.error || error?.response?.data?.message;
    const status = error?.response?.status;
    const fallbackStatusMsg =
      status >= 500
        ? `Backend server unreachable (HTTP ${status} on ${error?.config?.url || ''}) — ensure plc-backend is running on port 5000.`
        : `HTTP ${status} (${error?.config?.url || ''})`;
    const msg =
      serverMsg ||
      (status ? fallbackStatusMsg : error.message || 'Network error');
    return Promise.reject(new Error(msg));
  }
);

export default api;
