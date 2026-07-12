import axios from 'axios';

const api = axios.create({ baseURL: '/api' });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token && config.url !== '/auth/login') {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Сесія завершена (прострочений/невалідний токен) -> 401. Чистимо сесію і
// автоматично викидаємо на сторінку входу. Логін-запит і сам /login не чіпаємо.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const url: string | undefined = error?.config?.url;
    if (status === 401 && url !== '/auth/login') {
      localStorage.removeItem('token');
      localStorage.removeItem('role');
      if (window.location.pathname !== '/login') {
        window.location.assign('/login');
      }
    }
    return Promise.reject(error);
  },
);

export interface LoginResponse {
  token: string;
  role: string;
}

export const login = (username: string, password: string) =>
  api.post<LoginResponse>('/auth/login', { username, password });

export const createUser = (username: string, password: string, role: string) =>
  api.post('/admin/users', { username, password, role });

export default api;
