import * as SecureStore from 'expo-secure-store';
import * as LocalAuthentication from 'expo-local-authentication';
import api from './api';

const TOKEN_KEY = 'token';
const TECNICO_ID_KEY = 'tecnicoId';
const USUARIO_KEY = 'usuario';
const NOMBRE_TECNICO_KEY = 'nombreTecnico';
const KEYS = [TOKEN_KEY, TECNICO_ID_KEY, USUARIO_KEY, NOMBRE_TECNICO_KEY];

type LoginResponse = {
  idUsuario: number;
  usuario: string;
  idTecnico: number;
  nombreTecnico: string;
  token: string;
};

export async function login(usuario: string, password: string) {
  const { data } = await api.post<LoginResponse>('/login/tecnico', { usuario, password });
  await SecureStore.setItemAsync(TOKEN_KEY, data.token);
  await SecureStore.setItemAsync(TECNICO_ID_KEY, String(data.idTecnico));
  await SecureStore.setItemAsync(USUARIO_KEY, data.usuario);
  await SecureStore.setItemAsync(NOMBRE_TECNICO_KEY, data.nombreTecnico ?? '');
  return data;
}

export async function logout() {
  await Promise.all(KEYS.map((key) => SecureStore.deleteItemAsync(key)));
}

export async function getTecnicoId() {
  return SecureStore.getItemAsync(TECNICO_ID_KEY);
}

export async function hasStoredSession() {
  const [token, tecnicoId] = await Promise.all([
    SecureStore.getItemAsync(TOKEN_KEY),
    SecureStore.getItemAsync(TECNICO_ID_KEY),
  ]);
  return Boolean(token && tecnicoId);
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
  if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) {
    return 'Entrar con Face ID o huella';
  }
  if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) {
    return 'Entrar con huella';
  }
  return 'Entrar con biometria';
}

export async function authenticateWithBiometrics() {
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: 'Entrar a Purifreze',
    cancelLabel: 'Cancelar',
    fallbackLabel: 'Usar contrasena',
    disableDeviceFallback: false,
  });
  return result.success;
}
