import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { Button, Card, Screen, colors, radius, spacing } from "@/design-system";
import { getTecnicoId } from "@/services/auth";
import {
  getInventarioTecnico,
  InventarioTecnicoItem,
  InventarioTecnicoResponse,
} from "@/services/inventario";
import { getServicio, ServicioDetalle } from "@/services/servicios";
import {
  getRefaccionesProximoMantenimiento,
  ProximoMantenimientoResponse,
  RefaccionSugerida,
} from "@/services/refacciones";

type RefaccionSelection = {
  selected: boolean;
  quantity: number;
};

type SelectionState = Record<string, RefaccionSelection>;

export default function RefaccionesServicioScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [servicio, setServicio] = useState<ServicioDetalle | null>(null);
  const [inventarioData, setInventarioData] =
    useState<InventarioTecnicoResponse | null>(null);
  const [selection, setSelection] = useState<SelectionState>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // ── Sugerencias de periodo de cambio ──
  const [sugerencias, setSugerencias] = useState<RefaccionSugerida[]>([]);
  const [sugerenciaSelection, setSugerenciaSelection] = useState<
    Record<string, RefaccionSelection>
  >({});
  const [sugerenciaData, setSugerenciaData] =
    useState<ProximoMantenimientoResponse | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function cargarDatos() {
      try {
        setError("");

        if (!id) {
          setError("No encontramos el servicio.");
          return;
        }

        const tecnicoId = await getTecnicoId();

        if (!tecnicoId) {
          setError("No encontramos el tecnico de la sesion.");
          return;
        }

        const [servicioResult, inventarioResult] = await Promise.all([
          getServicio(id as string),
          getInventarioTecnico(tecnicoId),
        ]);

        if (isMounted) {
          setServicio(servicioResult);
          setInventarioData(inventarioResult ?? null);
          setSelection(buildInitialSelection(inventarioResult?.inventario ?? []));
        }

        // Cargar sugerencias de periodo de cambio (si el servicio tiene contrato)
        const contratoId =
          (servicioResult as any).ContratoID ??
          (servicioResult.Contrato as any)?.ContratoID;
        if (contratoId) {
          try {
            const sugerenciasData =
              await getRefaccionesProximoMantenimiento(contratoId);
            if (isMounted && sugerenciasData) {
              setSugerenciaData(sugerenciasData);
              const items = sugerenciasData.RefaccionesACambiar || [];
              setSugerencias(items);
              const init: Record<string, RefaccionSelection> = {};
              items.forEach((r) => {
                init[`sug-${r.RefaccionID}`] = {
                  selected: false,
                  quantity: r.Cantidad,
                };
              });
              setSugerenciaSelection(init);
            }
          } catch {
            // Si falla el endpoint, simplemente no mostramos sugerencias
          }
        }
      } catch {
        if (isMounted) {
          setError("No pudimos cargar el inventario del tecnico.");
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    cargarDatos();

    return () => {
      isMounted = false;
    };
  }, [id]);

  const inventario = inventarioData?.inventario ?? [];
  const selectedCount = useMemo(() => {
    const invCount = Object.values(selection).filter(
      (item) => item.selected
    ).length;
    const sugCount = Object.values(sugerenciaSelection).filter(
      (item) => item.selected
    ).length;
    return invCount + sugCount;
  }, [selection, sugerenciaSelection]);

  function toggleRefaccion(item: InventarioTecnicoItem) {
    const key = getInventoryKey(item);
    const stock = getStockDisponible(item);

    if (stock <= 0) return;

    setSelection((current) => {
      const selectedItem = current[key] ?? { selected: false, quantity: 1 };
      const nextSelected = !selectedItem.selected;

      return {
        ...current,
        [key]: {
          selected: nextSelected,
          quantity: nextSelected
            ? clampQuantity(selectedItem.quantity, stock)
            : selectedItem.quantity,
        },
      };
    });
  }

  function changeQuantity(item: InventarioTecnicoItem, delta: number) {
    const key = getInventoryKey(item);
    const stock = getStockDisponible(item);

    if (stock <= 0) return;

    setSelection((current) => {
      const selectedItem = current[key] ?? { selected: true, quantity: 1 };

      return {
        ...current,
        [key]: {
          selected: true,
          quantity: clampQuantity(selectedItem.quantity + delta, stock),
        },
      };
    });
  }

  function continuarReporte() {
    if (!id) return;

    // Combinar selecciones de inventario + sugerencias
    const seleccionadas: {
      RefaccionID: number;
      Cantidad: number;
      NombrePieza?: string;
    }[] = [];

    // Del inventario
    Object.entries(selection).forEach(([key, sel]) => {
      if (sel.selected && sel.quantity > 0) {
        const item = inventario.find(
          (i) => String(i.InventarioTecnicoID) === key
        );
        if (item?.RefaccionID) {
          seleccionadas.push({
            RefaccionID: item.RefaccionID,
            Cantidad: sel.quantity,
            NombrePieza:
              item.refaccion?.NombreCorto ||
              item.refaccion?.NombrePieza ||
              undefined,
          });
        }
      }
    });

    // De sugerencias
    Object.entries(sugerenciaSelection).forEach(([key, sel]) => {
      if (sel.selected && sel.quantity > 0) {
        const refId = parseInt(key.replace("sug-", ""), 10);
        const sugerencia = sugerencias.find((s) => s.RefaccionID === refId);
        seleccionadas.push({
          RefaccionID: refId,
          Cantidad: sel.quantity,
          NombrePieza: sugerencia?.NombrePieza,
        });
      }
    });

    if (seleccionadas.length === 0) {
      Alert.alert(
        "Sin refacciones seleccionadas",
        "Todavia no seleccionaste refacciones. Puedes continuar al reporte preliminar de todos modos.",
        [
          { text: "Revisar", style: "cancel" },
          {
            text: "Continuar",
            onPress: () =>
              router.push(`/servicio/${id}/reporte`),
          },
        ]
      );
      return;
    }

    const refaccionesParam = encodeURIComponent(
      JSON.stringify(seleccionadas)
    );
    router.push(`/servicio/${id}/reporte?refacciones=${refaccionesParam}`);
  }

  // ── Sugerencias handlers ──
  function toggleSugerencia(item: RefaccionSugerida) {
    const key = `sug-${item.RefaccionID}`;
    setSugerenciaSelection((current) => {
      const sel = current[key] ?? { selected: false, quantity: item.Cantidad };
      return { ...current, [key]: { ...sel, selected: !sel.selected } };
    });
  }

  function changeSugerenciaQuantity(item: RefaccionSugerida, delta: number) {
    const key = `sug-${item.RefaccionID}`;
    setSugerenciaSelection((current) => {
      const sel = current[key] ?? { selected: true, quantity: item.Cantidad };
      const nuevaCantidad = Math.max(1, sel.quantity + delta);
      return { ...current, [key]: { selected: true, quantity: nuevaCantidad } };
    });
  }

  if (loading) {
    return (
      <Screen scroll={false}>
        <View style={styles.centerState}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.stateText}>Cargando inventario...</Text>
        </View>
      </Screen>
    );
  }

  if (error) {
    return (
      <Screen scroll={false}>
        <View style={styles.centerState}>
          <Text style={styles.errorTitle}>Inventario no disponible</Text>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={styles.kicker}>Finalizar servicio</Text>
        <Text style={styles.title}>Refacciones usadas</Text>
        <Text style={styles.subtitle}>
          Servicio #{servicio?.ServicioID ?? id} · Inventario de{" "}
          {inventarioData?.tecnico?.NombreCompleto ?? "tecnico"} ·{" "}
          {selectedCount} seleccionadas
        </Text>
      </View>

      {sugerencias.length > 0 && (
        <Card style={styles.sugerenciasCard}>
          <View style={styles.sugerenciasHeader}>
            <Ionicons name="bulb" size={18} color={colors.warningText} />
            <Text style={styles.sugerenciasTitle}>
              Sugerencias de cambio
            </Text>
          </View>
          {sugerenciaData && (
            <Text style={styles.sugerenciasSubtitle}>
              Mantenimiento #{sugerenciaData.NumeroMantenimiento} ·{" "}
              {sugerenciaData.PeriodoContrato} meses
            </Text>
          )}

          <View style={styles.listHeader}>
            <Text style={styles.listHeaderText}>Refaccion</Text>
            <Text style={[styles.listHeaderText, styles.stockHeader]}>
              Cant.
            </Text>
          </View>

          {sugerencias.map((item) => (
            <SugerenciaRow
              key={`sug-${item.RefaccionID}`}
              item={item}
              selection={
                sugerenciaSelection[`sug-${item.RefaccionID}`]
              }
              onToggle={toggleSugerencia}
              onQuantityChange={changeSugerenciaQuantity}
            />
          ))}
        </Card>
      )}

      {inventario.length === 0 ? (
        <Card style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>Sin refacciones disponibles</Text>
          <Text style={styles.emptyText}>
            El tecnico no tiene refacciones activas en su inventario.
          </Text>
        </Card>
      ) : (
        <Card style={styles.listCard}>
          <View style={styles.listHeader}>
            <Text style={styles.listHeaderText}>Refaccion</Text>
            <Text style={[styles.listHeaderText, styles.stockHeader]}>
              Usadas
            </Text>
          </View>

          {inventario.map((item) => (
            <InventarioRefaccionRow
              key={getInventoryKey(item)}
              item={item}
              selection={selection[getInventoryKey(item)]}
              onToggle={toggleRefaccion}
              onQuantityChange={changeQuantity}
            />
          ))}
        </Card>
      )}

      <View style={styles.footer}>
        <Button label="Continuar al reporte" onPress={continuarReporte} />
      </View>
    </Screen>
  );
}

