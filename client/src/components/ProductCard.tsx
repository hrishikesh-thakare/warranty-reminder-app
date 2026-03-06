import React from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import { Product } from "../types";
import { COLORS, SPACING, RADIUS, SHADOW } from "../constants/theme";
import { differenceInDays, parseISO, format } from "date-fns";

interface ProductCardProps {
  product: Product;
  onPress: () => void;
  compact?: boolean;
}

const CATEGORY_ICONS: Record<string, string> = {
  "Electronics": "⚡",
  "Home Appliances": "🏠",
  "Computers & Accessories": "💻",
  "Entertainment": "🎬",
  "Automobile": "🚗",
  "Furniture": "🪑",
  "Tools & Equipment": "🔧",
  "Other": "📦",
};

export const ProductCard = ({ product, onPress, compact }: ProductCardProps) => {
  const expiryDate = parseISO(product.expiry_date);
  const daysLeft = differenceInDays(expiryDate, new Date());

  const getStatus = () => {
    if (daysLeft < 0) return { color: COLORS.danger, bg: COLORS.dangerLight, label: "Expired" };
    if (daysLeft <= 30) return { color: COLORS.warning, bg: COLORS.warningLight, label: `${daysLeft}d left` };
    return { color: COLORS.success, bg: COLORS.successLight, label: "Active" };
  };

  const status = getStatus();
  const icon = CATEGORY_ICONS[product.category] || "📦";

  if (compact) {
    return (
      <TouchableOpacity style={styles.compactContainer} onPress={onPress} activeOpacity={0.7}>
        <View style={styles.compactIcon}>
          <Text style={styles.iconText}>{icon}</Text>
        </View>
        <Text style={styles.compactName} numberOfLines={2}>{product.name}</Text>
        <Text style={styles.compactBrand} numberOfLines={1}>{product.brand}</Text>
        <View style={styles.addedByChip}>
          <Text style={styles.addedByText} numberOfLines={1}>
            👤 {product.added_by_name?.split(" ")[0] || "User"}
          </Text>
        </View>
        <View style={[styles.statusDot, { backgroundColor: status.color }]} />
      </TouchableOpacity>
    );
  }

  return (
    <TouchableOpacity style={styles.container} onPress={onPress} activeOpacity={0.7}>
      <View style={styles.iconBox}>
        <Text style={styles.iconText}>{icon}</Text>
      </View>
      <View style={styles.content}>
        <View style={styles.header}>
          <Text style={styles.name} numberOfLines={1}>{product.name}</Text>
          <View style={[styles.badge, { backgroundColor: status.bg }]}>
            <Text style={[styles.badgeText, { color: status.color }]}>{status.label}</Text>
          </View>
        </View>
        <Text style={styles.brand}>{product.brand}</Text>
        <View style={styles.cardFooter}>
          <Text style={styles.date}>Expires {format(expiryDate, "dd MMM yyyy")}</Text>
          <View style={styles.addedByChip}>
            <Text style={styles.addedByText}>
              👤 {product.added_by_name || "User"}
            </Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.l,
    flexDirection: "row",
    alignItems: "center",
    padding: SPACING.m,
    ...SHADOW.sm,
  },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.m,
    backgroundColor: COLORS.surface,
    alignItems: "center",
    justifyContent: "center",
    marginRight: SPACING.m,
  },
  iconText: {
    fontSize: 22,
  },
  content: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 2,
  },
  name: {
    fontSize: 15,
    fontWeight: "600",
    color: COLORS.text,
    flex: 1,
    marginRight: SPACING.s,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: "700",
  },
  brand: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginBottom: 2,
  },
  date: {
    fontSize: 12,
    color: COLORS.textTertiary,
  },
  // Compact / Grid styles
  compactContainer: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.l,
    padding: SPACING.m,
    ...SHADOW.sm,
    position: "relative",
  },
  compactIcon: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.m,
    backgroundColor: COLORS.surface,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: SPACING.s,
  },
  compactName: {
    fontSize: 14,
    fontWeight: "600",
    color: COLORS.text,
    marginBottom: 2,
  },
  compactBrand: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  statusDot: {
    position: "absolute",
    top: SPACING.m,
    right: SPACING.m,
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  cardFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 4,
  },
  addedByChip: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.s,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  addedByText: {
    fontSize: 10,
    color: COLORS.textSecondary,
    fontWeight: "500",
  },
});
