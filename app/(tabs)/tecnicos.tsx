import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { ActivityIndicator, Button, Card, Text, useTheme } from "react-native-paper";

import { elegirTecnico, getTecnicosParaAdmin, TecnicoResumen } from "@/services/auth";

/** Admin home: one card per technician; opening one shows that technician's services. */
export default function TecnicosScreen() {
  const { colors } = useTheme();
  const [tecnicos, setTecnicos] = useState<TecnicoResumen[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recargando, setRecargando] = useState(false);

  const cargar = useCallback(
    () =>
      getTecnicosParaAdmin()
        .then((data) => {
          setTecnicos(data);
          setError(null);
        })
        .catch(() => setError("No se pudieron cargar los técnicos.")),
    []
  );

  useFocusEffect(
    useCallback(() => {
      cargar();
    }, [cargar])
  );

  function recargar() {
    setRecargando(true);
    cargar().finally(() => setRecargando(false));
  }

  async function abrir(tecnico: TecnicoResumen) {
    await elegirTecnico(tecnico);
    router.navigate("/servicios");
  }

  if (tecnicos === null && !error) {
    return (
      <View style={styles.centro}>
        <ActivityIndicator />
      </View>
    );
  }

  if (tecnicos === null) {
    return (
      <View style={styles.centro}>
        <Text style={{ color: colors.onSurfaceVariant }} variant="bodyLarge">
          {error}
        </Text>
        <Button mode="contained-tonal" onPress={recargar} style={styles.reintentar}>
          Reintentar
        </Button>
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.contenido}
      refreshControl={<RefreshControl onRefresh={recargar} refreshing={recargando} />}
      style={{ backgroundColor: colors.background }}
    >
      <View style={styles.rejilla}>
        {tecnicos.map((tecnico) => (
          <Card
            key={tecnico.idTecnico}
            mode="elevated"
            onPress={() => abrir(tecnico)}
            style={styles.tarjeta}
          >
            <Card.Content style={styles.contenidoTarjeta}>
              <MaterialCommunityIcons color={colors.primary} name="account-circle" size={44} />
              <Text numberOfLines={2} style={styles.nombre} variant="titleMedium">
                {tecnico.nombreTecnico}
              </Text>
              <Text style={{ color: colors.onSurfaceVariant }} variant="bodySmall">
                Ver servicios
              </Text>
            </Card.Content>
          </Card>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  centro: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  reintentar: { marginTop: 16 },
  contenido: { padding: 16, paddingBottom: 32 },
  rejilla: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  tarjeta: { flexBasis: "47%", flexGrow: 1 },
  contenidoTarjeta: { alignItems: "center", gap: 6, paddingVertical: 8 },
  nombre: { textAlign: "center" },
});