function InventarioRefaccionRow({
  item,
  selection,
  onToggle,
  onQuantityChange,
}: {
  item: InventarioTecnicoItem;
  selection?: RefaccionSelection;
  onToggle: (item: InventarioTecnicoItem) => void;
  onQuantityChange: (item: InventarioTecnicoItem, delta: number) => void;
}) {
  const stock = getStockDisponible(item);
  const isSelected = Boolean(selection?.selected);
  const quantity = selection?.quantity ?? 1;
  const unidad = item.refaccion?.catalogo_unidades?.DesUnidad ?? "";

  return (
    <View style={[styles.refaccionRow, stock <= 0 && styles.disabledRow]}>
      <Pressable onPress={() => onToggle(item)} style={styles.refaccionMain}>
        <View style={[styles.checkBox, isSelected && styles.checkBoxSelected]}>
          {isSelected ? (
            <Ionicons name="checkmark" size={15} color={colors.white} />
          ) : null}
        </View>
        <View style={styles.refaccionTextWrap}>
          <Text style={styles.refaccionName}>
            {item.refaccion?.NombreCorto ||
              item.refaccion?.NombrePieza ||
              "Refaccion"}
          </Text>
          <Text style={styles.refaccionMeta}>
            {item.refaccion?.Codigo ?? "Sin codigo"} · Stock: {stock} {unidad}
          </Text>
        </View>
      </Pressable>

      <View style={styles.quantityControls}>
        <QuantityButton
          icon="remove"
          disabled={!isSelected}
          onPress={() => onQuantityChange(item, -1)}
        />
        <Text style={styles.quantityText}>{quantity}</Text>
        <QuantityButton
          icon="add"
          disabled={!isSelected || quantity >= stock}
          onPress={() => onQuantityChange(item, 1)}
        />
      </View>
    </View>
  );
}

