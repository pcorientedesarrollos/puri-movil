import * as SecureStore from 'expo-secure-store';
import api from './api';
import * as LocalAuthentication from 'expo-local-authentication';
import { AxiosError } from 'axios';
const TOKEN_KEY = 'token';
const SESSION_ID_KEY = 'sessionId';
const USER_ID_KEY = 'usuarioId';
const TECNICO_ID_KEY = 'tecnicoId';
const USUARIO_KEY = 'usuario';
const IS_ADMIN_KEY = 'isAdmin';
const TIPO_USUARIO_KEY = 'tipoUsuario';

export async function login(usuario: string, password: string) {
  const { data } = await api.post('/auth/tecnicos', {
    Usuario: usuario,
    Password: password,
  });
  console.log('Login response', data);
  const loginData = data.data ?? data;
  const token = loginData.Token ?? loginData.token ?? loginData.access_token;

  if (!token) {
    throw new Error('El backend no devolvio un token de sesion.');
  }

  await SecureStore.setItemAsync(TOKEN_KEY, token);

  if (loginData.SessionID) {
    await SecureStore.setItemAsync(SESSION_ID_KEY, String(loginData.SessionID));
  }

  if (loginData.UsuarioID) {
    await SecureStore.setItemAsync(USER_ID_KEY, String(loginData.UsuarioID));
  }

  if (loginData.TecnicoID) {
    await SecureStore.setItemAsync(TECNICO_ID_KEY, String(loginData.TecnicoID));
  }

  if (loginData.Usuario) {
    await SecureStore.setItemAsync(USUARIO_KEY, String(loginData.Usuario));
  }

  if (typeof loginData.IsAdmin === 'boolean') {
    await SecureStore.setItemAsync(IS_ADMIN_KEY, loginData.IsAdmin ? '1' : '0');
  }

  if (loginData.TipoUsuario) {
    await SecureStore.setItemAsync(TIPO_USUARIO_KEY, String(loginData.TipoUsuario));
  }
  return loginData;
}

export async function logout() {
  const sessionId = await SecureStore.getItemAsync(SESSION_ID_KEY);
  const usuarioId = await SecureStore.getItemAsync(USER_ID_KEY);

  try {
    if (sessionId && usuarioId) {
      await api.post('/auth/logout', {
        SessionID: sessionId,
        UsuarioID: Number(usuarioId),
      });
    }
  } finally {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    await SecureStore.deleteItemAsync(SESSION_ID_KEY);
    await SecureStore.deleteItemAsync(USER_ID_KEY);
    await SecureStore.deleteItemAsync(TECNICO_ID_KEY);
    await SecureStore.deleteItemAsync(USUARIO_KEY);
    await SecureStore.deleteItemAsync(IS_ADMIN_KEY);
    await SecureStore.deleteItemAsync(TIPO_USUARIO_KEY);
  }
}

export async function getToken() {
  return SecureStore.getItemAsync(TOKEN_KEY);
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

export async function refreshSessionToken(): Promise<boolean> {
  try {
    const [token, usuarioId, sessionId] = await Promise.all([
      SecureStore.getItemAsync(TOKEN_KEY),
      SecureStore.getItemAsync(USER_ID_KEY),
      SecureStore.getItemAsync(SESSION_ID_KEY),
    ]);

    if (!token || !usuarioId || !sessionId) {
      return false;
    }

    const { data } = await api.post('/auth/refreshToken', {
      AcessToken: token,
      UsuarioID: Number(usuarioId),
      SessionID: sessionId,
    });

    const responseData = data.data ?? data;

    if (responseData.Token) {
      await SecureStore.setItemAsync(TOKEN_KEY, responseData.Token);
      return true;
    }

    // Token still active (no new token returned)
    if (responseData.message === 'El token aun está activo' || responseData.Message === 'El token aun está activo') {
      return true;
    }

    return true;
  } catch (err) {
    if (err instanceof AxiosError && err.response?.status === 401) {
      await logout();
      return false;
    }
    // Network or other error — don't clear session, may be connectivity
    return false;
  }
}

export type SesionInfo = {
  usuario: string | null;
  isAdmin: boolean;
  tipoUsuario: string | null;
};

export async function getSesionInfo(): Promise<SesionInfo> {
  const [usuario, isAdmin, tipoUsuario] = await Promise.all([
    SecureStore.getItemAsync(USUARIO_KEY),
    SecureStore.getItemAsync(IS_ADMIN_KEY),
    SecureStore.getItemAsync(TIPO_USUARIO_KEY),
  ]);
  return {
    usuario,
    isAdmin: isAdmin === '1',
    tipoUsuario,
  };
}
