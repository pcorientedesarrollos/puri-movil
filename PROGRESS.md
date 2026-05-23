# Purifreze Móvil — Progreso

## Stack
- Expo SDK 54 + Expo Router (file-based routing)
- TypeScript
- Axios + expo-secure-store
- EAS (proyecto vinculado: `4084d9e6-276e-4456-97f2-2d95f47cfdc2`)

## Setup completado
- Proyecto creado con `create-expo-app`
- EAS CLI instalado y proyecto vinculado a expo.dev
- Emulador Android corriendo (Medium_Phone:5554)
- Expo Go funcionando en emulador

## Lo que existe

### Pantallas
- `app/(tabs)/index.tsx` — pantalla home con título "Purifreze" y botón que navega a técnico
- `app/tecnico.tsx` — pantalla "Bienvenido técnico" con placeholder de lista de tareas

### Servicios
- `services/api.ts` — cliente Axios con interceptor JWT automático
- `services/auth.ts` — login, logout, getToken con SecureStore

### Variables de entorno
- `.env.local` → `http://localhost:3000`
- `.env.production` → `https://purifrezebackendexpress-dev.up.railway.app`

## Pendiente
- [ ] Estructura de rutas auth vs app (login sin sidebar, app con sidebar)
- [ ] Drawer (sidebar) para pantallas post-login
- [ ] Pantalla de login conectada al backend
- [ ] Guards de navegación (redirigir si no hay token)
