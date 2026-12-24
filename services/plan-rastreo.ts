import type { ServicioResumen } from "./servicios";

export type ServicioDeHoy = {
  id: number;
  latitud: number;
  longitud: number;
  /** Confirmed and its report not sent yet. */
  pendiente: boolean;
};

/**
 * The services of `dia` that allow tracking: confirmed and in a route. Nothing else does, for the
 * technician's privacy.
 *
 * The server drops idRuta once the route is finished, so a finished service that was already in
 * today's plan stays: without it, the departure from the last client would be lost.
 */
export function serviciosARastrear(
  servicios: ServicioResumen[],
  dia: string,
  idsDelPlan: Set<number>,
  idsPorEnviar: Set<number>,
): ServicioDeHoy[] {
  return servicios
    .filter(
      (s) =>
        s.fechaServicio.slice(0, 10) === dia &&
        s.latitud !== null &&
        s.longitud !== null &&
        ((s.status === "CONFIRMADO" && s.idRuta !== null) ||
          (s.status === "REALIZADO" && (s.idRuta !== null || idsDelPlan.has(s.idServicioEquipo)))),
    )
    .map((s) => ({
      id: s.idServicioEquipo,
      latitud: s.latitud as number,
      longitud: s.longitud as number,
      // A report finished without signal is still CONFIRMADO on the server, but it's done.
      pendiente: s.status === "CONFIRMADO" && !idsPorEnviar.has(s.idServicioEquipo),
    }));
}
