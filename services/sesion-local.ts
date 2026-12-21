import * as SecureStore from 'expo-secure-store';

export const TOKEN_KEY = 'token';
export const SID_KEY = 'sid';
export const TECNICO_ID_KEY = 'tecnicoId';
export const USUARIO_KEY = 'usuario';
export const NOMBRE_TECNICO_KEY = 'nombreTecnico';
const KEYS = [TOKEN_KEY, SID_KEY, TECNICO_ID_KEY, USUARIO_KEY, NOMBRE_TECNICO_KEY];

export async function limpiarSesionLocal() {
  await Promise.all(KEYS.map((key) => SecureStore.deleteItemAsync(key)));
}
