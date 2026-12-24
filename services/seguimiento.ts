import { AxiosError } from "axios";
import * as Battery from "expo-battery";
import { File, Paths } from "expo-file-system";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";

import api from "@/services/api";
import { getTecnicoId, haySesionDeTecnico } from "@/services/auth";
import { enviosPendientes } from "@/services/envios";
import { estadoDeLlegada, Lectura, Lugar, metros, RADIO_GEOCERCA_M } from "@/services/llegadas";
import { ServicioDeHoy, serviciosARastrear } from "@/services/plan-rastreo";
import { hoyKey } from "@/services/rutas";
import { getServiciosDelMes } from "@/services/servicios";

/**
 * Sends the phone's GPS points only on days when the technician has confirmed services in a route:
 * outside of that, for their privacy, no reading is saved or sent. The server turns the points
 * into arrivals and departures. The phone decides nothing about visits.
 *
 * Runs in an Android foreground service, so it keeps going with the app in the background.
 * Android only lets it start while the app is on screen, so starting happens in
 * `sincronizarSeguimiento`; the background task can only stop it.
 *
 * Two sources of points: one every INTERVALO_MS, and extra ones when Android reports that the
 * technician entered or left the geofence of a service, so an arrival doesn't wait for the next one.
 */

const TAREA = "seguimiento-visitas";
const TAREA_GEOCERCAS = "llegadas-servicios";
const INTERVALO_MS = 600_000;
/** Android's limit per app. */
const MAX_GEOCERCAS = 100;
/** Readings after entering a geofence, until the arrival is certain or this much time goes by. */
const ESPERA_ENTRE_LECTURAS_MS = 40_000;
const MAX_CONFIRMACION_MS = 6 * 60_000;
/** Indoors a precise reading may never come. */
const TIMEOUT_LECTURA_MS = 30_000;
/** Closer than this to any service of today, tracking goes on after the last report. */
const CERCA_M = 1000;
/** Past this the technician has left the client. */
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
/** Interval the running task was registered with. Expo can't be asked: it drops timeInterval from the options. */
const archivoIntervalo = () => new File(Paths.document, "seguimiento-intervalo.json");
const archivoGeocercas = () => new File(Paths.document, "seguimiento-geocercas.json");
const archivoDentro = () => new File(Paths.document, "seguimiento-dentro.json");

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

async function iniciarLecturas() {
  await Location.startLocationUpdatesAsync(TAREA, {
    accuracy: Location.Accuracy.Balanced,
    timeInterval: INTERVALO_MS,
    distanceInterval: 0,
    foregroundService: {
      notificationTitle: "Registrando tus visitas",
      notificationBody: "Purifreze marca tu llegada y salida de los clientes de hoy.",
    },
  });
  await escribirJson(archivoIntervalo(), INTERVALO_MS);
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

/** A send already running may have read the file before the newest points were saved. */
async function enviarLoNuevo(enJornada: boolean) {
  await envio?.catch(() => undefined);
  await enviarPuntos(enJornada);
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
  porConfirmar.clear();
  await Location.stopGeofencingAsync(TAREA_GEOCERCAS).catch(() => undefined);
  if (await estaActivo()) await Location.stopLocationUpdatesAsync(TAREA).catch(() => undefined);
  // A send already running reports the workday as open; the closing one has to go after it.
  await enviarLoNuevo(false).catch(() => undefined);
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

function claveDe(lugar: Lugar) {
  return `${lugar.latitud},${lugar.longitud}`;
}

/**
 * One geofence per place of today, including finished services: leaving them is a departure too.
 * Registering makes Android report the current state of every geofence, so it's done only on changes.
 */
async function sincronizarGeocercas(plan: Plan) {
  const lugares = [...new Map(plan.servicios.map((s) => [claveDe(s), s])).values()].slice(0, MAX_GEOCERCAS);
  const firma = [plan.dia, ...lugares.map(claveDe).sort()].join("|");
  const iniciadas = await Location.hasStartedGeofencingAsync(TAREA_GEOCERCAS);
  if (iniciadas && leerJson<string | null>(archivoGeocercas(), null) === firma) return;
  await Location.startGeofencingAsync(
    TAREA_GEOCERCAS,
    lugares.map((l) => ({
      identifier: claveDe(l),
      latitude: l.latitud,
      longitude: l.longitud,
      radius: RADIO_GEOCERCA_M,
    })),
  );
  await escribirJson(archivoGeocercas(), firma);
}

/** Saves whether the technician is inside a geofence; false when it was already known. */
function marcarDentro(clave: string, dentro: boolean): Promise<boolean> {
  return enOrden(async () => {
    const dia = hoyKey();
    const guardado = leerJson<{ dia: string; claves: string[] }>(archivoDentro(), { dia, claves: [] });
    const claves = new Set(guardado.dia === dia ? guardado.claves : []);
    if (claves.has(clave) === dentro) return false;
    if (dentro) claves.add(clave);
    else claves.delete(clave);
    await escribirJson(archivoDentro(), { dia, claves: [...claves] });
    return true;
  });
}

async function leerUbicacion(): Promise<Punto | null> {
  let limite: ReturnType<typeof setTimeout> | undefined;
  try {
    const lectura = await Promise.race([
      // Without a screen there is no one to answer Android's settings dialog.
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High, mayShowUserSettingsDialog: false }),
      new Promise<null>((resolver) => {
        limite = setTimeout(() => resolver(null), TIMEOUT_LECTURA_MS);
      }),
    ]);
    return lectura && aPunto(lectura, await nivelDeBateria());
  } catch {
    return null;
  } finally {
    clearTimeout(limite);
  }
}

