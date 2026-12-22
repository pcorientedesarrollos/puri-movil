import * as SecureStore from 'expo-secure-store';
import * as LocalAuthentication from 'expo-local-authentication';
import * as Application from 'expo-application';
import { Platform } from 'react-native';
import api from './api';
import {
  ES_ADMIN_KEY,
  limpiarSesionLocal,
  NOMBRE_TECNICO_KEY,
  NOMBRE_VISTO_KEY,
  SID_KEY,
  TECNICO_ID_KEY,
  TECNICO_VISTO_KEY,
  TOKEN_KEY,
  USUARIO_KEY,
} from './sesion-local';

type LoginResponse = {
  idUsuario: number;
  usuario: string;
  idTecnico: number | null;
  nombreTecnico: string | null;
  sid: string | null;
  token: string;
  /** Only admins get it; they have no technician or session lock. */
  esAdmin?: boolean;
};

// Same value after reinstalling the app, so the server can tell "this phone again" from another phone.
async function getIdDispositivo() {
  try {
    if (Platform.OS === 'android') return Application.getAndroidId();
    return await Application.getIosIdForVendorAsync();
  } catch {
    return null;
  }
}

export async function login(usuario: string, password: string) {
  const idDispositivo = await getIdDispositivo();
  const { data } = await api.post<LoginResponse>('/login/tecnico', { usuario, password, idDispositivo });
  await SecureStore.setItemAsync(TOKEN_KEY, data.token);
  await SecureStore.setItemAsync(USUARIO_KEY, data.usuario);
  if (data.esAdmin) {
    await SecureStore.setItemAsync(ES_ADMIN_KEY, '1');
    return data;
  }
  await SecureStore.setItemAsync(SID_KEY, data.sid ?? '');
  await SecureStore.setItemAsync(TECNICO_ID_KEY, String(data.idTecnico));
  await SecureStore.setItemAsync(NOMBRE_TECNICO_KEY, data.nombreTecnico ?? '');
  return data;
}

export async function logout() {
  // Frees the session on the server; without signal the office can release it.
  // An empty object, not null: axios serializes null as the text "null", which Express's JSON parser refuses with a 400.
  await api.post('/login/tecnico/logout', {}, { timeout: 8000 }).catch(() => undefined);
  await limpiarSesionLocal();
}

export async function esAdmin() {
  return (await SecureStore.getItemAsync(ES_ADMIN_KEY)) === '1';
}

/** The session's technician; for an admin, the one picked in Técnicos (null until picked). */
export async function getTecnicoId() {
  if (await esAdmin()) return SecureStore.getItemAsync(TECNICO_VISTO_KEY);
  return SecureStore.getItemAsync(TECNICO_ID_KEY);
}

export type TecnicoResumen = { idTecnico: number; nombreTecnico: string };

export async function getTecnicosParaAdmin() {
  const { data } = await api.get<{ data: TecnicoResumen[] }>('/catalogo_tecnicos');
  return data.data.filter((t) => t.nombreTecnico?.trim()).sort((a, b) => a.nombreTecnico.localeCompare(b.nombreTecnico));
}

export async function elegirTecnico(tecnico: TecnicoResumen) {
  await SecureStore.setItemAsync(TECNICO_VISTO_KEY, String(tecnico.idTecnico));
  await SecureStore.setItemAsync(NOMBRE_VISTO_KEY, tecnico.nombreTecnico);
}

/** Name of the technician an admin is viewing; null for technicians or before picking one. */
export async function getNombreTecnicoVisto() {
  if (!(await esAdmin())) return null;
  return SecureStore.getItemAsync(NOMBRE_VISTO_KEY);
}

export async function hasStoredSession() {
  if (await esAdmin()) return Boolean(await SecureStore.getItemAsync(TOKEN_KEY));
  return haySesionDeTecnico();
}

/** Only a technician is tracked; an admin's session doesn't count. */
export async function haySesionDeTecnico() {
  if (await esAdmin()) return false;
  const [token, sid, tecnicoId] = await Promise.all([
    SecureStore.getItemAsync(TOKEN_KEY),
    SecureStore.getItemAsync(SID_KEY),
    SecureStore.getItemAsync(TECNICO_ID_KEY),
  ]);
  // A token saved before sessions existed has no sid and the server no longer tracks it.
  return Boolean(token && sid && tecnicoId);
}

export type SesionInfo = {
  usuario: string | null;
  nombreTecnico: string | null;
};

export async function getSesionInfo(): Promise<SesionInfo> {
  const [usuario, nombreTecnico] = await Promise.all([
    SecureStore.getItemAsync(USUARIO_KEY),
    SecureStore.getItemAsync(NOMBRE_TECNICO_KEY),
  ]);
  return { usuario, nombreTecnico };
}

export async function canUseBiometrics() {
  const [hasHardware, isEnrolled] = await Promise.all([
    LocalAuthentication.hasHardwareAsync(),
    LocalAuthentication.isEnrolledAsync(),
  ]);
  return hasHardware && isEnrolled;
}

export async function getBiometricLabel() {
  const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
  if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) {
    return 'Entrar con huella digital';
  }
  if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) {
    return 'Entrar con Face ID';
  }
  return 'Entrar con biometría';
}

export async function authenticateWithBiometrics() {
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: 'Entrar a Purifreze',
    cancelLabel: 'Cancelar',
    fallbackLabel: 'Usar contraseña',
    disableDeviceFallback: false,
  });
  return result.success;
}
