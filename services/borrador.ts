import { Directory, File, Paths } from "expo-file-system";

// A draft is a convenience: any storage failure just means starting the report over.

const PREFIJO = "borrador-reporte-";

function archivo(idServicio: string) {
  return new File(Paths.document, `${PREFIJO}${idServicio}.json`);
}

/** Saved with the draft so the app can say which service it belongs to without asking the server. */
export type ResumenBorrador = { cliente: string; tipoServicio: string; fechaServicio: string | null };

export type ServicioConBorrador = { idServicio: string; resumen: ResumenBorrador | null };

function resumenDe(f: File): ResumenBorrador | null {
  try {
    const r = JSON.parse(f.textSync())?.resumen;
    return r && typeof r.cliente === "string" && typeof r.tipoServicio === "string"
      ? { cliente: r.cliente, tipoServicio: r.tipoServicio, fechaServicio: r.fechaServicio ?? null }
      : null;
  } catch {
    return null;
  }
}

/** Services with an unfinished report on this phone; drafts from older versions carry no summary. */
export function serviciosConBorrador(): ServicioConBorrador[] {
  try {
    return new Directory(Paths.document)
      .list()
      .filter((f): f is File => f instanceof File && f.name.startsWith(PREFIJO) && f.name.endsWith(".json"))
      .map((f) => ({ idServicio: f.name.slice(PREFIJO.length, -".json".length), resumen: resumenDe(f) }));
  } catch {
    return [];
  }
}

export function tieneBorrador(idServicio: string): boolean {
  try {
    return archivo(idServicio).exists;
  } catch {
    return false;
  }
}

export async function leerBorrador<T>(idServicio: string): Promise<Partial<T> | null> {
  try {
    const f = archivo(idServicio);
    if (!f.exists) return null;
    const datos = JSON.parse(await f.text());
    return datos && typeof datos === "object" ? (datos as Partial<T>) : null;
  } catch {
    return null;
  }
}

export async function guardarBorrador(idServicio: string, datos: unknown): Promise<void> {
  try {
    const f = archivo(idServicio);
    if (!f.exists) f.create();
    await f.write(JSON.stringify(datos));
  } catch {
    // Nothing to do: the report on screen is still intact.
  }
}

export function borrarBorrador(idServicio: string): void {
  try {
    const f = archivo(idServicio);
    if (f.exists) f.delete();
  } catch {
    // A leftover draft is harmless: it is dropped on the next successful send.
  }
}
