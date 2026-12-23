import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { File, Paths } from 'expo-file-system';
import { router } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { limpiarSesionLocal } from './sesion-local';

const api = axios.create({
  baseURL: process.env.EXPO_PUBLIC_API_URL,
  headers: { 'Content-Type': 'application/json' },
});

/** Session closed by the office or another phone, and user deleted or deactivated. */
const CODIGOS_SIN_SESION = ['SESION_CERRADA', 'SESION_INVALIDA'];

// The server verifies the raw JWT in Authorization, without the "Bearer" prefix.
api.interceptors.request.use(async (config) => {
  const token = await SecureStore.getItemAsync('token');
  if (token) config.headers.Authorization = token;
  return config;
});

// ---- Offline reads ----
// Technicians often lose signal on site: every GET keeps its last answer on the phone and,
// when the server can't be reached at all, that answer is served instead of failing.

function archivoDeCache(config: InternalAxiosRequestConfig) {
  const clave = `${config.url ?? ''}|${JSON.stringify(config.params ?? {})}`;
  let hash = 5381;
  for (let i = 0; i < clave.length; i++) hash = ((hash << 5) + hash + clave.charCodeAt(i)) | 0;
  return new File(Paths.document, `cache-get-${(hash >>> 0).toString(36)}.json`);
}

api.interceptors.response.use(
  (respuesta) => {
    if (respuesta.config.method === 'get') {
      try {
        const f = archivoDeCache(respuesta.config);
        if (!f.exists) f.create();
        f.write(JSON.stringify(respuesta.data)).catch(() => undefined);
      } catch {
        // A missing copy only means this screen won't open without signal.
      }
    }
    return respuesta;
  },
  (err) => {
    const config = err instanceof AxiosError ? err.config : undefined;
    if (config?.method === 'get' && !err.response) {
      try {
        const f = archivoDeCache(config);
        if (f.exists) {
          return { data: JSON.parse(f.textSync()), status: 200, statusText: 'OK', headers: {}, config };
        }
      } catch {
        // Fall through to the original error.
      }
    }
    if (err instanceof AxiosError && err.response?.status === 401 && CODIGOS_SIN_SESION.includes(err.response.data?.code)) {
      limpiarSesionLocal().finally(() => router.replace('/login'));
    }
    return Promise.reject(err);
  },
);

export default api;
