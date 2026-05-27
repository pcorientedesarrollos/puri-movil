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
  const selectedCount = useMemo(
    () => Object.values(selection).filter((item) => item.selected).length,
    [selection]
  );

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

    if (selectedCount === 0) {
      Alert.alert(
        "Sin refacciones seleccionadas",
        "Todavia no seleccionaste refacciones del inventario. Puedes continuar al reporte preliminar de todos modos.",
        [
          { text: "Revisar", style: "cancel" },
          {
            text: "Continuar",
            onPress: () => router.push(`/servicio/${id}/reporte`),
          },
        ]
      );
      return;
    }

    router.push(`/servicio/${id}/reporte`);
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
});
