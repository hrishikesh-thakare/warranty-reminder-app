import { Platform } from "react-native";

export const COLORS = {
  // Primary palette — clean blue
  primary: "#2563EB",
  primaryLight: "#EFF6FF",
  primaryDark: "#1D4ED8",

  // Semantic
  success: "#059669",
  successLight: "#ECFDF5",
  warning: "#D97706",
  warningLight: "#FFFBEB",
  danger: "#DC2626",
  dangerLight: "#FEF2F2",
  error: "#DC2626",
  errorLight: "#FEF2F2",

  // Surfaces
  background: "#F9FAFB",
  surface: "#F3F4F6",
  card: "#FFFFFF",
  white: "#FFFFFF",

  // Text
  text: "#111827",
  textSecondary: "#6B7280",
  textTertiary: "#9CA3AF",

  // Borders
  border: "#E5E7EB",
  borderLight: "#F3F4F6",
};

export const FONTS = {
  regular: Platform.select({ web: "Inter, system-ui, sans-serif", default: undefined }),
  medium: Platform.select({ web: "Inter, system-ui, sans-serif", default: undefined }),
  bold: Platform.select({ web: "Inter, system-ui, sans-serif", default: undefined }),
};

export const SPACING = {
  xs: 4,
  s: 8,
  m: 16,
  l: 24,
  xl: 32,
  xxl: 48,
};

export const RADIUS = {
  xs: 4,
  s: 8,
  m: 12,
  l: 16,
  xl: 24,
  full: 9999,
};

export const SHADOW = {
  sm: {
    shadowColor: "#111827",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  } as const,
  small: {
    shadowColor: "#111827",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  } as const,
  md: {
    shadowColor: "#111827",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
  } as const,
  medium: {
    shadowColor: "#111827",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
  } as const,
  lg: {
    shadowColor: "#111827",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 6,
  } as const,
  large: {
    shadowColor: "#111827",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 6,
  } as const,
};

export const WEB_MAX_WIDTH = Platform.OS === "web" ? 720 : undefined;

export const CATEGORIES = [
  "Electronics",
  "Home Appliances",
  "Computers & Accessories",
  "Entertainment",
  "Automobile",
  "Furniture",
  "Tools & Equipment",
  "Other",
];
