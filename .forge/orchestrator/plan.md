# Plan: Refresh de token en login biométrico

**Fecha:** 2026-06-03
**Estado:** Pendiente de aprobación

---

## Objetivo

Corregir el bug donde el login biométrico navega a `/servicios` con un token expirado,
provocando errores inmediatos en las llamadas al backend.

---

## Problema actual

`handleBiometricLogin` en `app/login.tsx` solo verifica que existan datos en SecureStore
(`hasStoredSession()`), pero no valida si el token sigue vivo. Si el token expiró (15 min),
la biometría pasa y el técnico entra, pero el backend rechaza todas las llamadas con 401.

---

## Solución

Usar el endpoint ya existente `POST /auth/refreshToken` antes de navegar.

Flujo nuevo en login biométrico:
```
1. Biometría pasa (Face ID / huella OK)
2. App llama POST /auth/refreshToken con { AcessToken, UsuarioID, SessionID }
3a. Backend: token aún activo  → navegar directo (sin cambios en SecureStore)
3b. Backend: token expirado, RefreshToken vivo (< 7 días) → guardar nuevo Token → navegar
3c. Backend: ambos expirados (401) → limpiar sesión → pedir login normal con credenciales
```

---

## Alcance

Solo frontend móvil. El backend no necesita cambios.

### Archivos a modificar

**`services/auth.ts`**
- Agregar función `refreshSessionToken()` que:
  - Lee `token`, `usuarioId`, `sessionId` de SecureStore
  - Llama `POST /auth/refreshToken`
  - Si devuelve nuevo Token, lo guarda en SecureStore y retorna `true`
  - Si el token actual sigue vivo, retorna `true` sin cambios
  - Si responde 401, llama `logout()` (limpia SecureStore) y retorna `false`

**`app/login.tsx`**
- Modificar `handleBiometricLogin()`:
  - Después de que biometría pase, llamar `refreshSessionToken()`
  - Si retorna `true` → `router.replace('/servicios')`
  - Si retorna `false` → mostrar mensaje "Tu sesión expiró. Ingresa con usuario y contraseña."
    y ocultar botón biométrico

---

## Contrato con el backend

```http
POST /auth/refreshToken
Content-Type: application/json

{
  "AcessToken": "<token guardado en SecureStore>",
  "UsuarioID": <número>,
  "SessionID": "<sessionId guardado en SecureStore>"
}
```

Respuestas posibles:
- `200` con `data.Token` → token renovado, guardar en SecureStore
- `200` con mensaje "El token aun está activo" → no hace falta guardar nada
- `401` → sesión expirada, limpiar y pedir login

---

## Criterio de éxito

- Técnico que usa biometría después de 15 min recibe token nuevo y entra sin error
- Técnico que no ha usado la app en más de 7 días ve mensaje claro y debe re-loguearse
- No se rompe el flujo de login normal ni el logout

---

## Riesgos

- El endpoint usa `AcessToken` (con typo, sin segunda 'c') — respetar ese nombre exacto en el payload
- Si `UsuarioID` no está en SecureStore (sesiones antiguas antes de este cambio), el refresh fallará
  → manejar ese caso como sesión inválida y limpiar

---

## Agente necesario

- **Frontend** (`app/login.tsx` + `services/auth.ts`)
- **Auditor** al finalizar
