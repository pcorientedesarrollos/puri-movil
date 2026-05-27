import api from './api';

type ApiResponse<T> = { data?: T } | T;

export type InventarioTecnicoItem = {
  InventarioTecnicoID: number;
  TecnicoID: number;
  RefaccionID: number;
  StockNuevo: number;
  StockUsado: number;
  FechaUltimoMov?: string | null;
  IsActive: number;
  refaccion?: {
    RefaccionID: number;
    NombrePieza?: string | null;
    NombreCorto?: string | null;
    Codigo?: string | null;
    CostoPromedio?: number | null;
    catalogo_unidades?: {
      DesUnidad?: string | null;
    } | null;
  } | null;
};

export type InventarioTecnicoResponse = {
  tecnico: {
    TecnicoID: number;
    Codigo?: string | null;
    NombreCompleto?: string | null;
  };
  totales: {
    totalRefacciones: number;
    totalPiezasNuevas: number;
    totalPiezasUsadas: number;
    valorEstimado: number;
  };
  inventario: InventarioTecnicoItem[];
};

function unwrap<T>(payload: ApiResponse<T>): T | undefined {
  if (payload && typeof payload === 'object' && 'data' in (payload as object)) {
    return (payload as { data?: T }).data;
  }
  return payload as T;
}

export async function getInventarioTecnico(tecnicoId: string) {
  const { data } = await api.get<ApiResponse<InventarioTecnicoResponse>>(
    `/inventario-tecnico/tecnico/${tecnicoId}`
  );
  console.log('Inventario data', data);
  const result = unwrap(data);
  return result;
}
