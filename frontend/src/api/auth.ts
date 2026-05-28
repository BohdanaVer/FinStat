import axios from 'axios';

const api = axios.create({ baseURL: '/api' });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token && config.url !== '/auth/login') {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export interface LoginResponse {
  token: string;
  role: string;
}

export const login = (username: string, password: string) =>
  api.post<LoginResponse>('/auth/login', { username, password });

export const createUser = (username: string, password: string, role: string) =>
  api.post('/admin/users', { username, password, role });

export default api;
