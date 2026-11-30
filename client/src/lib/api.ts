import axios, { AxiosError } from "axios";
import { getFirebaseAuth } from "./firebase";

export const DEMO_KEY = "cc.demoUser";

export const api = axios.create({ baseURL: `${import.meta.env.VITE_API_URL ?? ""}/api`, timeout: 90_000 });

api.interceptors.request.use(async (config) => {
  const auth = getFirebaseAuth();
  if (auth?.currentUser) {
    config.headers.Authorization = `Bearer ${await auth.currentUser.getIdToken()}`;
  } else {
    const demo = localStorage.getItem(DEMO_KEY);
    if (demo) {
      const { id, email } = JSON.parse(demo) as { id: string; email: string };
      config.headers["X-Demo-User"] = id;
      config.headers["X-Demo-Email"] = email;
    }
  }
  return config;
});

// If the API address is wrong, static hosts answer /api/* with the website's own HTML page.
// Treat any non-JSON answer as "server unreachable" so pages show an error instead of crashing.
api.interceptors.response.use((res) => {
  const type = String(res.headers?.["content-type"] ?? "");
  if (res.status !== 204 && res.status !== 304 && (typeof res.data === "string" || (type && !type.includes("json")))) {
    return Promise.reject(Object.assign(new Error("Cannot reach the CollegeCompass server."), { code: "ERR_NOT_API" }));
  }
  return res;
});

export interface ApiErrorShape {
  code: string;
  message: string;
  details?: unknown;
}

export function apiError(e: unknown): ApiErrorShape {
  const ax = e as AxiosError<{ error?: ApiErrorShape }>;
  if (ax?.response?.data?.error) return ax.response.data.error;
  if (ax?.code === "ECONNABORTED") return { code: "timeout", message: "The request took too long. Try again." };
  if ((e as { code?: string })?.code === "ERR_NOT_API") return { code: "network", message: "Cannot reach the CollegeCompass server right now. Please try again in a minute." };
  if ((ax?.response?.status ?? 0) >= 500) return { code: "server", message: "The CollegeCompass server is starting up or unavailable. Please try again in a minute." };
  if (ax?.message === "Network Error") return { code: "network", message: "Cannot reach the CollegeCompass API. Check that the server is running." };
  return { code: "unknown", message: (e as Error)?.message ?? "Something went wrong." };
}

export const get = <T,>(url: string, params?: object) => api.get<T>(url, { params }).then((r) => r.data);
export const post = <T,>(url: string, body?: unknown) => api.post<T>(url, body).then((r) => r.data);
export const put = <T,>(url: string, body?: unknown) => api.put<T>(url, body).then((r) => r.data);
export const patch = <T,>(url: string, body?: unknown) => api.patch<T>(url, body).then((r) => r.data);
export const del = (url: string) => api.delete(url).then(() => undefined);
