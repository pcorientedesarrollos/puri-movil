# PuriMovil

## Propósito del sistema

PuriMovil es la aplicación móvil para técnicos de campo de Purifreze. Su objetivo es agilizar la operación diaria de servicios técnicos: asignación de trabajo, consulta de clientes, localización de sucursales, control de estatus del servicio, registro de mantenimiento e integración futura con inventario y reportes.

La app forma parte del ecosistema Purifreze y se conecta al backend Express/Prisma/MySQL que también sostiene el ERP. No busca reemplazar todo el ERP administrativo; su enfoque es darle al técnico una herramienta simple para ejecutar el trabajo asignado en campo.

## Por qué se está haciendo

El proyecto nace de una necesidad operativa del dueño de la empresa: actualmente una parte importante del flujo de servicios se maneja de forma manual. El dueño debe comunicarse con técnicos, indicarles qué cliente visitar, compartir rutas, recordar qué equipo tiene cada cliente, revisar qué refacciones requieren mantenimiento y registrar qué se hizo para programar el siguiente servicio.

La intención es automatizar ese trabajo con una app móvil. En lugar de depender de llamadas, mensajes y registros manuales, el técnico debería poder abrir la app, ver sus servicios asignados, conocer el cliente y la sucursal, iniciar la ruta, ejecutar el servicio y marcarlo como terminado. Al finalizar, el sistema podrá guardar la fecha del mantenimiento, calcular el siguiente mantenimiento y registrar las refacciones usadas para mantener control de inventario.

En resumen: PuriMovil busca convertir un flujo manual y disperso en un flujo guiado, trazable y ejecutable con pocos toques.

## Usuarios principales

El usuario principal es el técnico de campo de Purifreze.

El técnico necesita:

- Ver qué servicios tiene asignados.
- Identificar cliente, sucursal, contrato, fecha y hora programada.
- Consultar los equipos incluidos en el servicio.
- Abrir una ruta hacia la dirección del cliente.
- Cambiar el estatus del servicio durante la ejecución.
- Registrar, en fases futuras, refacciones usadas, inventario, evidencia y reportes.

El usuario administrativo/dueño sigue siendo relevante desde el backend/ERP, porque ahí se crean, asignan y supervisan los servicios.

## Cómo funciona hasta ahora

La app está construida con Expo, React Native, Expo Router y TypeScript. Usa Axios para consumir el backend y `expo-secure-store` para guardar datos de sesión como token, usuario, sesión y `TecnicoID`.

El flujo actual es:

1. El usuario entra a la pantalla inicial.
2. Inicia sesión con sus credenciales de técnico.
3. La app consume `POST /auth/tecnicos`.
4. Si el backend confirma que el usuario existe y está registrado como técnico, la app guarda el token y el `TecnicoID`.
5. La app navega a la pestaña de servicios.
6. La pantalla de servicios consulta `GET /servicios?tecnicoId={TecnicoID}`.
7. El técnico ve una lista de servicios asignados.
8. Cada servicio muestra datos resumidos: cliente, sucursal, contrato, fecha, hora, tipo de servicio, estatus y total de equipos.
9. Desde la lista se puede abrir la ruta hacia la dirección de la sucursal.
10. Al tocar un servicio, se abre el detalle.
11. En el detalle se muestran datos del contrato, cliente, sucursal, técnico, contacto, equipos y ubicación.
12. El técnico puede cambiar el estatus del servicio mediante acciones como iniciar, finalizar o cancelar.

La app también tiene pull-to-refresh en la lista y en el detalle, para recargar datos desde el backend sin reiniciar la aplicación.

## Estado actual de módulos

### Implementado o parcialmente funcional

- Login de técnicos.
- Persistencia local de token y datos de sesión.
- Cliente Axios con `baseURL` desde `EXPO_PUBLIC_API_URL`.
- Interceptor para enviar `Authorization: Bearer {token}` cuando existe token.
- Lista de servicios asignados al técnico.
- Filtro de servicios por `TecnicoID`.
- Pull-to-refresh en servicios.
- Cálculo local de distancia aproximada con Haversine cuando hay coordenadas.
- Apertura de ruta con Maps usando la dirección de la sucursal.
- Detalle de servicio.
- Visualización de datos de contrato, cliente, sucursal, técnico, contacto y equipos.
- Línea de progreso visual para estatus del servicio.
- Cambio de estatus con `PATCH /servicios/:ServicioID/estatus`.
- Logout.
- Arranque local automatizado para detectar IP LAN y escribir `.env.local`.

