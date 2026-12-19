import { Directory, File, Paths } from "expo-file-system";

// A draft is a convenience: any storage failure just means starting the report over.

const PREFIJO = "borrador-reporte-";

function archivo(idServicio: string) {
  return new File(Paths.document, `${PREFIJO}${idServicio}.json`);
}

/** Id of a service with an unfinished report on this phone, if any. */
export function servicioConBorrador(): string | null {
  try {
    const nombre = new Directory(Paths.document)
      .list()
      .map((f) => f.name)
      .find((n) => n.startsWith(PREFIJO) && n.endsWith(".json"));
    return nombre ? nombre.slice(PREFIJO.length, -".json".length) : null;
  } catch {
    return null;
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
