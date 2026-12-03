import axios from 'axios';

const API_BASE_URL = 'http://localhost:3000/api';

export const axiosClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 25000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

let refreshRequest = null;
let onSessionExpired = () => {};

export function setSessionExpiredHandler(handler) {
  onSessionExpired = handler;
}

axiosClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const requestUrl = originalRequest?.url;
    const apiPath = new URL(API_BASE_URL).pathname.replace(/\/+$/, '');
    const requestPath = requestUrl
      ? /^https?:\/\//i.test(requestUrl)
        ? new URL(requestUrl).pathname
        : `${apiPath}/${requestUrl.replace(/^\/+/, '')}`
      : '';
    const isCurrentUserRequest = requestPath === `${apiPath}/auth/current-user`;
    const isAuthRequest = requestPath.startsWith(`${apiPath}/auth/`);

    if (
      error.response?.status !== 401 ||
      !originalRequest ||
      originalRequest._retry ||
      (isAuthRequest && !isCurrentUserRequest)
    ) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    try {
      if (!refreshRequest) {
        refreshRequest = axios
          .post(
            `${API_BASE_URL}/auth/refresh`,
            {},
            {
              timeout: 25000,
              withCredentials: true,
              headers: { 'Content-Type': 'application/json' },
            },
          )
          .finally(() => {
            refreshRequest = null;
          });
      }

      await refreshRequest;
      return await axiosClient(originalRequest);
    } catch (refreshError) {
      onSessionExpired();
      return Promise.reject(refreshError);
    }
  },
);
