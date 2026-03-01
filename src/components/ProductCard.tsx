import React from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import { Product } from "../types";
import { COLORS, SPACING } from "../constants/theme";
import { differenceInDays, parseISO, format } from "date-fns";
import { User } from "lucide-react-native";

interface ProductCardProps {
  product: Product;
  onPress: () => void;
}

export const ProductCard = ({ product, onPress }: ProductCardProps) => {
  const expiryDate = parseISO(product.expiry_date);
  const daysLeft = differenceInDays(expiryDate, new Date());

  const getStatusColor = () => {
    if (daysLeft < 0) return COLORS.danger; // Expired
    if (daysLeft <= 30) return COLORS.warning; // Expiring Soon
    return COLORS.success; // Active
  };

  const statusColor = getStatusColor();

  return (
    <TouchableOpacity style={styles.container} onPress={onPress}>
      <View style={[styles.statusStrip, { backgroundColor: statusColor }]} />
      <View style={styles.content}>
        <View style={styles.header}>
          <Text style={styles.name}>{product.name}</Text>
          <Text style={[styles.daysLeft, { color: statusColor }]}>
            {daysLeft < 0 ? "Expired" : `${daysLeft} days left`}
          </Text>
        </View>
        <Text style={styles.brand}>{product.brand}</Text>
        <Text style={styles.date}>
          Expires: {format(expiryDate, "dd MMM yyyy")}
        </Text>
        {product.added_by_email && (
          <View style={styles.addedByContainer}>
            <User size={12} color={COLORS.textSecondary} style={{ marginRight: 4 }} />
            <Text style={styles.addedByText} numberOfLines={1}>
              Added by {product.added_by_email}
            </Text>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: COLORS.card,
    borderRadius: 12,
    marginBottom: SPACING.m,
    flexDirection: "row",
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  statusStrip: {
    width: 6,
    height: "100%",
  },
  content: {
    flex: 1,
    padding: SPACING.m,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  name: {
    fontSize: 16,
    fontWeight: "bold",
    color: COLORS.text,
  },
  daysLeft: {
    fontSize: 12,
    fontWeight: "600",
  },
  brand: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginBottom: 4,
  },
  date: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginBottom: 4,
  },
  addedByContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 6,
    paddingTop: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.border,
  },
  addedByText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    flex: 1,
  },
});