function QuantityButton({
  icon,
  disabled,
  onPress,
}: {
  icon: "add" | "remove";
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      style={[styles.quantityButton, disabled && styles.quantityButtonDisabled]}
    >
      <Ionicons
        name={icon}
        size={16}
        color={disabled ? colors.textMuted : colors.primary}
      />
    </Pressable>
  );
}

function SugerenciaRow({
  item,
  selection,
  onToggle,
  onQuantityChange,
}: {
  item: RefaccionSugerida;
  selection?: RefaccionSelection;
  onToggle: (item: RefaccionSugerida) => void;
  onQuantityChange: (item: RefaccionSugerida, delta: number) => void;
}) {
  const isSelected = Boolean(selection?.selected);
  const quantity = selection?.quantity ?? item.Cantidad;

  return (
    <View style={styles.sugerenciaRow}>
      <Pressable onPress={() => onToggle(item)} style={styles.refaccionMain}>
        <View
          style={[styles.checkBox, isSelected && styles.checkBoxSelected]}
        >
          {isSelected ? (
            <Ionicons name="checkmark" size={15} color={colors.white} />
          ) : null}
        </View>
        <View style={styles.refaccionTextWrap}>
          <Text style={styles.refaccionName}>
            {item.NombrePieza || "Refaccion"}
          </Text>
          <Text style={styles.refaccionMeta}>
            {item.Codigo ?? `Ref ${item.RefaccionID}`} · Cada{" "}
            {item.PeriodoCambioMeses} meses · Eq #{item.EquipoID}
          </Text>
        </View>
      </Pressable>

      <View style={styles.quantityControls}>
        <QuantityButton
          icon="remove"
          disabled={!isSelected}
          onPress={() => onQuantityChange(item, -1)}
        />
        <Text style={styles.quantityText}>{quantity}</Text>
        <QuantityButton
          icon="add"
          disabled={!isSelected}
          onPress={() => onQuantityChange(item, 1)}
        />
      </View>
    </View>
  );
}

