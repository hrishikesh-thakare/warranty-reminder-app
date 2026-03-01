import React from "react";
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacityProps,
  View,
} from "react-native";
import { COLORS, SPACING } from "../../constants/theme";

interface ButtonProps extends TouchableOpacityProps {
  title?: string;
  icon?: React.ReactNode;
  variant?: "primary" | "secondary" | "outline" | "danger";
  loading?: boolean;
}

export const Button = ({
  title,
  icon,
  variant = "primary",
  loading,
  style,
  disabled,
  ...props
}: ButtonProps) => {
  const getBackgroundColor = () => {
    if (disabled) return COLORS.border;
    switch (variant) {
      case "primary":
        return COLORS.primary;
      case "secondary":
        return COLORS.textSecondary;
      case "danger":
        return COLORS.danger;
      case "outline":
        return "transparent";
      default:
        return COLORS.primary;
    }
  };

  const getTextColor = () => {
    if (variant === "outline") return COLORS.primary;
    return COLORS.white;
  };

  return (
    <TouchableOpacity
      style={[
        styles.container,
        { backgroundColor: getBackgroundColor() },
        variant === "outline" && styles.outline,
        style,
      ]}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? (
        <ActivityIndicator color={getTextColor()} />
      ) : (
        <View style={styles.contentRow}>
          {icon && <View style={title ? styles.iconWithText : null}>{icon}</View>}
          {title && <Text style={[styles.text, { color: getTextColor() }]}>{title}</Text>}
        </View>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingVertical: 14,
    borderRadius: 8,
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
    borderWidth: 1,
    borderColor: COLORS.primary,
  },
  text: {
    fontSize: 16,
    fontWeight: "600",
  },
});