### Pendiente o por completar

- Generación de reportes desde la app móvil.
- Control de inventario del técnico.
- Registro completo de refacciones usadas durante el servicio.
- Flujo robusto de finalización del servicio usando el endpoint especializado `POST /servicios/:ServicioID/finalizar`.
- Captura de observaciones, firmas, evidencias o datos adicionales del trabajo realizado.
- Mejorar manejo de sesión expirada y refresh token.
- Guards de navegación para evitar entrar a pantallas internas sin sesión.
- Revisar si los tabs de rutas, inventario, reportes, pagos y perfil permanecen como módulos separados o se reorganizan según el flujo real.

## Backend relacionado

Ruta local del backend principal:

```text
C:\Users\Desarrollos\pablo\purifreze\PURIFREZE_BACKEND_EXPRESS
```

Existe también una copia:

```text
C:\Users\Desarrollos\pablo\purifreze\PURIFREZE_BACKEND_EXPRESS - copia
```

El backend usa:

- Express.js.
- Prisma.
- MySQL.
- Zod para validaciones.
- JWT para autenticación.
- Helmet, CORS y bcrypt.

La guía del backend está en:

```text
C:\Users\Desarrollos\pablo\purifreze\PURIFREZE_BACKEND_EXPRESS\CLAUDE.md
```

Nota importante del backend: no ejecutar `prisma migrate`, `prisma db push` ni `prisma db pull`. El `CLAUDE.md` del backend indica que `db pull` destruye relaciones manuales del schema. Si se requiere tocar Prisma, revisar esa guía antes.

## Endpoints consumidos actualmente por la app móvil

### Login de técnico

```http
POST /auth/tecnicos
```

Payload usado por la app:

```json
{
  "Usuario": "usuario",
  "Password": "password"
}
```

La app espera recibir token y datos de sesión. Actualmente guarda:

- `Token`
- `SessionID`
- `UsuarioID`
- `TecnicoID`
- `Usuario`
- `IsAdmin`
- `TipoUsuario`

### Logout

```http
POST /auth/logout
```

Payload usado cuando hay sesión:

```json
{
  "SessionID": "session-id",
  "UsuarioID": 1
}
```

Aunque falle el logout remoto, la app limpia el almacenamiento local.

### Listar servicios del técnico

```http
GET /servicios?tecnicoId={TecnicoID}
```

La app usa este endpoint para construir la lista principal de servicios asignados. El backend acepta otros filtros como `estatus`, `tipo`, `contratoId`, `clienteId`, `clienteEquipoId`, `fechaDesde` y `fechaHasta`, pero la app móvil actualmente usa principalmente `tecnicoId`.

### Obtener detalle de servicio

```http
GET /servicios/:ServicioID
```

La app usa este endpoint en la pantalla de detalle. De ahí obtiene datos de servicio, cliente, sucursal, técnico y equipos.

### Cambiar estatus de servicio

```http
PATCH /servicios/:ServicioID/estatus
```

Payload usado actualmente por la app:

```json
{
  "Estatus": "EN_PROCESO"
}
```

Estatus conocidos:

- `POR_CONFIRMAR`
- `CONFIRMADO`
- `EN_PROCESO`
- `REALIZADO`
- `CANCELADO`

El backend también acepta `TecnicoID` y `Observaciones` como campos opcionales en este endpoint.

## Endpoints del backend relevantes para siguientes fases

Estos endpoints existen en el módulo de servicios y son candidatos naturales para completar el flujo móvil:

```http
POST /servicios/:ServicioID/finalizar
PATCH /servicios/:ServicioID/cancelar
POST /servicios/:ServicioID/reagendar
GET /servicios/agenda
GET /servicios/:ServicioID/equipos/:ServicioEquipoID/refacciones/buscar
PATCH /servicios/:ServicioID/refacciones
POST /servicios/:ServicioID/refacciones
DELETE /servicios/:ServicioID/refacciones
POST /servicios/:ServicioID/insumos
PATCH /servicios/:ServicioID/insumos
DELETE /servicios/:ServicioID/insumos/:ServicioInsumoID
PATCH /servicios/:ServicioID/insumos/:ServicioInsumoID/cobrar
PATCH /servicios/:ServicioID/desinstalacion
```

