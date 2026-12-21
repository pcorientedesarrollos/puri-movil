/** Service statuses with the same colors as the ERP calendar. */
export const ESTADOS: Record<string, { nombre: string; color: string; fondo: string }> = {
  CONFIRMADO: { nombre: "Confirmado", color: "#248a3d", fondo: "#e6f5ea" },
  REALIZADO: { nombre: "Realizado", color: "#3d5a78", fondo: "#eaeff5" },
  /** Only rescheduled services reach the technician in this status. */
  POR_CONFIRMAR: { nombre: "Por confirmar", color: "#8A5A00", fondo: "#FFF0D6" },
};

const OTRO = { color: "#73777F", fondo: "#eceef4" };

export function estadoDe(status: string) {
  return ESTADOS[status] ?? { nombre: status, ...OTRO };
}
