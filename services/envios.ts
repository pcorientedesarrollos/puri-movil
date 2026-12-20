import { AxiosError } from "axios";
import { Directory, File, Paths } from "expo-file-system";

import { FinalizarPayload, finalizarServicio, getCaptura } from "@/services/servicios";

/**
 * Reports finished without signal wait here and are sent when the server can be reached again.
 * Each one is a file, so it survives closing the app or restarting the phone.
 */
export type EnvioPendiente = {
  idServicio: string;
  cliente: string;
  payload: FinalizarPayload;
  /** The report as the screen keeps it, to reopen it if the server rejects it. */
  reporte: unknown;
  /** Server's reason when it refused the report: it won't be retried until corrected. */
  rechazo: string | null;
};

const PREFIJO = "envio-pendiente-";

function archivo(idServicio: string) {
  return new File(Paths.document, `${PREFIJO}${idServicio}.json`);
}

function leer(f: File): EnvioPendiente | null {
  try {
    const datos = JSON.parse(f.textSync());
    return datos && typeof datos === "object" && datos.payload ? (datos as EnvioPendiente) : null;
  } catch {
    return null;
  }
}

async function escribir(envio: EnvioPendiente) {
  const f = archivo(envio.idServicio);
  if (!f.exists) f.create();
  await f.write(JSON.stringify(envio));
  avisar();
}

export function encolarEnvio(envio: Omit<EnvioPendiente, "rechazo">) {
  return escribir({ ...envio, rechazo: null });
}

export function leerEnvio(idServicio: string): EnvioPendiente | null {
  const f = archivo(idServicio);
  return f.exists ? leer(f) : null;
}

export function quitarEnvio(idServicio: string) {
  const f = archivo(idServicio);
  if (f.exists) f.delete();
  avisar();
}

export function enviosPendientes(): EnvioPendiente[] {
  try {
    return new Directory(Paths.document)
      .list()
      .filter((f): f is File => f instanceof File && f.name.startsWith(PREFIJO) && f.name.endsWith(".json"))
      .map(leer)
      .filter((e): e is EnvioPendiente => e !== null);
  } catch {
    return [];
  }
}

// ---- Change notifications, so the screens showing pending reports refresh ----
const oyentes = new Set<() => void>();

export function alCambiarEnvios(oyente: () => void) {
  oyentes.add(oyente);
  return () => {
    oyentes.delete(oyente);
  };
}

function avisar() {
  oyentes.forEach((o) => o());
}

/** No answer from the server at all: no signal, or it timed out. Only then is a report kept to retry. */
export function esFaltaDeConexion(err: unknown) {
  return err instanceof AxiosError && !err.response;
}

type Resultado = "enviado" | "sin-conexion" | "rechazado" | "reintentar";

async function enviarUno(envio: EnvioPendiente): Promise<Resultado> {
  try {
    await finalizarServicio(envio.idServicio, envio.payload);
    return "enviado";
  } catch (err) {
    if (esFaltaDeConexion(err)) return "sin-conexion";
    const respuesta = (err as AxiosError<{ message?: string }>).response;
    const estado = respuesta?.status ?? 0;
    // An earlier attempt may have reached the server even though its answer was lost.
    if (estado === 409) {
      const captura = await getCaptura(envio.idServicio).catch(() => null);
      if (captura?.status === "REALIZADO") return "enviado";
    }
    // Expired session or a server failure: nothing for the technician to fix, so it waits.
    if (estado === 401 || estado === 403 || estado >= 500) return "reintentar";
    await escribir({ ...envio, rechazo: respuesta?.data?.message ?? "El servidor rechazó el reporte." });
    return "rechazado";
  }
}

let enCurso: Promise<void> | null = null;

/** Sends every report waiting for signal; concurrent calls share the same pass. */
export function enviarPendientes(): Promise<void> {
  enCurso ??= (async () => {
    try {
      for (const envio of enviosPendientes().filter((e) => e.rechazo === null)) {
        const resultado = await enviarUno(envio);
        if (resultado === "enviado") quitarEnvio(envio.idServicio);
        if (resultado === "sin-conexion") break;
      }
    } finally {
      enCurso = null;
    }
  })();
  return enCurso;
}
