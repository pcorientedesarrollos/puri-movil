import * as SecureStore from 'expo-secure-store';

export const TOKEN_KEY = 'token';
export const SID_KEY = 'sid';
export const TECNICO_ID_KEY = 'tecnicoId';
export const USUARIO_KEY = 'usuario';
export const NOMBRE_TECNICO_KEY = 'nombreTecnico';
export const ES_ADMIN_KEY = 'esAdmin';
/** The technician an admin is looking at; admins have no technician of their own. */
export const TECNICO_VISTO_KEY = 'tecnicoVisto';
export const NOMBRE_VISTO_KEY = 'nombreTecnicoVisto';
const KEYS = [TOKEN_KEY, SID_KEY, TECNICO_ID_KEY, USUARIO_KEY, NOMBRE_TECNICO_KEY, ES_ADMIN_KEY, TECNICO_VISTO_KEY, NOMBRE_VISTO_KEY];

export async function limpiarSesionLocal() {
  await Promise.all(KEYS.map((key) => SecureStore.deleteItemAsync(key)));
}
