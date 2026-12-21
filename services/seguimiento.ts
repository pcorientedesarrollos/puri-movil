import { AxiosError } from "axios";
import * as Battery from "expo-battery";
import { File, Paths } from "expo-file-system";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";

import api from "@/services/api";
import { getTecnicoId } from "@/services/auth";
import { enviosPendientes } from "@/services/envios";
import { hoyKey } from "@/services/rutas";
import { getServiciosDelMes } from "@/services/servicios";

/**
 * Sends the phone's GPS points while the technician has confirmed services today; the server
 * turns them into arrivals and departures. The phone decides nothing about visits.
 *
 * Runs in an Android foreground service, so it keeps going with the app in the background.
 * Android only lets it start while the app is on screen, so starting happens in
 * `sincronizarSeguimiento`; the background task can only change the sampling or stop.
 */

const TAREA = "seguimiento-visitas";
/** Closer than this to any service of today: precise GPS every 30 s. */
const CERCA_M = 1000;
/** Back to sparse readings only past this, so a departure is still seen with precise points. */
const LEJOS_M = 1500;
const PUNTOS_POR_ENVIO = 200;
/** About a week of readings: past this the oldest are dropped so the file can't grow forever. */
const MAX_PUNTOS_GUARDADOS = 20_000;

type Modo = "cerca" | "lejos";

type ServicioDeHoy = {
  id: number;
  latitud: number;
  longitud: number;
  /** Confirmed and its report not sent yet. */
  pendiente: boolean;
};

type Plan = { dia: string; servicios: ServicioDeHoy[] };

type Punto = {
  registradoEn: string;
  latitud: number;
  longitud: number;
  precisionM: number | null;
  velocidad: number | null;
  bateria: number | null;
  simulada: boolean;
};

export type EstadoSeguimiento = "activo" | "inactivo" | "falta-permiso" | "sin-sesion";

const archivoPlan = () => new File(Paths.document, "seguimiento-plan.json");
const archivoPuntos = () => new File(Paths.document, "seguimiento-puntos.json");
const archivoModo = () => new File(Paths.document, "seguimiento-modo.json");

function leerJson<T>(f: File, defecto: T): T {
  try {
    return f.exists ? (JSON.parse(f.textSync()) as T) : defecto;
  } catch {
    return defecto;
  }
}

async function escribirJson(f: File, valor: unknown) {
  if (!f.exists) f.create();
  await f.write(JSON.stringify(valor));
}

// The task and the screens share the points file; one change at a time keeps points from being lost.
let turno: Promise<unknown> = Promise.resolve();
function enOrden<T>(trabajo: () => Promise<T>): Promise<T> {
  const resultado = turno.then(trabajo, trabajo);
  turno = resultado.catch(() => undefined);
  return resultado;
}

function opciones(modo: Modo): Location.LocationTaskOptions {
  const foregroundService = {
    notificationTitle: "Registrando tus visitas",
    notificationBody: "Purifreze marca tu llegada y salida de los clientes de hoy.",
  };
  return modo === "cerca"
    ? { accuracy: Location.Accuracy.High, timeInterval: 30_000, distanceInterval: 0, foregroundService }
    : { accuracy: Location.Accuracy.Balanced, timeInterval: 180_000, distanceInterval: 100, foregroundService };
}

function metros(a: { latitud: number; longitud: number }, b: { latitud: number; longitud: number }) {
  const rad = (g: number) => (g * Math.PI) / 180;
  const dLat = rad(b.latitud - a.latitud);
  const dLng = rad(b.longitud - a.longitud);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitud)) * Math.cos(rad(b.latitud)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_009 * Math.asin(Math.min(1, Math.sqrt(h)));
}

function aPunto(lectura: Location.LocationObject, bateria: number | null): Punto {
  const { latitude, longitude, accuracy, speed } = lectura.coords;
  return {
    registradoEn: new Date(lectura.timestamp).toISOString(),
    latitud: latitude,
    longitud: longitude,
    precisionM: accuracy ?? null,
    velocidad: speed !== null && speed >= 0 ? speed : null,
    bateria,
    simulada: lectura.mocked === true,
  };
}

async function nivelDeBateria(): Promise<number | null> {
  try {
    const nivel = await Battery.getBatteryLevelAsync();
    return nivel >= 0 ? Math.round(nivel * 100) : null;
  } catch {
    return null;
  }
}

function agregarPuntos(nuevos: Punto[]) {
  return enOrden(async () => {
    const todos = [...leerJson<Punto[]>(archivoPuntos(), []), ...nuevos];
    await escribirJson(archivoPuntos(), todos.slice(-MAX_PUNTOS_GUARDADOS));
  });
}

let envio: Promise<void> | null = null;

/** Sends the saved points; without signal they stay on the phone for the next try. */
export function enviarPuntos(enJornada: boolean): Promise<void> {
  envio ??= (async () => {
    try {
      for (;;) {
        const lote = leerJson<Punto[]>(archivoPuntos(), []).slice(0, PUNTOS_POR_ENVIO);
        try {
          await api.post("/rutas/posiciones", { enJornada, puntos: lote }, { timeout: 30_000 });
        } catch (err) {
          const estado = err instanceof AxiosError ? err.response?.status : undefined;
          // Only a refused body is dropped: no retry can fix it. Anything else waits.
          if (estado !== 400) return;
        }
        if (lote.length === 0) return;
        await enOrden(async () => {
          const enviados = new Set(lote.map((p) => p.registradoEn));
          const quedan = leerJson<Punto[]>(archivoPuntos(), []).filter((p) => !enviados.has(p.registradoEn));
          await escribirJson(archivoPuntos(), quedan);
        });
        if (lote.length < PUNTOS_POR_ENVIO) return;
      }
    } finally {
      envio = null;
    }
  })();
  return envio;
}

