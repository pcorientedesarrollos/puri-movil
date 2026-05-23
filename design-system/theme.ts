export const colors = {
  primary: "#0984e3",
  primaryDark: "#74b9ff",
  accent: "#a29bfe",
  honeyPrimary: "#0984e3",
  honeyDark: "#74b9ff",
  background: "#f5f8fc",
  surface: "#ffffff",
  surfaceMuted: "#eef6ff",
  border: "#d8e2ee",
  text: "#172033",
  textMuted: "#617089",
  successBg: "#dcfce7",
  successText: "#166534",
  warningBg: "#fef3c7",
  warningText: "#92400e",
  dangerBg: "#fee2e2",
  dangerText: "#991b1b",
  white: "#ffffff",
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
} as const;

export const typography = {
  title: {
    fontSize: 32,
    lineHeight: 38,
    fontWeight: "800",
  },
  heading: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: "800",
  },
  body: {
    fontSize: 16,
    lineHeight: 23,
    fontWeight: "400",
  },
  label: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: "700",
  },
  caption: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "700",
  },
} as const;

export const shadows = {
  card: {
    shadowColor: "#172033",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.1,
    shadowRadius: 22,
    elevation: 4,
  },
} as const;
