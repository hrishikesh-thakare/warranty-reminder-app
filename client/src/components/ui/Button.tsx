import React from "react";
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacityProps,
  View,
} from "react-native";
import { COLORS, SPACING, RADIUS, SHADOW } from "../../constants/theme";

interface ButtonProps extends TouchableOpacityProps {
  title?: string;
  icon?: React.ReactNode;
  variant?: "primary" | "secondary" | "outline" | "danger" | "ghost";
  loading?: boolean;
  size?: "sm" | "md" | "lg" | "small" | "medium" | "large";
  textStyle?: any;
}

export const Button = ({
  title,
  icon,
  variant = "primary",
  loading,
  size = "md",
  style,
  disabled,
  textStyle,
  ...props
}: ButtonProps) => {
  const getBackgroundColor = () => {
    if (disabled) return COLORS.border;
    switch (variant) {
      case "primary":
        return COLORS.primary;
      case "secondary":
        return COLORS.surface;
      case "danger":
        return COLORS.danger;
      case "outline":
      case "ghost":
        return "transparent";
      default:
        return COLORS.primary;
    }
  };

  const getTextColor = () => {
    if (variant === "outline") return COLORS.primary;
    if (variant === "ghost") return COLORS.textSecondary;
    if (variant === "secondary") return COLORS.text;
    return COLORS.white;
  };

  const getPadding = () => {
    switch (size) {
      case "sm":
      case "small":
        return { paddingVertical: 8, paddingHorizontal: 14 };
      case "lg":
      case "large":
        return { paddingVertical: 16, paddingHorizontal: 24 };
      default:
        return { paddingVertical: 12, paddingHorizontal: 20 };
    }
  };

  return (
    <TouchableOpacity
      style={[
        styles.container,
        getPadding(),
        { backgroundColor: getBackgroundColor() },
        variant === "outline" && styles.outline,
        style,
      ]}
      disabled={disabled || loading}
      activeOpacity={0.7}
      {...props}
    >
      {loading ? (
        <ActivityIndicator color={getTextColor()} size="small" />
      ) : (
        <View style={styles.contentRow}>
          {icon && <View style={title ? styles.iconWithText : undefined}>{icon}</View>}
          {title && (
            <Text style={[styles.text, { color: getTextColor() }, textStyle]}>
              {title}
            </Text>
          )}
        </View>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    borderRadius: RADIUS.m,
    alignItems: "center",
    justifyContent: "center",
  },
  contentRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  iconWithText: {
    marginRight: SPACING.s,
  },
  outline: {
    borderWidth: 1.5,
    borderColor: COLORS.border,
  },
  text: {
    fontSize: 15,
    fontWeight: "600",
    letterSpacing: 0.1,
  },
});
