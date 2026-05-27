import { RefreshControl, StyleSheet, Text, View } from "react-native";
import {
  getInventarioTecnico,
  InventarioTecnicoItem,
  InventarioTecnicoResponse,
} from "@/services/inventario";
import { Screen, colors, spacing } from "@/design-system";
import { useCallback, useEffect, useState } from "react";
import { getTecnicoId } from "@/services/auth";
import { AxiosError } from "axios";


type ApiErrorResponse = {
  message?: string;
};
export default function InventoryScreen() {


  const [inventarioData, setInventarioData] =
    useState<InventarioTecnicoResponse | null>(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const inventario: InventarioTecnicoItem[] = inventarioData?.inventario ?? [];
  const totales = inventarioData?.totales;

  const loadInventario = useCallback(async () => {

    try {
    const tecnicoId = await getTecnicoId();
    if(!tecnicoId) {
      setInventarioData(null);
      setError("No encontramos el tecnico de la sesion. Inicia sesion de nuevo.");
      return;
    }
    const result = await getInventarioTecnico(tecnicoId);
    console.log("Inventario:", result);
    setInventarioData(result ?? null);
    } catch (err) {
      const axiosError = err as AxiosError<ApiErrorResponse>;
      setError(
        axiosError.response?.data?.message ??
          "No pudimos cargar tu inventario. Revisa la conexion."
      );
    }
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadInventario();
    } finally {
      setRefreshing(false);
    }
  }, [loadInventario]);

  useEffect(() => {
    loadInventario();
  }, [loadInventario]);
  

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <View style={styles.header}>
        <Text style={styles.kicker}>Inventario tecnico</Text>
        <Text style={styles.title}>Refacciones</Text>
        {inventarioData?.tecnico?.NombreCompleto ? (
          <Text style={styles.subtitle}>{inventarioData.tecnico.NombreCompleto}</Text>
        ) : null}
      </View>
        
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={styles.summary}>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryValue}>
            {totales?.totalRefacciones ?? inventario.length}
          </Text>
          <Text style={styles.summaryLabel}>Refacciones</Text>
        </View>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryValue}>{totales?.totalPiezasNuevas ?? 0}</Text>
          <Text style={styles.summaryLabel}>Nuevas</Text>
        </View>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryValue}>{totales?.totalPiezasUsadas ?? 0}</Text>
          <Text style={styles.summaryLabel}>Usadas</Text>
        </View>
      </View>

      <View style={styles.valueCard}>
        <View>
          <Text style={styles.valueLabel}>Valor estimado del inventario</Text>
          <Text style={styles.valueHint}>Calculado con el costo promedio actual</Text>
        </View>
        <Text style={styles.valueAmount}>
          {formatCurrency(totales?.valorEstimado ?? 0)}
        </Text>
      </View>

      <View style={styles.list}>
        <View style={styles.listHeader}>
          <Text style={styles.listHeaderText}>Pieza</Text>
          <Text style={[styles.listHeaderText, styles.qtyColumn]}>Stock</Text>
        </View>

        {inventario.length === 0 && !error ? (
          <View style={styles.emptyRow}>
            <Text style={styles.emptyTitle}>Sin refacciones asignadas</Text>
            <Text style={styles.emptyText}>
              Cuando se asignen piezas a este tecnico apareceran aqui.
            </Text>
          </View>
        ) : null}

        {inventario.map((item) => {
          const unidad = item.refaccion?.catalogo_unidades?.DesUnidad ?? "";
          return (
            <View
              key={`${item.InventarioTecnicoID}-${item.RefaccionID}`}
              style={styles.row}
            >
              <View style={styles.itemBody}>
                <Text style={styles.itemName}>
                  {item.refaccion?.NombreCorto ??
                    item.refaccion?.NombrePieza ??
                    "Refaccion"}
                </Text>
                <Text style={styles.itemCode}>
                  {item.refaccion?.Codigo ?? "Sin codigo"}
                </Text>
                {item.refaccion?.NombreCorto && item.refaccion?.NombrePieza ? (
                  <Text style={styles.itemDescription}>
                    {item.refaccion.NombrePieza}
                  </Text>
                ) : null}
              </View>
              <View style={styles.stock}>
                <Text style={styles.stockPrimary}>
                  {item.StockNuevo} {unidad}
                </Text>
                <Text style={styles.stockSecondary}>
                  {item.StockUsado} usadas
                </Text>
              </View>
            </View>
          );
        })}
      </View>
    </Screen>
  );
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    maximumFractionDigits: 0,
  }).format(value);
}

const styles = StyleSheet.create({
  header: {
    gap: spacing.xs,
  },
  kicker: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  title: {
    color: colors.text,
    fontSize: 30,
    fontWeight: "900",
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 15,
    fontWeight: "700",
  },
  error: {
    color: colors.dangerText,
    fontSize: 14,
    fontWeight: "700",
  },
  summary: {
    flexDirection: "row",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.surface,
    overflow: "hidden",
  },
  summaryItem: {
    flex: 1,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    borderRightWidth: 1,
    borderRightColor: colors.border,
  },
  summaryValue: {
    color: colors.text,
    fontSize: 20,
    fontWeight: "900",
    textAlign: "center",
  },
  summaryLabel: {
    marginTop: 2,
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "700",
    textAlign: "center",
    textTransform: "uppercase",
  },
  valueCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  valueLabel: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "900",
  },
  valueHint: {
    marginTop: 2,
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "700",
  },
  valueAmount: {
    color: colors.primary,
    fontSize: 20,
    fontWeight: "900",
    textAlign: "right",
  },
  list: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  listHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: spacing.sm,
  },
  listHeaderText: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  qtyColumn: {
    width: 92,
    textAlign: "right",
  },
  row: {
    flexDirection: "row",
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  itemBody: {
    flex: 1,
    minWidth: 0,
  },
  itemName: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "900",
    lineHeight: 20,
  },
  itemCode: {
    marginTop: 3,
    color: colors.primary,
    fontSize: 12,
    fontWeight: "800",
  },
  itemDescription: {
    marginTop: 4,
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
  },
  stock: {
    width: 92,
    alignItems: "flex-end",
    justifyContent: "center",
  },
  stockPrimary: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "900",
    textAlign: "right",
  },
  stockSecondary: {
    marginTop: 3,
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "700",
    textAlign: "right",
  },
  emptyRow: {
    paddingVertical: spacing.xl,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "900",
    textAlign: "center",
  },
  emptyText: {
    marginTop: spacing.xs,
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
});
