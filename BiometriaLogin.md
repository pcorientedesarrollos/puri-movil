# Login Biometrico en PuriMovil

## Idea principal

La autenticacion biometrica no reemplaza el login del backend.

En esta app, Face ID o huella sirven para desbloquear una sesion que ya existe en el telefono. El tecnico primero debe iniciar sesion con usuario y contrasena. Si el backend responde correctamente, la app guarda el token y datos de sesion en `SecureStore`. Despues, cuando el tecnico vuelve a entrar, la app puede pedir Face ID o huella para permitir el acceso sin volver a escribir credenciales.

Resumen:

```text
Usuario/contrasena -> autentican contra backend.
Face ID/huella -> desbloquean una sesion local guardada.
```

La app no manda la cara ni la huella al backend. Esa validacion la hace el sistema operativo del telefono.

## Archivos involucrados

```text
services/auth.ts
```

Contiene la logica de login normal, almacenamiento de sesion y helpers biometricos.

```text
app/login.tsx
```

Contiene la pantalla de login y decide si muestra o no el boton de biometria.

## Librerias usadas

En `services/auth.ts`:

```ts
import * as SecureStore from 'expo-secure-store';
import api from './api';
import * as LocalAuthentication from 'expo-local-authentication';
```

`SecureStore` guarda datos sensibles en el telefono:

- `token`
- `sessionId`
- `usuarioId`
- `tecnicoId`
- `usuario`
- `isAdmin`
- `tipoUsuario`

`api` es el cliente Axios que habla con el backend.

`LocalAuthentication` es la libreria de Expo que se conecta con la autenticacion biometrica del dispositivo.

## Flujo de login normal

El login normal vive en `services/auth.ts`:

```ts
export async function login(usuario: string, password: string) {
  const { data } = await api.post('/auth/tecnicos', {
    Usuario: usuario,
    Password: password,
  });
```

Aqui la app llama al backend:

```http
POST /auth/tecnicos
```

El backend valida usuario y contrasena. Si el login es correcto, devuelve datos de sesion.

Luego la app guarda el token:

```ts
await SecureStore.setItemAsync(TOKEN_KEY, token);
```

Y guarda el `TecnicoID`:

```ts
if (loginData.TecnicoID) {
  await SecureStore.setItemAsync(TECNICO_ID_KEY, String(loginData.TecnicoID));
}
```

Estos dos datos son importantes porque la biometria solo aparece si existe una sesion local valida.

## Verificar si hay sesion guardada

Funcion:

```ts
export async function hasStoredSession() {
  const [token, tecnicoId] = await Promise.all([
    SecureStore.getItemAsync(TOKEN_KEY),
    SecureStore.getItemAsync(TECNICO_ID_KEY),
  ]);
  return Boolean(token && tecnicoId);
}
```

Esta funcion pregunta:

```text
Hay token guardado?
Hay TecnicoID guardado?
```

Si ambos existen, devuelve `true`.

Si falta alguno, devuelve `false`.

No se conecta al backend. Solo lee el almacenamiento seguro del telefono.

## Verificar si el dispositivo soporta biometria

Funcion:

```ts
export async function canUseBiometrics() {
  const [hasHardware, isEnrolled] = await Promise.all([
    LocalAuthentication.hasHardwareAsync(),
    LocalAuthentication.isEnrolledAsync(),
  ]);
  return hasHardware && isEnrolled;
}
```

Esta funcion hace dos preguntas al sistema operativo:

```ts
LocalAuthentication.hasHardwareAsync()
```

Pregunta si el telefono tiene hardware compatible, por ejemplo lector de huella o Face ID.

```ts
LocalAuthentication.isEnrolledAsync()
```

Pregunta si el usuario ya tiene configurada una huella, rostro o metodo biometrico en el dispositivo.

Solo si ambas respuestas son verdaderas, la app puede usar biometria.

## Elegir el texto del boton

Funcion:

```ts
export async function getBiometricLabel() {
  const types = await LocalAuthentication.supportedAuthenticationTypesAsync();

  if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) {
    return 'Entrar con Face ID';
  }

  if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) {
    return 'Entrar con huella';
  }

  return 'Entrar con biometria';
}
```

Esta funcion pregunta que metodos soporta el dispositivo.

Si soporta reconocimiento facial, el boton dice:

```text
Entrar con Face ID
```

Si soporta huella, el boton dice:

```text
Entrar con huella
```

Si no puede determinar uno especifico, usa:

```text
Entrar con biometria
```

## Ejecutar Face ID o huella

Funcion:

```ts
export async function authenticateWithBiometrics() {
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: 'Entrar a Purifreze',
    cancelLabel: 'Cancelar',
    fallbackLabel: 'Usar contrasena',
    disableDeviceFallback: false,
  });

  return result.success;
}
```

La linea clave es:

```ts
LocalAuthentication.authenticateAsync(...)
```

Esa linea abre el prompt nativo del telefono.

