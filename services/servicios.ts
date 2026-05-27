import api from './api';

export type ServicioEstatus =
  | 'POR_CONFIRMAR'
  | 'PENDIENTE'
  | 'CONFIRMADO'
  | 'EN_PROCESO'
  | 'REALIZADO'
  | 'CANCELADO';

export type ServicioResumen = {
  ServicioID: number;
  TipoServicio: string;
  FechaProgramada: string;
  HoraProgramada: string | null;
  Estatus: ServicioEstatus | string;
  Cliente?: {
    NombreComercio?: string | null;
  } | null;
  Sucursal?: {
    NombreSucursal?: string | null;
    Direccion?: string | null;
    Latitud?: number | string | null;
    Longitud?: number | string | null;
  } | null;
  Contrato?: {
    NumeroContrato?: string | null;
  } | null;
  TotalEquipos?: number;
};

export type EquipoServicio = {
  EquipoServicioID?: number;
  EquipoID?: number;
  NumeroSerie?: string | null;
  Modelo?: string | null;
  Descripcion?: string | null;
  Estado?: string | null;
};

export type ServicioDetalle = ServicioResumen & {
  Notas?: string | null;
  OrigenInventario?: string | null;
  Cliente?: {
    ClienteID?: number;
    NombreComercio?: string | null;
    Telefono?: string | null;
    Contacto?: string | null;
  } | null;
  Sucursal?: {
    SucursalID?: number;
    NombreSucursal?: string | null;
    Direccion?: string | null;
    Telefono?: string | null;
    Latitud?: number | string | null;
    Longitud?: number | string | null;
  } | null;
  Tecnico?: {
    TecnicoID?: number;
    Nombre?: string | null;
    Codigo?: string | null;
    Telefono?: string | null;
  } | null;
  Equipos?: EquipoServicio[];
};

type ApiResponse<T> = { data?: T } | T;

function unwrap<T>(payload: ApiResponse<T>): T | undefined {
  if (payload && typeof payload === 'object' && 'data' in (payload as object)) {
    return (payload as { data?: T }).data;
  }
  return payload as T;
}

export async function getServiciosByTecnico(tecnicoId: string) {
  const { data } = await api.get<ApiResponse<ServicioResumen[]>>('/servicios', {
    params: { tecnicoId },
  });
  const result = unwrap(data);
  console.log('Servicios data', data);
  console.log('Servicios response', result);
  return Array.isArray(result) ? result : [];
}

export async function getServicio(id: number | string) {
  const { data } = await api.get<ApiResponse<ServicioDetalle>>(`/servicios/${id}`);
  return unwrap(data) as ServicioDetalle;
}

export type CambiarEstatusPayload = {
  Estatus: ServicioEstatus;
};

export async function cambiarEstatus(
  id: number | string,
  payload: CambiarEstatusPayload
) {
  const { data } = await api.patch(`/servicios/${id}/estatus`, payload);
  return data;
}

export type FirmaServicioPayload = {
  NombreFirmante: string;
  FirmaData: string;
};

export type FinalizarServicioPayload = {
  ObservacionesDespues?: string;
  ProximoServicioMeses?: number;
  FirmaCliente?: FirmaServicioPayload;
  FirmaTecnico?: FirmaServicioPayload;
};

export async function finalizarServicio(
  id: number | string,
  payload: FinalizarServicioPayload
) {
  const { data } = await api.post(`/servicios/${id}/finalizar`, payload);
  return data;
}
