// Procurement Manager portal — its own axios instance + token (never mixed with customer/admin sessions).
import axios from 'axios';
const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';
const KEY = 'kbd_procurement_token';
export const getProcToken = () => localStorage.getItem(KEY);
export const setProcToken = (t) => localStorage.setItem(KEY, t);
export const clearProcToken = () => localStorage.removeItem(KEY);

const procurementApi = axios.create({ baseURL: API_BASE_URL, headers: { 'Content-Type': 'application/json' } });
procurementApi.interceptors.request.use((c) => { const t = getProcToken(); if (t) c.headers.Authorization = `Bearer ${t}`; return c; });
procurementApi.interceptors.response.use((r) => r, (e) => {
  if (e.response?.status === 401 && window.location.pathname.startsWith('/procurement') && !window.location.pathname.endsWith('/login')) {
    clearProcToken(); window.location.href = '/procurement/login';
  }
  return Promise.reject(e);
});
export default procurementApi;
