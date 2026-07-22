import { router } from "expo-router";
import { AxiosError } from "axios";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, Text } from "react-native";

import { Button, Card, Screen, TextField, colors, spacing } from "@/design-system";
import {
  authenticateWithBiometrics,
  canUseBiometrics,
  getBiometricLabel,
  hasStoredSession,
  login,
  refreshSessionToken,
} from "@/services/auth";

type ApiErrorResponse = {
  message?: string;
  error?: string | boolean;
};

export default function LoginScreen() {
  const [usuario, setUsuario] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricLabel, setBiometricLabel] = useState("Entrar con biometria");
  const [isBiometricLoading, setIsBiometricLoading] = useState(false);

  useEffect(() => {
    let isMounted = true;

    async function checkBiometrics() {
      try {
        const [hasSession, canUse] = await Promise.all([
          hasStoredSession(),
          canUseBiometrics(),
        ]);

        if (!isMounted) return;

        setBiometricAvailable(hasSession && canUse);

        if (hasSession && canUse) {
          setBiometricLabel(await getBiometricLabel());
        }
      } catch {
        if (isMounted) {
          setBiometricAvailable(false);
        }
      }
    }

    checkBiometrics();

    return () => {
      isMounted = false;
    };
  }, []);

  async function handleLogin() {
    const cleanUsuario = usuario.trim();

    if (!cleanUsuario || !password) {
      setError("Ingresa usuario y contrasena.");
      return;
    }

    setIsSubmitting(true);
    setError("");

    try {
      await login(cleanUsuario, password);
      router.replace("/servicios");
    } catch (err) {
      const axiosError = err as AxiosError<ApiErrorResponse>;
      const backendMessage = axiosError.response?.data?.message;

      console.log("Login error", {
        message: axiosError.message,
        status: axiosError.response?.status,
        data: axiosError.response?.data,
        url: axiosError.config?.url,
        baseURL: axiosError.config?.baseURL,
      });

      setError(
        backendMessage ??
          "No pudimos iniciar sesion. Revisa tus credenciales o la conexion."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleBiometricLogin() {
    setError("");
    setIsBiometricLoading(true);

    try {
      const hasSession = await hasStoredSession();

      if (!hasSession) {
        setBiometricAvailable(false);
        setError("Inicia sesion con usuario y contrasena primero.");
        return;
      }

      const success = await authenticateWithBiometrics();

      if (!success) {
        setError("No pudimos verificar tu identidad.");
        return;
      }

      const refreshed = await refreshSessionToken();

      if (!refreshed) {
        setBiometricAvailable(false);
        setError("Tu sesion expiro. Ingresa con usuario y contrasena.");
        return;
      }

      router.replace("/servicios");
    } catch {
      setError("No pudimos iniciar sesion con biometria.");
    } finally {
      setIsBiometricLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 80 : 0}
      style={styles.keyboard}
    >
      <Screen>
        <Card style={styles.card}>
          <Text style={styles.kicker}>Acceso seguro</Text>
          <Text style={styles.title}>Iniciar sesion</Text>
          <Text style={styles.subtitle}>
            Usa tus credenciales del ERP Purifreze para continuar.
          </Text>

          <TextField
            autoCapitalize="none"
            label="Usuario"
            onChangeText={setUsuario}
            placeholder="Usuario ERP"
            value={usuario}
          />
          <TextField
            label="Contrasena"
            onChangeText={setPassword}
            placeholder="Tu contrasena"
            secureTextEntry
            value={password}
          />

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <Button
            disabled={isSubmitting}
            label={isSubmitting ? "Entrando..." : "Entrar"}
            onPress={handleLogin}
          />
          {biometricAvailable ? (
            <Button
              disabled={isSubmitting || isBiometricLoading}
              label={isBiometricLoading ? "Verificando..." : biometricLabel}
              onPress={handleBiometricLogin}
              variant="secondary"
            />
          ) : null}
          <Button
            disabled={isSubmitting}
            label="Volver"
            onPress={() => router.back()}
            variant="ghost"
          />
        </Card>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  keyboard: {
    flex: 1,
  },
  card: {
    marginTop: "auto",
    marginBottom: "auto",
    gap: spacing.lg,
  },
  kicker: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: "900",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  title: {
    color: colors.text,
    fontSize: 32,
    fontWeight: "900",
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 16,
    lineHeight: 23,
  },
  error: {
    color: colors.dangerText,
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 20,
  },
});
