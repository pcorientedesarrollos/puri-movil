import api from "./api";
import { hoyKey } from "./rutas";

type Envelope<T> = { status: number; data: T };

/** A row of GET /rutas/visitas: one scheduled service. */
export type ServicioResumen = {
  idServicioEquipo: number;
  fechaServicio: string;
  hora: string | null;
  status: string;
  tipoServicio: string;
  idContrato: number;
  cliente: string;
  sucursal: string | null;
  direccion: string | null;
  latitud: number | null;
  longitud: number | null;
  idRuta: number | null;
  nombreRuta: string | null;
  ordenRuta: number | null;
  /** Why its last visit was not done or not finished; missing on servers that predate it. */
  motivoReprogramacion?: string | null;
};

/** Statuses a technician sees: confirmed work and what they already closed. */
const ESTADOS_DEL_TECNICO = ["CONFIRMADO", "REALIZADO"];

/**
 * Plus what was rescheduled, while the office confirms it, so the technician sees it on its new day.
 * Other por confirmar services are calendar drafts nobody agreed to yet.
 */
function loVeElTecnico(s: ServicioResumen) {
  return ESTADOS_DEL_TECNICO.includes(s.status) || (s.status === "POR_CONFIRMAR" && Boolean(s.motivoReprogramacion));
}

export async function getServiciosDelMes(idTecnico: string, anio: number, mes: number, timeout?: number) {
  const { data } = await api.get<Envelope<ServicioResumen[]>>("/rutas/visitas", {
    params: { idTecnico, anio, mes, estado: "TODOS" },
    timeout,
  });
  return data.data.filter(loVeElTecnico);
}

/** Today's services of every technician, by idTecnico, in the order of the day. */
export async function getServiciosDeHoyPorTecnico() {
  const hoy = hoyKey();
  const [anio, mes] = hoy.split("-").map(Number);
  const { data } = await api.get<Envelope<(ServicioResumen & { idTecnico: number | null })[]>>("/rutas/visitas", {
    params: { anio, mes, estado: "TODOS" },
  });
  const porTecnico = new Map<number, ServicioResumen[]>();
  // The server already sorts by hour.
  for (const servicio of data.data) {
    if (!servicio.idTecnico || servicio.fechaServicio.slice(0, 10) !== hoy || !loVeElTecnico(servicio)) continue;
    porTecnico.set(servicio.idTecnico, [...(porTecnico.get(servicio.idTecnico) ?? []), servicio]);
  }
  return porTecnico;
}

export type Antiguedad = { fecha: string | null; dias: number; meses: number };

/** GET /rutas/servicios/:id/orden: the same sheet technicians get printed. */
export type OrdenServicio = {
  idServicioEquipo: number;
  tipoServicio: string;
  status: string;
  nombreTecnico: string | null;
  fechaServicio: string | null;
  hora: string | null;
  idContrato: number;
  tipoContrato: string | null;
  cliente: string;
  direccion: string | null;
  contacto: {
    nombre: string;
    correo: string | null;
    telefono: string | null;
    observacion: string | null;
  } | null;
  equipos: {
    nombreEquipo: string;
    noSerie: string;
    instalacion: Antiguedad | null;
    refacciones: {
      pieza: string;
      cantidad: number | null;
      ultimoCambio: Antiguedad | null;
      /** Checked in Status global; missing on servers that predate it. */
      visible?: boolean;
    }[];
  }[];
  insumos: { pieza: string; cantidad: number | null }[];
  observacionesAntes: string | null;
  observacionesDespues: string | null;
  motivoReprogramacion: string | null;
  /** EXTERNO contracts only: the sale this service is charged to; missing on servers that predate it. */
  venta?: {
    idVenta: number;
    status: string;
    fechaVenta: string | null;
    conceptos: {
      nombre: string;
      cantidad: number;
      precio: number;
      total: number;
    }[];
    subtotal: number;
    iva: number;
    total: number;
  } | null;
};