function leerPlan(): Plan | null {
  return leerJson<Plan | null>(archivoPlan(), null);
}

function leerModo(): Modo {
  return leerJson<Modo>(archivoModo(), "cerca");
}

async function estaActivo() {
  return Location.hasStartedLocationUpdatesAsync(TAREA).catch(() => false);
}

export async function detenerSeguimiento() {
  if (await estaActivo()) await Location.stopLocationUpdatesAsync(TAREA).catch(() => undefined);
  // A send already running reports the workday as open; the closing one has to go after it.
  await envio?.catch(() => undefined);
  await enviarPuntos(false).catch(() => undefined);
}

async function planDeHoy(): Promise<Plan | null> {
  const idTecnico = await getTecnicoId();
  if (!idTecnico) return null;
  const dia = hoyKey();
  const [anio, mes] = dia.split("-").map(Number);
  try {
    const servicios = await getServiciosDelMes(idTecnico, anio, mes);
    // A report finished without signal is still CONFIRMADO on the server, but it's done.
    const terminados = new Set(enviosPendientes().map((e) => Number(e.idServicio)));
    const plan: Plan = {
      dia,
      servicios: servicios
        // A rescheduled service waiting for confirmation is not today's work yet.
        .filter(
          (s) =>
            s.status !== "POR_CONFIRMAR" &&
            s.fechaServicio.slice(0, 10) === dia &&
            s.latitud !== null &&
            s.longitud !== null,
        )
        .map((s) => ({
          id: s.idServicioEquipo,
          latitud: s.latitud as number,
          longitud: s.longitud as number,
          pendiente: s.status === "CONFIRMADO" && !terminados.has(s.idServicioEquipo),
        })),
    };
    await escribirJson(archivoPlan(), plan);
    return plan;
  } catch {
    const guardado = leerPlan();
    return guardado?.dia === dia ? guardado : null;
  }
}

/** What stops tracking from running; the app is unusable until it's fixed. */
export type Bloqueo = "falta-permiso" | "ubicacion-apagada";

export async function revisarBloqueo(): Promise<Bloqueo | null> {
  const [primerPlano, segundoPlano, encendida] = await Promise.all([
    Location.getForegroundPermissionsAsync(),
    Location.getBackgroundPermissionsAsync(),
    Location.hasServicesEnabledAsync(),
  ]);
  if (!primerPlano.granted || !segundoPlano.granted) return "falta-permiso";
  if (!encendida) return "ubicacion-apagada";
  return null;
}

/**
 * Asks for location "all the time". Android 11+ sends the technician to Settings for it, and after
 * two refusals it stops showing its dialog: then only Settings can grant it.
 */
export async function pedirPermisos(): Promise<boolean> {
  const primerPlano = await Location.requestForegroundPermissionsAsync();
  if (!primerPlano.granted) return false;
  const segundoPlano = await Location.requestBackgroundPermissionsAsync();
  return segundoPlano.granted;
}

/** Shows Android's dialog to turn location on. */
export async function encenderUbicacion() {
  await Location.enableNetworkProviderAsync();
}

/**
 * Starts or stops tracking according to today's services. Must run with the app on screen:
 * Android refuses to start a location service from the background.
 */
export async function sincronizarSeguimiento(): Promise<EstadoSeguimiento> {
  const plan = await planDeHoy();
  if (!plan) {
    await detenerSeguimiento();
    return (await getTecnicoId()) ? "inactivo" : "sin-sesion";
  }

  const activo = await estaActivo();
  // Once everything is done, keep going while still near a client so the departure is recorded.
  const debeSeguir = plan.servicios.some((s) => s.pendiente) || (activo && leerModo() === "cerca");
  if (!debeSeguir) {
    if (activo) await detenerSeguimiento();
    return "inactivo";
  }

  const [primerPlano, segundoPlano] = await Promise.all([
    Location.getForegroundPermissionsAsync(),
    Location.getBackgroundPermissionsAsync(),
  ]);
  if (!primerPlano.granted || !segundoPlano.granted) return "falta-permiso";

  if (!activo) {
    await escribirJson(archivoModo(), "cerca");
    await Location.startLocationUpdatesAsync(TAREA, opciones("cerca"));
  }
  enviarPuntos(true).catch(() => undefined);
  return "activo";
}

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TAREA, async ({ data, error }) => {
  if (error || !data?.locations?.length) return;

  const bateria = await nivelDeBateria();
  await agregarPuntos(data.locations.map((l) => aPunto(l, bateria)));

  const plan = leerPlan();
  if (!plan || plan.dia !== hoyKey() || plan.servicios.length === 0) {
    await detenerSeguimiento();
    return;
  }

  const ultima = data.locations[data.locations.length - 1].coords;
  const aqui = { latitud: ultima.latitude, longitud: ultima.longitude };
  const masCerca = Math.min(...plan.servicios.map((s) => metros(s, aqui)));
  const antes = leerModo();
  const modo: Modo = masCerca < CERCA_M ? "cerca" : masCerca > LEJOS_M ? "lejos" : antes;
  if (modo !== antes) await escribirJson(archivoModo(), modo);

  if (modo === "lejos" && !plan.servicios.some((s) => s.pendiente)) {
    await detenerSeguimiento();
    return;
  }
  if (modo !== antes) await Location.startLocationUpdatesAsync(TAREA, opciones(modo));
  await enviarPuntos(true);
});