Para inventario técnico también existen módulos backend como `inventario-tecnico`, `ajustes-inventario`, `traspasos` y `refacciones-danadas`. Aún no están integrados en la app móvil.

## Archivos importantes en la app móvil

```text
app/index.tsx
```

Pantalla inicial de bienvenida.

```text
app/login.tsx
```

Pantalla de login. Consume `login()` desde `services/auth.ts`.

```text
app/(tabs)/_layout.tsx
```

Layout de tabs post-login. Incluye acceso a logout.

```text
app/(tabs)/servicios.tsx
```

Pantalla principal actual. Lista servicios asignados al técnico, permite refrescar, abrir mapa y navegar al detalle.

```text
app/servicio/[id].tsx
```

Detalle del servicio. Muestra información operativa y acciones de estatus.

```text
services/api.ts
```

Cliente Axios compartido. Usa `process.env.EXPO_PUBLIC_API_URL` y agrega token Bearer.

```text
services/auth.ts
```

Login, logout y helpers de sesión. Guarda datos en `expo-secure-store`.

```text
services/servicios.ts
```

Funciones de consumo para servicios: listar por técnico, obtener detalle y cambiar estatus.

```text
scripts/start-local.js
```

Script de desarrollo local. Detecta la IP LAN actual, escribe `.env.local` con `EXPO_PUBLIC_API_URL=http://IP:3000` y arranca Expo con `--lan -c`.

## Consideraciones de red en desarrollo

En teléfono físico, `localhost` apunta al teléfono, no a la computadora. Por eso la app debe apuntar a la IP LAN de la PC donde corre el backend.

Para evitar editar `.env.local` manualmente al cambiar de red, el proyecto usa:

```powershell
npm start
```

Ese comando ejecuta `scripts/start-local.js`, detecta la IP WiFi/Ethernet actual y arranca Expo.

Si se arranca con:

```powershell
npx expo start --lan -c
```

se salta el script y no se actualiza `.env.local`.

## Decisiones actuales

- La app está orientada primero al técnico, no al administrador.
- El módulo prioritario es servicios asignados.
- El `TecnicoID` se obtiene en login y se usa para filtrar la lista.
- La navegación principal post-login usa tabs, aunque algunos tabs aún son placeholders o módulos futuros.
- La app se apoya en el backend existente en lugar de duplicar lógica de negocio.
- La finalización real del servicio debería moverse hacia el endpoint especializado `POST /servicios/:ServicioID/finalizar`, porque ese endpoint contempla observaciones, próximo mantenimiento y firmas.

## Riesgos y puntos a vigilar

- El cambio simple de estatus a `REALIZADO` puede no cubrir toda la lógica de negocio esperada para finalizar un servicio.
- Falta definir con precisión qué datos debe capturar el técnico al terminar: observaciones, refacciones, insumos, firmas, fotos, evidencia, cobros o reporte.
- La app todavía no maneja refresh token automáticamente.
- Las pantallas de inventario y reportes necesitan definirse contra endpoints reales y flujos de negocio concretos.
- La documentación del backend debe consultarse antes de asumir payloads, porque los schemas Zod son la fuente real de validación.

## Visión siguiente

El siguiente paso natural es cerrar el ciclo completo de un servicio:

1. Técnico ve servicio asignado.
2. Técnico inicia ruta.
3. Técnico marca servicio como iniciado.
4. Técnico registra trabajo realizado.
5. Técnico registra refacciones o insumos usados.
6. Técnico finaliza el servicio.
7. Backend guarda fecha de finalización.
8. Backend calcula o registra el próximo mantenimiento.
9. Inventario del técnico se actualiza.
10. Se genera la base para reportes operativos.

Ese ciclo es el corazón del producto. Todo módulo futuro debería evaluarse por cuánto ayuda a ejecutar o supervisar ese flujo.
