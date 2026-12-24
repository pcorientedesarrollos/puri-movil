/**
 * When to stop taking readings after entering a client's geofence. Pure, and with the same limits as
 * the server (deteccion-visitas.ts): it decides the visit, this only makes sure it gets enough points.
 */

const RADIO_LLEGADA_M = 60;
const MINUTOS_PARA_LLEGADA_MS = 2 * 60_000;
const PRECISION_MAXIMA_M = 50;
/** Android recommends at least 100 m; smaller geofences are often missed. */
export const RADIO_GEOCERCA_M = 100;
/** Past this the technician only drove by. */
const RADIO_DE_PASO_M = 150;

export type Lugar = { latitud: number; longitud: number };
export type Lectura = Lugar & { registradoEn: string; precisionM: number | null; simulada: boolean };
export type EstadoLlegada = "confirmada" | "de-paso" | "pendiente";

export function metros(a: Lugar, b: Lugar) {
  const rad = (g: number) => (g * Math.PI) / 180;
  const dLat = rad(b.latitud - a.latitud);
  const dLng = rad(b.longitud - a.longitud);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitud)) * Math.cos(rad(b.latitud)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_009 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** `lecturas` in time order, all taken after entering the geofence of `lugar`. */
export function estadoDeLlegada(lugar: Lugar, lecturas: Lectura[]): EstadoLlegada {
  const confiables = lecturas.filter((l) => !l.simulada && l.precisionM !== null && l.precisionM <= PRECISION_MAXIMA_M);
  let primeraDentro: number | null = null;
  for (const lectura of confiables) {
    if (metros(lugar, lectura) > RADIO_LLEGADA_M) {
      primeraDentro = null;
      continue;
    }
    const instante = Date.parse(lectura.registradoEn);
    primeraDentro ??= instante;
    if (instante - primeraDentro >= MINUTOS_PARA_LLEGADA_MS) return "confirmada";
  }
  const ultimas = confiables.slice(-2);
  if (ultimas.length === 2 && ultimas.every((l) => metros(lugar, l) > RADIO_DE_PASO_M)) return "de-paso";
  return "pendiente";
}
