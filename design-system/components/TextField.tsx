import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, TextInputProps, View } from "react-native";

import { colors, radius, spacing } from "../theme";

type TextFieldProps = TextInputProps & {
  label: string;
};

export function TextField({ label, style, secureTextEntry, ...props }: TextFieldProps) {
  const [visible, setVisible] = useState(false);

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.inputRow}>
        <TextInput
          placeholderTextColor={colors.textMuted}
          secureTextEntry={secureTextEntry && !visible}
          style={[styles.input, secureTextEntry && styles.inputWithToggle, style]}
          {...props}
        />
        {secureTextEntry ? (
          <Pressable
            accessibilityLabel={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => setVisible((value) => !value)}
            style={styles.toggle}
          >
            <MaterialCommunityIcons
              color={colors.textMuted}
              name={visible ? "eye-off-outline" : "eye-outline"}
              size={22}
            />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.sm,
  },
  label: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "800",
  },
  inputRow: {
    justifyContent: "center",
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.white,
    color: colors.text,
    fontSize: 16,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  inputWithToggle: {
    paddingRight: spacing.lg + 32,
  },
  toggle: {
    position: "absolute",
    right: spacing.lg,
  },
});