Si el usuario pasa Face ID o huella, `result.success` es `true`.

Si cancela o falla, `result.success` es `false`.

## Conexion con la pantalla de login

En `app/login.tsx`, se importan las funciones:

```ts
import {
  authenticateWithBiometrics,
  canUseBiometrics,
  getBiometricLabel,
  hasStoredSession,
  login,
} from "@/services/auth";
```

La pantalla guarda dos estados importantes:

```ts
const [biometricAvailable, setBiometricAvailable] = useState(false);
const [biometricLabel, setBiometricLabel] = useState("Entrar con biometria");
```

`biometricAvailable` decide si el boton aparece.

`biometricLabel` decide que texto muestra el boton.

## Revision automatica al abrir login

En `app/login.tsx`:

```ts
useEffect(() => {
  async function checkBiometrics() {
    const [hasSession, canUse] = await Promise.all([
      hasStoredSession(),
      canUseBiometrics(),
    ]);

    setBiometricAvailable(hasSession && canUse);

    if (hasSession && canUse) {
      setBiometricLabel(await getBiometricLabel());
    }
  }

  checkBiometrics();
}, []);
```

Este `useEffect` corre cuando se abre la pantalla de login.

Hace dos validaciones:

```ts
hasStoredSession()
```

Pregunta si la app ya tiene token y tecnico guardados.

```ts
canUseBiometrics()
```

Pregunta si el telefono tiene biometria disponible.

Luego:

```ts
setBiometricAvailable(hasSession && canUse);
```

Esto significa:

```text
Muestra el boton solo si hay sesion guardada y biometria disponible.
```

## Mostrar el boton biometrico

En `app/login.tsx`:

```tsx
{biometricAvailable ? (
  <Button
    disabled={isSubmitting}
    label={biometricLabel}
    onPress={handleBiometricLogin}
    variant="secondary"
  />
) : null}
```

Si `biometricAvailable` es `true`, se muestra el boton.

Si es `false`, no se muestra nada.

Al presionar el boton, se ejecuta:

```ts
handleBiometricLogin()
```

## Que pasa al presionar el boton

Funcion en `app/login.tsx`:

```ts
async function handleBiometricLogin() {
  setError("");

  const hasSession = await hasStoredSession();

  if (!hasSession) {
    setBiometricAvailable(false);
    setError("Inicia sesion con usuario y contrasena primero.");
    return;
  }

  const success = await authenticateWithBiometrics();

  if (success) {
    router.replace("/servicios");
  } else {
    setError("No pudimos verificar tu identidad.");
  }
}
```

Primero vuelve a confirmar que la sesion exista:

```ts
const hasSession = await hasStoredSession();
```

Luego abre Face ID o huella:

```ts
const success = await authenticateWithBiometrics();
```

Si la autenticacion es correcta:

```ts
router.replace("/servicios");
```

La app entra a la pantalla principal de servicios.

## Diagrama del flujo

```text
Primer uso:

Usuario escribe credenciales
  -> app/login.tsx llama login()
  -> services/auth.ts llama POST /auth/tecnicos
  -> backend valida usuario/contrasena
  -> backend devuelve token y TecnicoID
  -> SecureStore guarda sesion
  -> app navega a /servicios

Siguientes usos:

Usuario abre login
  -> useEffect llama hasStoredSession()
  -> useEffect llama canUseBiometrics()
  -> si ambas son true, se muestra boton biometrico
  -> usuario toca boton
  -> authenticateWithBiometrics() abre Face ID/huella
  -> si success es true, app navega a /servicios
```

## Que ocurre al cerrar sesion

En `logout()` se borran los datos guardados:

```ts
await SecureStore.deleteItemAsync(TOKEN_KEY);
await SecureStore.deleteItemAsync(SESSION_ID_KEY);
await SecureStore.deleteItemAsync(USER_ID_KEY);
await SecureStore.deleteItemAsync(TECNICO_ID_KEY);
await SecureStore.deleteItemAsync(USUARIO_KEY);
await SecureStore.deleteItemAsync(IS_ADMIN_KEY);
await SecureStore.deleteItemAsync(TIPO_USUARIO_KEY);
```

Como se borra el token y el `TecnicoID`, `hasStoredSession()` vuelve a devolver `false`.

Por eso el boton biometrico desaparece despues de logout.

## Puntos importantes

- La biometria no manda datos al backend.
- La app no guarda la contrasena.
- La biometria no crea una sesion nueva.
- La biometria solo desbloquea una sesion previamente guardada.
- Si el token expira, la biometria puede dejar entrar visualmente, pero las llamadas al backend podrian fallar. Eso se resolveria con refresh token o re-login.
- Si el usuario borra datos de la app o hace logout, debe iniciar sesion otra vez con usuario y contrasena.

## Frase clave

```text
El backend autentica credenciales.
El telefono autentica biometria.
La app une ambos guardando una sesion local segura.
```
