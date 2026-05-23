import * as SecureStore from 'expo-secure-store';
import api from './api';

const TOKEN_KEY = 'token';
const SESSION_ID_KEY = 'sessionId';
const USER_ID_KEY = 'usuarioId';

export async function login(email: string, password: string) {
  const { data } = await api.post('/auth', {
    Usuario: email,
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
  }
}

export async function getToken() {
  return SecureStore.getItemAsync(TOKEN_KEY);
}