export async function getOrden(id: number | string) {
  const { data } = await api.get<Envelope<OrdenServicio>>(`/rutas/servicios/${id}/orden`);
  return data.data;
}

/** What GET /rutas/servicios/:id/detalle returns, only the fields the report view reads. */
type DetalleServicio = {
  tipo_servicio: string | null;
  /** UTC instant; null on services finished before it was recorded. */
  fechaFinalizacion: string | null;
  descripcion: string | null;
  observaciones_servicio: string | null;
  firmaCliente: string | null;
  nombreFirmaCliente: string | null;
  /** The endpoint nests the rows one level: [[row, row]]. */
  equipos: { idEquipoSerie: number; nombreEquipo: string | null; NoSerie: string | null }[][];
  insumosServ: { idRefaccion: number; cantidad: number | string | null; nombreRefaccion: string | null }[][];
  trabajo: {
    idEquipoSerie: number;
    nombreEquipo: string | null;
    noSerie: string | null;
    piezas: { pieza: string; cambio: boolean; cantidad: number | null; limpieza: boolean; verificacion: boolean }[];
  }[];
};

/** The report of a REALIZADO service as it was saved, read-only. */
export async function getReporte(id: number | string) {
  const { data } = await api.get<Envelope<DetalleServicio>>(`/rutas/servicios/${id}/detalle`);
  const d = data.data;

  // A unit can have several headers and a supply several rows; each is shown once.
  const equipos = new Map(
    (d.equipos[0] ?? []).map((e) => [
      e.idEquipoSerie,
      { idEquipoSerie: e.idEquipoSerie, nombre: e.nombreEquipo ?? "Equipo", serie: e.NoSerie ?? "" },
    ]),
  );
  const insumos = new Map<number, { idRefaccion: number; nombre: string; cantidad: number }>();
  for (const i of d.insumosServ[0] ?? []) {
    insumos.set(i.idRefaccion, {
      idRefaccion: i.idRefaccion,
      nombre: i.nombreRefaccion ?? `Refacción ${i.idRefaccion}`,
      cantidad: (insumos.get(i.idRefaccion)?.cantidad ?? 0) + Number(i.cantidad ?? 0),
    });
  }

  return {
    tipoServicio: d.tipo_servicio ?? "",
    terminadoEn: d.fechaFinalizacion,
    equipos: [...equipos.values()],
    trabajo: d.trabajo.map((e) => ({
      idEquipoSerie: e.idEquipoSerie,
      nombre: e.nombreEquipo ?? "Equipo",
      serie: e.noSerie ?? "",
      piezas: e.piezas.map(({ pieza, ...hecho }, i) => ({ clave: String(i), nombre: pieza, ...hecho })),
    })),
    insumos: [...insumos.values()],
    observacionesAntes: d.descripcion?.trim() ?? "",
    observaciones: d.observaciones_servicio?.trim() ?? "",
    firma: { nombre: d.nombreFirmaCliente?.trim() ?? "", imagen: d.firmaCliente },
  };
}

export type ReporteServicio = Awaited<ReturnType<typeof getReporte>>;

/** GET /rutas/servicios/:id/captura: what the report needs. */
export type CapturaServicio = {
  idServicioEquipo: number;
  tipoServicio: string;
  status: string;
  fechaServicio: string | null;
  cliente: string;
  /** Why it can't be reported from the app; null = it can (a REALIZADO one, to correct it). */
  bloqueo: string | null;
  proximaFecha: string;
  equipos: {
    idEquipoSerie: number;
    nombreEquipo: string;
    noSerie: string;
    /** Already marked installed. */
    instalado: boolean;
    /** Linked to this service by the office. */
    enServicio: boolean;
    refacciones: {
      idEquipoDetalleSerie: number;
      idRefaccion: number;
      refaccion: string;
      cantidadEquipo: number;
      /** Checked on the office's equipment status screen: the parts changed routinely. */
      visible?: boolean;
    }[];
  }[];
  /** Every part in the catalog; supplies are picked from here. */
  catalogo: { idRefaccion: number; refaccion: string }[];
  observacionesAntes: string;
  observaciones: string;
  /** What the report already holds; a REALIZADO service is corrected from here. */
  renglones: Renglon[];
  insumos: { idRefaccion: number; cantidad: number }[];
};

