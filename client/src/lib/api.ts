import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export const api = axios.create({
  baseURL: API_URL,
  withCredentials: true,
});

let inMemoryToken: string | null = null;
let activeSocietyId: string | null = null;
let activeMembershipId: string | null = null;

export function setAuthHeadersState(token: string | null, societyId: string | null, membershipId: string | null) {
  inMemoryToken = token;
  activeSocietyId = societyId;
  activeMembershipId = membershipId;
}

api.interceptors.request.use((config) => {
  if (inMemoryToken) {
    config.headers.Authorization = `Bearer ${inMemoryToken}`;
  }
  if (activeSocietyId) {
    config.headers['x-society-id'] = activeSocietyId;
  }
  if (activeMembershipId) {
    config.headers['x-membership-id'] = activeMembershipId;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  async (err) => {
    const original = err.config;
    if (err.response?.status === 401 && !original._retry && !original.url?.includes('/auth/login') && !original.url?.includes('/auth/refresh')) {
      original._retry = true;
      try {
        const refreshRes = await axios.post(`${API_URL}/auth/refresh`, {}, { withCredentials: true });
        const newToken = refreshRes.data?.data?.accessToken;
        if (newToken) {
          inMemoryToken = newToken;
          original.headers.Authorization = `Bearer ${newToken}`;
          return api(original);
        }
      } catch {
        inMemoryToken = null;
      }
    }
    return Promise.reject(err);
  }
);