type Confirmacion = { lugar: Lugar; hasta: number; lecturas: Lectura[] };
/** Geofences entered whose arrival the server can't be sure of yet. */
const porConfirmar = new Map<string, Confirmacion>();
let confirmacion: Promise<void> | null = null;

/** The server needs two readings some minutes apart to tell an arrival from driving by. */
function confirmarLlegadas(): Promise<void> {
  confirmacion ??= (async () => {
    try {
      while (porConfirmar.size > 0) {
        const punto = await leerUbicacion();
        // Tracking may have stopped while waiting for the reading.
        if (porConfirmar.size === 0) return;
        if (punto) {
          await agregarPuntos([punto]);
          await enviarLoNuevo(true);
        }
        for (const [clave, c] of porConfirmar) {
          if (punto) c.lecturas.push(punto);
          if (estadoDeLlegada(c.lugar, c.lecturas) !== "pendiente" || Date.now() >= c.hasta) porConfirmar.delete(clave);
        }
        if (porConfirmar.size > 0) await new Promise((resolver) => setTimeout(resolver, ESPERA_ENTRE_LECTURAS_MS));
      }
    } finally {
      confirmacion = null;
    }
  })();
  return confirmacion;
}

async function planDeHoy(): Promise<Plan | null> {
  const idTecnico = await getTecnicoId();
  if (!idTecnico) return null;
  const dia = hoyKey();
  const [anio, mes] = dia.split("-").map(Number);
  try {
    const servicios = await getServiciosDelMes(idTecnico, anio, mes, TIMEOUT_ENVIO_MS);
    const anterior = leerPlan();
    const idsDelPlan = new Set(anterior?.dia === dia ? anterior.servicios.map((s) => s.id) : []);
    const idsPorEnviar = new Set(enviosPendientes().map((e) => Number(e.idServicio)));
    const plan: Plan = { dia, servicios: serviciosARastrear(servicios, dia, idsDelPlan, idsPorEnviar) };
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
    await iniciarLecturas();
  } else if (leerJson<number | null>(archivoIntervalo(), null) !== INTERVALO_MS) {
    // Android keeps the options of a previous app version. The running task still tracks if this
    // fails; the next sync tries again.
    await iniciarLecturas().catch(() => undefined);
  }
  // Without geofences the readings every INTERVALO_MS still show the visits.
  await sincronizarGeocercas(plan).catch(() => undefined);
  enviarPuntos(true).catch(() => undefined);
  return "activo";
}

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TAREA, async ({ data, error }) => {
  if (error || !data?.locations?.length) return;
  if (await detenerSiNoHaySesion()) return;

  // Decided before saving the reading: a new day only starts with the app open, and the office may
  // have cancelled the services or taken them out of the route since the last one.
  const plan = leerPlan()?.dia === hoyKey() ? await planDeHoy() : null;
  if (!plan || plan.servicios.length === 0) {
    await detenerSeguimiento();
    return;
  }
  await sincronizarGeocercas(plan).catch(() => undefined);

  const bateria = await nivelDeBateria();
  await agregarPuntos(data.locations.map((l) => aPunto(l, bateria)));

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
  await enviarLoNuevo(true);
});

TaskManager.defineTask<{ eventType: Location.GeofencingEventType; region: Location.LocationRegion }>(
  TAREA_GEOCERCAS,
  async ({ data, error }) => {
    if (error || !data?.region) return;
    if (await detenerSiNoHaySesion()) return;
    const lugar = { latitud: data.region.latitude, longitud: data.region.longitude };
    const clave = data.region.identifier ?? claveDe(lugar);
    const plan = leerPlan();
    if (plan?.dia !== hoyKey() || !plan.servicios.some((s) => claveDe(s) === clave)) return;

    const entro = data.eventType === Location.GeofencingEventType.Enter;
    if (!(await marcarDentro(clave, entro))) return;

    if (entro) {
      porConfirmar.set(clave, { lugar, hasta: Date.now() + MAX_CONFIRMACION_MS, lecturas: [] });
      await confirmarLlegadas();
      return;
    }
    porConfirmar.delete(clave);
    const punto = await leerUbicacion();
    if (!punto) return;
    await agregarPuntos([punto]);
    await enviarLoNuevo(true);
  },
);
