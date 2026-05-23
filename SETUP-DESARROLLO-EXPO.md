# Setup de desarrollo Expo

Esta guia explica como trabajar con la app movil de Purifreze usando Expo, un telefono fisico y el emulador Android.

## Servicios locales

La app usa dos servicios durante desarrollo:

```text
Metro / Expo: servidor de la app React Native
Backend local: API Express en puerto 3000
```

Ejemplo:

```text
Metro:   exp://192.168.1.89:8082
Backend: http://192.168.1.89:3000
```

La IP puede cambiar cuando cambias de red WiFi. Siempre usa la IP que Expo muestra en la terminal.

## Variable de entorno

Para telefono fisico, `.env.local` debe apuntar a la IP de tu PC:

```env
EXPO_PUBLIC_API_URL=http://192.168.1.89:3000
```

No uses `localhost` para telefono fisico.

En un telefono, `localhost` significa el propio telefono, no tu computadora.

## Telefono fisico

Usa este flujo:

1. Conecta tu PC y tu telefono a la misma red WiFi.
2. Verifica la IP que Expo muestra en la terminal.
3. Ajusta `.env.local` con esa IP.
4. Reinicia Expo limpiando cache:

```powershell
npx expo start --lan -c
```

5. Abre Expo Go en el telefono.
6. Escanea el QR.

Si todo esta correcto, la terminal debe mostrar una URL parecida a:

```text
Metro waiting on exp://192.168.1.89:8082
```

Y `.env.local` debe usar la misma IP para el backend:

```env
EXPO_PUBLIC_API_URL=http://192.168.1.89:3000
```

## Emulador Android

Para Android Emulator hay dos opciones.

### Opcion recomendada si usas la misma IP LAN

Puedes usar la misma IP de tu PC:

```env
EXPO_PUBLIC_API_URL=http://192.168.1.89:3000
```

Arranca Expo:

```powershell
npx expo start --lan -c
```

Luego presiona:

```text
a
```

### Opcion especial del emulador

Android Emulator puede acceder a tu PC usando:

```text
10.0.2.2
```

Ejemplo:

```env
EXPO_PUBLIC_API_URL=http://10.0.2.2:3000
```

Esta IP solo sirve para Android Emulator. No sirve para telefono fisico.

## Diferencia entre localhost, IP LAN y 10.0.2.2

```text
localhost
```

Sirve desde la PC. No sirve desde telefono fisico.

```text
192.168.x.x
```

Es la IP de tu PC en la red WiFi. Sirve para telefono fisico y tambien puede servir para emulador.

```text
10.0.2.2
```

Es una IP especial de Android Emulator para llegar a la PC. No sirve en telefono fisico.

## Cuando reiniciar Expo

Debes reiniciar Expo cuando cambies `.env.local`.

Usa:

```powershell
npx expo start --lan -c
```

Las variables `EXPO_PUBLIC_` se inyectan al bundle cuando Metro compila la app. Si no reinicias, el telefono puede seguir usando una IP vieja.

Ejemplo de problema:

```text
baseURL: http://192.168.100.3:3000
```

Aunque `.env.local` ya diga:

```env
EXPO_PUBLIC_API_URL=http://192.168.1.89:3000
```

Eso significa que el telefono sigue conectado a un bundle viejo o a otro Metro abierto.

## Evitar varios Metro abiertos

Antes de iniciar una sesion nueva, cierra terminales viejas de Expo con:

```text
Ctrl + C
```

Debe quedar solo una terminal con Expo corriendo.

Si tienes varios puertos como `8081`, `8082` o `8083`, puedes confundirte y escanear un QR viejo.

## Probar que el backend responde

Desde la PC:

```powershell
Invoke-WebRequest -Uri http://localhost:3000/auth `
  -Method POST `
  -ContentType 'application/json' `
  -Body '{"Usuario":"abraham","Password":"12345"}' `
  -UseBasicParsing
```

Desde el telefono, abre el navegador y prueba:

```text
http://192.168.1.89:3000/auth
```

Si el navegador del telefono no puede abrir esa URL, la app tampoco podra conectarse al backend.

## Firewall de Windows

Si el telefono no puede llegar al backend local, permite el puerto `3000`.

Abre PowerShell como administrador y ejecuta:

```powershell
New-NetFirewallRule `
  -DisplayName "Purifreze Backend 3000" `
  -Direction Inbound `
  -Action Allow `
  -Protocol TCP `
  -LocalPort 3000
```

Si el telefono no puede conectarse a Metro, permite el puerto que Expo este usando, por ejemplo `8082`:

```powershell
New-NetFirewallRule `
  -DisplayName "Expo Metro 8082" `
  -Direction Inbound `
  -Action Allow `
  -Protocol TCP `
  -LocalPort 8082
```

## Logs

Los `console.log` de la app salen en la terminal donde corre Expo.

Ejemplo:

```text
LOG  Login response {...}
LOG  Login error {...}
```

Tambien puedes abrir DevTools presionando:

```text
j
```

El mensaje siguiente no necesariamente es un error de la app:

```text
Debug: No compatible apps connected, React Native DevTools can only be used with Hermes
```

Puede aparecer aunque la app siga funcionando.

## Errores comunes

### Network Error en login

Ejemplo:

```text
Login error {
  baseURL: "http://192.168.100.3:3000",
  message: "Network Error",
  status: undefined,
  url: "/auth"
}
```

Significa que la app no pudo llegar al backend.

Revisa:

1. Que `.env.local` tenga la IP actual de tu PC.
2. Que reiniciaste Expo con `-c`.
3. Que el backend este corriendo.
4. Que el telefono y la PC esten en la misma WiFi.
5. Que Windows Firewall permita el puerto `3000`.

### Cannot connect to Metro

Significa que Expo Go no puede llegar al servidor Metro.

Revisa:

1. Que Expo este corriendo.
2. Que usaste `npx expo start --lan -c`.
3. Que el telefono este en la misma red WiFi.
4. Que no estes escaneando un QR viejo.
5. Que el firewall permita el puerto de Metro.

## Flujo recomendado diario

1. Inicia el backend local en puerto `3000`.
2. Revisa la IP actual de tu PC:

```powershell
ipconfig
```

3. Actualiza `.env.local`:

```env
EXPO_PUBLIC_API_URL=http://TU_IP:3000
```

4. Inicia Expo:

```powershell
npx expo start --lan -c
```

5. En telefono fisico: escanea el QR con Expo Go.
6. En emulador Android: presiona `a`.
