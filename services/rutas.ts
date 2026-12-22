import api from './api';

export type ParadaRuta = {
  idServicioEquipo: number;
  orden: number;
  hora: string | null;
  status: string;
  tipoServicio: string;
  cliente: string;
  sucursal: string | null;
  direccion: string | null;
  latitud: number | null;
  longitud: number | null;
};

export type RutaTecnico = {
  idRuta: number;
  fecha: string;
  km: number;
  servicios: ParadaRuta[];
};

/** An admin passes the technician being viewed; the server ignores it for anyone else. */
export async function getMisRutas(idTecnico?: string | null) {
  const { data } = await api.get<RutaTecnico[]>('/rutas/mias', { params: idTecnico ? { idTecnico } : undefined });
  return data;
}

export function estaRealizada(parada: ParadaRuta) {
  return parada.status === 'REALIZADO';
}

export function tieneCoordenadas(parada: ParadaRuta) {
  return parada.latitud !== null && parada.longitud !== null;
}

function ubicacionDe(parada: ParadaRuta) {
  if (tieneCoordenadas(parada)) return `${parada.latitud},${parada.longitud}`;
  return parada.direccion?.trim() || null;
}

// Google Maps URLs accept an origin, up to 9 waypoints and the destination.
const MAX_PARADAS_GOOGLE = 11;

/**
 * Directions link for the route itself: it starts at the first stop, not at the
 * technician's location, so Maps shows the time from stop to stop without the
 * trip from the office to the first client.
 */
export function enlaceGoogleMaps(ruta: RutaTecnico) {
  const ubicaciones = ruta.servicios
    .map(ubicacionDe)
    .filter((ubicacion): ubicacion is string => ubicacion !== null);

  const tramo = ubicaciones.slice(0, MAX_PARADAS_GOOGLE);
  if (tramo.length === 0) return { url: null, fueraDelEnlace: 0 };

  const params = [`api=1`, `travelmode=driving`, `destination=${encodeURIComponent(tramo[tramo.length - 1])}`];
  if (tramo.length > 1) {
    params.push(`origin=${encodeURIComponent(tramo[0])}`);
    const intermedias = tramo.slice(1, -1);
    if (intermedias.length > 0) params.push(`waypoints=${encodeURIComponent(intermedias.join('|'))}`);
  }

  return {
    url: `https://www.google.com/maps/dir/?${params.join('&')}`,
    fueraDelEnlace: ubicaciones.length - tramo.length,
  };
}

const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

/** "2026-12-20", from the phone's local date. */
export function fechaKey(fecha: Date) {
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${fecha.getFullYear()}-${mes}-${dia}`;
}

export function hoyKey() {
  return fechaKey(new Date());
}

/** "jueves 11 de diciembre" */
export function fechaLarga(fecha: string) {
  const [anio, mes, dia] = fecha.split('-').map(Number);
  const date = new Date(anio, mes - 1, dia);
  return `${DIAS[date.getDay()]} ${dia} de ${MESES[mes - 1]}`;
}

/** "jueves 11 de junio de 2027" */
export function fechaLargaConAnio(fecha: string) {
  return `${fechaLarga(fecha)} de ${fecha.slice(0, 4)}`;
}

/** "diciembre" */
export function nombreMes(mes: number) {
  return MESES[mes - 1];
}

/** "11 de diciembre" */
export function fechaCorta(fecha: string) {
  const [, mes, dia] = fecha.split('-').map(Number);
  return `${dia} de ${MESES[mes - 1]}`;
}

const TIPOS: Record<string, string> = {
  INSTALACION: 'Instalación',
  MANTENIMIENTO: 'Mantenimiento',
  REPORTE_FALLA: 'Reporte de falla',
};

export function tipoServicioTexto(tipo: string) {
  const clave = tipo?.trim().toUpperCase() ?? '';
  if (TIPOS[clave]) return TIPOS[clave];
  const texto = clave.replace(/_/g, ' ').toLowerCase();
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

export function resumenRuta(ruta: RutaTecnico) {
  const total = ruta.servicios.length;
  const partes = [`${total} ${total === 1 ? 'servicio' : 'servicios'}`];
  if (ruta.km > 0) partes.push(`${Math.round(ruta.km)} km`);
  return partes.join(' · ');
}
