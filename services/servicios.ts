import api from './api';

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
};

/** Statuses a technician sees: confirmed work and what they already closed. */
const ESTADOS_DEL_TECNICO = ['CONFIRMADO', 'REALIZADO'];

export async function getServiciosDelMes(idTecnico: string, anio: number, mes: number) {
  const { data } = await api.get<Envelope<ServicioResumen[]>>('/rutas/visitas', {
    params: { idTecnico, anio, mes, estado: 'TODOS' },
  });
  return data.data.filter((s) => ESTADOS_DEL_TECNICO.includes(s.status));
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
};

export async function getOrden(id: number | string) {
  const { data } = await api.get<Envelope<OrdenServicio>>(`/rutas/servicios/${id}/orden`);
  return data.data;
}

/** GET /rutas/servicios/:id/captura: what the report needs. */
export type CapturaServicio = {
  idServicioEquipo: number;
  tipoServicio: string;
  status: string;
  fechaServicio: string | null;
  cliente: string;
  /** Why it can't be closed from the app; null = it can. */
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
  piezasInstaladas: { idEquipoSerie: number; idRefaccion: number; cantidad: number }[];
  /** Parts taken off a unit (idEquipoDetalleSerie). */
  piezasRetiradas: number[];
  renglones: Renglon[];
  insumos: { idRefaccion: number; cantidad: number }[];
  observacionesAntes: string;
  observaciones: string;
  proximo: { fecha: string; hora: string };
  firma: { nombre: string; imagen: string };
};

export async function finalizarServicio(id: number | string, payload: FinalizarPayload) {
  // With weak signal a request can hang forever; giving up lets the report wait for a better moment.
  const { data } = await api.post(`/rutas/servicios/${id}/finalizar`, payload, { timeout: 60_000 });
  return data;
}
