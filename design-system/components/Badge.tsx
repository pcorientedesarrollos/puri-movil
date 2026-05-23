import { StyleSheet, Text } from "react-native";

import { colors, radius, spacing } from "../theme";

type BadgeTone = "success" | "warning" | "danger" | "info";

type BadgeProps = {
  label: string;
  tone?: BadgeTone;
};

export function Badge({ label, tone = "info" }: BadgeProps) {
  return <Text style={[styles.badge, styles[tone]]}>{label}</Text>;
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: "flex-start",
    overflow: "hidden",
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    fontSize: 12,
    fontWeight: "800",
  },
  success: {
    backgroundColor: colors.successBg,
    color: colors.successText,
  },
  warning: {
    backgroundColor: colors.warningBg,
    color: colors.warningText,
  },
  danger: {
    backgroundColor: colors.dangerBg,
    color: colors.dangerText,
  },
  info: {
    backgroundColor: colors.surfaceMuted,
    color: colors.primary,
  },
});
