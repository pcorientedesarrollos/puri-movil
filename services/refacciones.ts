import api from './api';

// ── Tipos de respuesta del backend ──

export type RefaccionSugerida = {
  EquipoID: number;
  NumeroSerie?: string;
  RefaccionID: number;
  NombrePieza: string;
  Codigo?: string;
  Cantidad: number;
  PeriodoCambioMeses: number;
  MantenimientosParaCambio: number;
};

export type ProximoMantenimientoResponse = {
  ContratoID: number;
  PeriodoContrato: number;
  NumeroMantenimiento: number;
  FechaProximoMantenimiento?: string;
  DiasParaProximo?: number;
  RefaccionesACambiar: RefaccionSugerida[];
};

type ApiResponse<T> = { data?: T } | T;

function unwrap<T>(payload: ApiResponse<T>): T | undefined {
  if (payload && typeof payload === 'object' && 'data' in (payload as object)) {
    return (payload as { data?: T }).data;
  }
  return payload as T;
}

/** Obtener refacciones sugeridas para el próximo mantenimiento del contrato */
export async function getRefaccionesProximoMantenimiento(contratoId: number) {
  const { data } = await api.get<ApiResponse<ProximoMantenimientoResponse>>(
    `/Srefaccion-periodo-cambio/proximo-mantenimiento/${contratoId}`
  );
  return unwrap(data);
}

// ── Payload para agregar refacción usada en el servicio ──

export type AgregarRefaccionServicioPayload = {
  ServicioEquipoID?: number;
  RefaccionID: number;
  RefaccionNuevaID?: number;
  CantidadTecnico: number;
  Cambio?: number;
};

/** Registrar refacción usada en el servicio */
export async function agregarRefaccionServicio(
  servicioId: number | string,
  payload: AgregarRefaccionServicioPayload
) {
  const { data } = await api.post(`/servicios/${servicioId}/refacciones`, payload);
  return data;
}