export async function getCaptura(id: number | string) {
  const { data } = await api.get<Envelope<CapturaServicio>>(`/rutas/servicios/${id}/captura`);
  return data.data;
}

export type Renglon = {
  idEquipoSerie: number;
  idEquipoDetalleSerie: number;
  idRefaccion: number;
  cambio: boolean;
  cantidad: number | null;
  limpieza: boolean;
  verificacion: boolean;
};

export type FinalizarPayload = {
  /** Installations only. */
  equiposInstalados?: number[];
  /** Parts put on a unit that didn't have them. */
  piezasInstaladas: {
    idEquipoSerie: number;
    idRefaccion: number;
    cantidad: number;
  }[];
  /** Parts taken off a unit (idEquipoDetalleSerie). */
  piezasRetiradas: number[];
  renglones: Renglon[];
  insumos: { idRefaccion: number; cantidad: number }[];
  observacionesAntes: string;
  observaciones: string;
  /** Closing an open service; a correction of a REALIZADO one sends neither. */
  proximo?: { fecha: string; hora: string };
  firma?: { nombre: string; imagen: string };
  /** UTC instant the technician finished, kept even if the report waits for signal; closing only. */
  finalizadoEn?: string;
};

export async function finalizarServicio(id: number | string, payload: FinalizarPayload) {
  // With weak signal a request can hang forever; giving up lets the report wait for a better moment.
  const { data } = await api.post(`/rutas/servicios/${id}/finalizar`, payload, {
    timeout: 60_000,
  });
  return data;
}

/** $1,234.50 */
export function pesos(n: number) {
  return `$${n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;
}

export type PlanDeCobro = {
  /** NUEVA_VENTA: the last sale was paid, a new one is created; AGREGAR: added to the existing one; NINGUNA: nothing is charged. */
  accion: "NUEVA_VENTA" | "AGREGAR" | "NINGUNA";
  /** The contract's last sale as it is now; null when it has none. */
  ventaActual: { idVenta: number; status: string; total: number } | null;
  /** The sale charged: null when it is created on close or nothing is charged. */
  idVenta: number | null;
  conceptos: {
    tipo: "SERVICIO" | "REFACCION";
    idRefaccion: number;
    nombre: string;
    cantidad: number;
    precio: number;
    total: number;
  }[];
  /** What this service adds, before VAT. */
  subtotal: number;
  /** The sale's total once the service is closed, VAT included. */
  totalVenta: number;
};

/** What closing the service with this report does to the contract's sale; null = not an EXTERNO contract. */
export async function getCobroDelReporte(id: number | string, payload: FinalizarPayload) {
  const { data } = await api.post<Envelope<PlanDeCobro | null>>(`/rutas/servicios/${id}/cobro`, payload, {
    timeout: 15_000,
  });
  return data.data;
}

/** The visit could not be done or finished: the same service goes to `fechaServicio` (AAAA-MM-DD) for the office to confirm. */
export async function reprogramarServicio(
  id: number | string,
  datos: {
    fechaServicio: string;
    motivo: string;
    /** What was done on a visit that did not finish; it stays on the service for the next visit. */
    avance?: Pick<FinalizarPayload, "renglones" | "insumos" | "observaciones">;
  },
) {
  const { data } = await api.put<Envelope<{ fechaServicio: string; status: string }>>(
    `/rutas/servicios/${id}/reprogramar`,
    datos,
  );
  return data.data;
}
