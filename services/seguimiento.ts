import { AxiosError } from "axios";
import * as Battery from "expo-battery";
import { File, Paths } from "expo-file-system";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";

import api from "@/services/api";
import { getTecnicoId, haySesionDeTecnico } from "@/services/auth";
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
/** Unsent readings older than this no longer say where the technician is or was on a visit. */
const MAX_ANTIGUEDAD_MS = 48 * 3_600_000;
/** Hard cap on top of the age limit, so the file can't grow forever; the oldest go first. */
const MAX_PUNTOS_GUARDADOS = 2_000;
/** Tries per batch when the server answers badly or not at all, with a growing wait between them. */
const INTENTOS_POR_LOTE = 3;
const ESPERA_BASE_MS = 2_000;
/** A healthy send takes under a second; past this the server is not going to answer. */
const TIMEOUT_ENVIO_MS = 15_000;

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

function opciones(_modo: Modo): Location.LocationTaskOptions {
  const foregroundService = {
    notificationTitle: "Registrando tus visitas",
    notificationBody: "Purifreze marca tu llegada y salida de los clientes de hoy.",
  };
  return { accuracy: Location.Accuracy.Balanced, timeInterval: 600_000, distanceInterval: 0, foregroundService };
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
    const desde = Date.now() - MAX_ANTIGUEDAD_MS;
    const todos = [...leerJson<Punto[]>(archivoPuntos(), []), ...nuevos].filter(
      (p) => Date.parse(p.registradoEn) >= desde,
    );
    await escribirJson(archivoPuntos(), todos.slice(-MAX_PUNTOS_GUARDADOS));
  });
}

let envio: Promise<void> | null = null;

/** "esperar" keeps the batch on the phone for the next send; "listo" means it can leave the file. */
async function mandarLote(enJornada: boolean, lote: Punto[]): Promise<"listo" | "esperar"> {
  for (let intento = 0; intento < INTENTOS_POR_LOTE; intento++) {
    try {
      await api.post("/rutas/posiciones", { enJornada, puntos: lote }, { timeout: TIMEOUT_ENVIO_MS });
      return "listo";
    } catch (err) {
      if (!(err instanceof AxiosError)) return "esperar";
      const estado = err.response?.status;
      // No answer and not a timeout means no connection (the code differs per HTTP adapter):
      // trying again right now only burns battery. A timeout is a server that didn't answer.
      if (!err.response && err.code !== "ECONNABORTED" && err.code !== "ETIMEDOUT") return "esperar";
      // The server's own refusal of the body (JSON message): no retry can fix it. A 400 from the
      // token check is plain text and says nothing about the points, so those are kept.
      if (estado === 400 && typeof err.response?.data === "object" && err.response.data !== null) return "listo";
      // Other 4xx (expired session, forbidden, missing route) won't change within seconds.
      if (estado !== undefined && estado < 500 && estado !== 408 && estado !== 429) return "esperar";
      if (intento < INTENTOS_POR_LOTE - 1) {
        // Random half to full wait, so phones that failed together don't retry together.
        const espera = ESPERA_BASE_MS * 2 ** intento;
        await new Promise((resolver) => setTimeout(resolver, espera / 2 + Math.random() * (espera / 2)));
      }
    }
  }
  return "esperar";
}

/** Sends the saved points; without signal they stay on the phone for the next try. */
export function enviarPuntos(enJornada: boolean): Promise<void> {
  envio ??= (async () => {
    try {
      for (;;) {
        const lote = leerJson<Punto[]>(archivoPuntos(), []).slice(0, PUNTOS_POR_ENVIO);
        if ((await mandarLote(enJornada, lote)) === "esperar") return;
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

/**
 * Installing a new APK over the old one keeps the registered task and the old token, so tracking
 * can outlive the session it belonged to.
 */
export async function detenerSiNoHaySesion(): Promise<boolean> {
  // A failed read of the secure storage is not proof of a missing session.
  if (await haySesionDeTecnico().catch(() => true)) return false;
  if (await estaActivo()) await detenerSeguimiento();
  return true;
}

/** Android keeps the options the task was registered with, even from a previous app version. */
async function tieneOpcionesVigentes(modo: Modo) {
  const actuales = await TaskManager.getTaskOptionsAsync<Location.LocationTaskOptions | null>(TAREA);
  const { accuracy, timeInterval, distanceInterval } = opciones(modo);
  return (
    actuales?.accuracy === accuracy &&
    actuales?.timeInterval === timeInterval &&
    actuales?.distanceInterval === distanceInterval
  );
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
  } else {
    const modo = leerModo();
    const vigentes = await tieneOpcionesVigentes(modo).catch(() => true);
    // The running task still tracks if this fails; the next sync tries again.
    if (!vigentes) await Location.startLocationUpdatesAsync(TAREA, opciones(modo)).catch(() => undefined);
  }
  enviarPuntos(true).catch(() => undefined);
  return "activo";
}

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TAREA, async ({ data, error }) => {
  if (error || !data?.locations?.length) return;
  if (await detenerSiNoHaySesion()) return;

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