function buildInitialSelection(inventario: InventarioTecnicoItem[]) {
  return inventario.reduce<SelectionState>((acc, item) => {
    acc[getInventoryKey(item)] = {
      selected: false,
      quantity: getStockDisponible(item) > 0 ? 1 : 0,
    };

    return acc;
  }, {});
}

function getInventoryKey(item: InventarioTecnicoItem) {
  return String(item.InventarioTecnicoID);
}

function getStockDisponible(item: InventarioTecnicoItem) {
  return item.StockNuevo + item.StockUsado;
}

function clampQuantity(quantity: number, stock: number) {
  return Math.min(Math.max(1, quantity), stock);
}

const styles = StyleSheet.create({
  centerState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
  },
  stateText: {
    color: colors.textMuted,
    fontSize: 15,
    fontWeight: "700",
  },
  errorTitle: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "900",
    textAlign: "center",
  },
  errorText: {
    color: colors.dangerText,
    fontSize: 15,
    fontWeight: "700",
    lineHeight: 22,
    textAlign: "center",
  },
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
    lineHeight: 36,
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 14,
    fontWeight: "800",
    lineHeight: 20,
  },
  emptyCard: {
    gap: spacing.sm,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "900",
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 20,
  },
  listCard: {
    gap: 0,
  },
  listHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingBottom: spacing.sm,
  },
  listHeaderText: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  stockHeader: {
    width: 104,
    textAlign: "right",
  },
  refaccionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  disabledRow: {
    opacity: 0.5,
  },
  refaccionMain: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  checkBox: {
    alignItems: "center",
    justifyContent: "center",
    width: 24,
    height: 24,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: radius.sm,
    backgroundColor: colors.white,
  },
  checkBoxSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  refaccionTextWrap: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  refaccionName: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "900",
    lineHeight: 20,
  },
  refaccionMeta: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 17,
  },
  quantityControls: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    width: 104,
  },
  quantityButton: {
    alignItems: "center",
    justifyContent: "center",
    width: 28,
    height: 28,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceMuted,
  },
  quantityButtonDisabled: {
    opacity: 0.45,
  },
  quantityText: {
    minWidth: 24,
    color: colors.text,
    fontSize: 15,
    fontWeight: "900",
    textAlign: "center",
  },
  footer: {
    paddingBottom: spacing.md,
  },
  // ── Sugerencias ──
  sugerenciasCard: {
    gap: 0,
  },
  sugerenciasHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingBottom: spacing.xs,
  },
  sugerenciasTitle: {
    color: colors.warningText,
    fontSize: 16,
    fontWeight: "900",
  },
  sugerenciasSubtitle: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "700",
    paddingBottom: spacing.md,
  },
  sugerenciaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});
