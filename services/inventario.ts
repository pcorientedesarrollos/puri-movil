import api from './api';

export type PiezaInventario = {
  id: number;
  idRefaccion: number;
  pieza: string;
  cantidad: number;
  unidad: string | null;
  clasificacion: string;
};

export async function getMiInventario() {
  const { data } = await api.get<PiezaInventario[]>('/inventario_tecnico_actual/mio');
  return data;
}
