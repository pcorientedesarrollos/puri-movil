# Cálculo de distancia al sitio del servicio

Documenta cómo y por qué la app calcula la distancia que se muestra junto al botón **"Iniciar ruta"** en cada card de servicio (`app/(tabs)/servicios.tsx`).

---

## Qué se muestra

En la tarjeta de cada servicio, junto al botón **Iniciar ruta**, aparece la distancia en línea recta entre la **ubicación actual del técnico** y la **sucursal del servicio**. Ejemplos:

- `Iniciar ruta · 850 m`
- `Iniciar ruta · 4.2 km`
- `Iniciar ruta · 17 km`

Si no hay permiso de ubicación, no hay GPS, o la sucursal no tiene coordenadas, **no se muestra nada** — el botón sigue funcionando, solo se omite el dato.

---

## Cómo funciona

### 1. Obtener la posición del técnico

Al montar la pantalla se pide permiso de ubicación en primer plano y se toma una sola lectura:

```ts
const { status } = await Location.requestForegroundPermissionsAsync();
if (status !== "granted") return;
const pos = await Location.getCurrentPositionAsync({
  accuracy: Location.Accuracy.Balanced,
});
setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
```

La posición se guarda en estado (`coords`) y se reusa para todas las cards de la lista.

### 2. Coordenadas de la sucursal

Vienen del backend dentro de `Servicio.Sucursal`:

```ts
Sucursal?: {
  Latitud?: number | string | null;
  Longitud?: number | string | null;
  // ...
}
```

Se aceptan `string` o `number` porque algunos endpoints serializan decimales como string (`"20.967"`); `toNumber()` los normaliza y descarta `null`/`""`/no-numéricos.

### 3. Fórmula — Haversine

Para cada card se calcula la distancia con la fórmula de **Haversine**, que da la distancia geodésica entre dos puntos sobre la superficie de la Tierra asumiéndola esférica:

```ts
function haversineKm(a, b) {
  const R = 6371; // radio terrestre en km
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}
```

### 4. Formato legible

```ts
function formatDistance(km: number) {
  if (km < 1)  return `${Math.round(km * 1000)} m`;   // < 1 km → metros enteros
  if (km < 10) return `${km.toFixed(1)} km`;          // < 10 km → 1 decimal
  return `${Math.round(km)} km`;                      // ≥ 10 km → entero
}
```

---

## Por qué se hizo así

### Por qué Haversine y no Google Distance Matrix / OSRM / etc.

| Opción | Pro | Contra |
|---|---|---|
| **Haversine (elegido)** | Sin llamadas externas, sin API key, sin costo, instantáneo, funciona offline | Distancia en línea recta — no considera calles |
| Google Distance Matrix | Distancia real por carretera + ETA | Requiere API key + facturación, cuota, latencia, falla sin internet |
| OSRM / Mapbox | Mismo beneficio que Google, alternativo | Mismo costo en tiempo/infra |

Para el caso de uso — **darle al técnico una intuición rápida de "qué tan lejos está el siguiente servicio"** — el error de la línea recta vs. ruta real es aceptable. Es información para priorizar mentalmente, no para optimizar rutas. Cuando el técnico toca **Iniciar ruta**, Maps/Google Maps ya le calcula la ruta real con tráfico.

Si en el futuro se necesita ETA real, se sustituye `haversineKm` por una llamada al servicio de routing sin tocar el resto del flujo.

### Por qué una sola lectura de GPS, no `watchPosition`

- La pantalla no necesita actualizaciones en vivo; el técnico mira la lista, elige, y se va.
- `watchPosition` mantiene el GPS activo y consume batería.
- Si la lista se refresca (pull-to-refresh) y la posición cambió mucho, basta con volver a entrar; no vale la pena la complejidad.

Si más adelante se necesita refrescar la distancia al hacer pull-to-refresh, se llama a `loadCoords()` dentro de `onRefresh`.

### Por qué `Accuracy.Balanced`

- `High` enciende GPS de alta precisión: tarda más y gasta batería; innecesario cuando el dato se muestra redondeado a 100 m o más.
- `Balanced` usa una mezcla de GPS + red WiFi/celular; típicamente precisión de 50–100 m, suficiente.
- `Low` es solo red; puede dar errores de varios km en zonas con poca cobertura.

### Por qué fallar en silencio si no hay permiso

- El permiso de ubicación es opcional para el flujo. La app debe seguir siendo usable sin él.
- Mostrar errores al respecto sería ruido para el técnico que ya decidió no compartir su ubicación.
- El botón **Iniciar ruta** sigue funcionando porque abre Maps con la **dirección textual** (no requiere coords del dispositivo).

### Por qué aceptar `string | number` en lat/lng

Diferentes drivers de base de datos serializan `DECIMAL`/`NUMERIC` de forma distinta:
- Algunos los devuelven como `number` JS.
- Otros (Sequelize, TypeORM, MySQL2 en ciertos modos) los devuelven como `string` para preservar precisión.

`toNumber()` normaliza ambos sin obligar al backend a un formato específico.

---

## Limitaciones conocidas

1. **Línea recta ≠ ruta real.** En zonas con ríos, autopistas elevadas o sentidos únicos, la distancia mostrada subestima el recorrido real. Aceptado por diseño.
2. **Una sola lectura.** Si el técnico se mueve mucho sin recargar la pantalla, la distancia mostrada queda obsoleta. Aceptado por diseño.
3. **Tierra esférica.** Haversine asume esfera perfecta; el error vs. elipsoide WGS84 es ~0.3%. Irrelevante para esta escala.
4. **Coordenadas faltantes.** Si una sucursal no tiene `Latitud`/`Longitud`, su card no muestra distancia. Hay que asegurar que el backend las complete al crear sucursales.

---

## Archivos involucrados

- `app/(tabs)/servicios.tsx` — pide permiso, calcula y muestra la distancia.
- `services/servicios.ts` — tipos `ServicioResumen.Sucursal.Latitud/Longitud`.
- `package.json` — dependencia `expo-location`.
