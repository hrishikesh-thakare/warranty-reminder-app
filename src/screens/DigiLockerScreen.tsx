import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Image,
  TouchableOpacity,
  Alert,
  TextInput,
  Modal,
  ActivityIndicator,
  ScrollView,
  RefreshControl,
  Platform,
  KeyboardAvoidingView,
} from "react-native";
import { COLORS, SPACING } from "../constants/theme";
import { productService } from "../services/productService";
import { Product } from "../types";
import { Lock, FileText, X, ArrowUpDown } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export const DigiLockerScreen = ({ navigation }: any) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Centralized Lock State
  const [isCentralLocked, setIsCentralLocked] = useState(true);
  const [pin, setPin] = useState("");
  const [error, setError] = useState(false);

  // Filter & Sort State
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [sortOrder, setSortOrder] = useState<"desc" | "asc">("desc"); // desc = newest first
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  useEffect(() => {
    const unsubscribe = navigation.addListener("focus", () => {
      loadProducts();
      // Reset lock state when leaving? No, user asked for one-time pass.
      // So we keep it unlocked for the session unless explicitly locked or app restart.
    });
    return unsubscribe;
  }, [navigation]);

  const loadProducts = async (showLoading = true) => {
    if (showLoading) setLoading(true);
    try {
      const allProducts = await productService.getProducts();
      // Filter products that have either an invoice or a warranty card image
      const productsWithDocs = allProducts.filter(
        (p) => p.invoice_url || p.warranty_card_url,
      );
      setProducts(productsWithDocs);
    } catch (error) {
      Alert.alert("Error", "Failed to load DigiLocker");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadProducts(false);
  }, []);

  const handleUnlock = () => {
    console.log("Attempting unlock with PIN:", pin);
    if (pin === "123456") {
      console.log("Unlock successful");
      setIsCentralLocked(false);
      setError(false);
      setPin("");
    } else {
      console.log("Unlock failed: Incorrect PIN");
      setError(true);
      setPin("");
    }
  };

  const categories = useMemo(() => {
    const allCategories = products
      .map((p) => p.category)
      .filter((c) => c && c.trim() !== "");
    return Array.from(new Set(allCategories)).sort();
  }, [products]);

  const filteredAndSortedProducts = useMemo(() => {
    let result = products;

    // Filter by Category
    if (selectedCategory) {
      result = result.filter((p) => p.category === selectedCategory);
    }

    // Sort by Date
    result = result.sort((a, b) => {
      const dateA = new Date(a.purchase_date).getTime();
      const dateB = new Date(b.purchase_date).getTime();
      return sortOrder === "desc" ? dateB - dateA : dateA - dateB;
    });

    return result;
  }, [products, selectedCategory, sortOrder]);

  const renderItem = ({ item }: { item: Product }) => (
    <TouchableOpacity
      style={styles.gridItem}
      onPress={() => setSelectedProduct(item)}
    >
      <View style={styles.iconContainer}>
        <FileText size={32} color={COLORS.primary} />
      </View>
      <Text style={styles.itemName} numberOfLines={1}>
        {item.name}
      </Text>
      <Text style={styles.itemDate}>
        {new Date(item.purchase_date).toLocaleDateString()}
      </Text>
      <View style={styles.docsCount}>
        <Text style={styles.docsCountText}>
          {[item.invoice_url, item.warranty_card_url].filter(Boolean).length}{" "}
          Doc(s)
        </Text>
      </View>
    </TouchableOpacity>
  );

  if (loading && products.length === 0) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  // LOCKED STATE UI
  if (isCentralLocked) {
    return (
      <SafeAreaView style={styles.container}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={{ flex: 1 }}
        >
          <ScrollView
            contentContainerStyle={{ flexGrow: 1 }}
            keyboardShouldPersistTaps="handled"
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                colors={[COLORS.primary]}
                tintColor={COLORS.primary}
              />
            }
          >
            <View style={styles.lockScreenContainer}>
              <Lock size={64} color={COLORS.primary} />
              <Text style={styles.lockTitle}>DigiLocker is Locked</Text>
              <Text style={styles.lockSubtitle}>
                Enter your PIN to access all documents. {"\n"}
                <Text style={{ fontSize: 12, opacity: 0.6 }}>
                  (Default PIN: 123456)
                </Text>
              </Text>

              <TextInput
                style={[
                  styles.pinInput,
                  error && { borderColor: COLORS.danger, borderWidth: 2 },
                ]}
                value={pin}
                onChangeText={(t) => {
                  setPin(t);
                  setError(false);
                }}
                placeholder="••••••"
                placeholderTextColor={COLORS.textSecondary}
                keyboardType="numeric"
                secureTextEntry
                maxLength={6}
              />

              {error && (
                <Text style={styles.errorText}>Incorrect PIN. Try again.</Text>
              )}

              <TouchableOpacity
                style={styles.unlockButton}
                onPress={handleUnlock}
                activeOpacity={0.7}
              >
                <Text style={styles.unlockButtonText}>Access Locker</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  // UNLOCKED STATE UI
  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>DigiLocker</Text>
        <TouchableOpacity
          style={styles.lockButton}
          onPress={() => setIsCentralLocked(true)}
        >
          <Lock size={20} color={COLORS.text} />
        </TouchableOpacity>
      </View>

      {/* Filters */}
      <View style={styles.filtersContainer}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{
            alignItems: "center",
            paddingRight: SPACING.m,
          }}
        >
          {/* Sort Toggle */}
          <TouchableOpacity
            style={styles.sortButton}
            onPress={() =>
              setSortOrder((prev) => (prev === "desc" ? "asc" : "desc"))
            }
          >
            <ArrowUpDown size={16} color={COLORS.primary} />
            <Text style={styles.sortButtonText}>
              {sortOrder === "desc" ? "Newest" : "Oldest"}
            </Text>
          </TouchableOpacity>

          <View style={styles.divider} />

          {/* Category Chips */}
          <TouchableOpacity
            style={[
              styles.categoryChip,
              selectedCategory === null && styles.categoryChipActive,
            ]}
            onPress={() => setSelectedCategory(null)}
          >
            <Text
              style={[
                styles.categoryText,
                selectedCategory === null && styles.categoryTextActive,
              ]}
            >
              All
            </Text>
          </TouchableOpacity>
          {categories.map((cat) => (
            <TouchableOpacity
              key={cat}
              style={[
                styles.categoryChip,
                selectedCategory === cat && styles.categoryChipActive,
              ]}
              onPress={() => setSelectedCategory(cat)}
            >
              <Text
                style={[
                  styles.categoryText,
                  selectedCategory === cat && styles.categoryTextActive,
                ]}
              >
                {cat}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Grid */}
      {filteredAndSortedProducts.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyText}>No documents found.</Text>
          {selectedCategory && (
            <Text style={styles.emptySubText}>
              Try selecting a different category.
            </Text>
          )}
        </View>
      ) : (
        <FlatList
          data={filteredAndSortedProducts}
          renderItem={renderItem}
          keyExtractor={(item) => item.id}
          numColumns={2}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[COLORS.primary]}
              tintColor={COLORS.primary}
            />
          }
        />
      )}

      {/* Full Documents Modal */}
      <Modal
        visible={!!selectedProduct}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setSelectedProduct(null)}
      >
        <View style={styles.modalOverlay}>
          <TouchableOpacity
            style={styles.modalBackgroundDetails}
            activeOpacity={1}
            onPress={() => setSelectedProduct(null)}
          />
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle} numberOfLines={1}>
                {selectedProduct?.name}
              </Text>
              <TouchableOpacity onPress={() => setSelectedProduct(null)}>
                <X size={24} color={COLORS.text} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {selectedProduct?.invoice_url && (
                <View style={styles.documentItem}>
                  <Text style={styles.documentLabel}>Invoice / Receipt</Text>
                  <Image
                    source={{ uri: selectedProduct.invoice_url }}
                    style={styles.fullImage}
                    resizeMode="contain"
                  />
                </View>
              )}

              {selectedProduct?.warranty_card_url && (
                <View style={styles.documentItem}>
                  <Text style={styles.documentLabel}>Warranty Card</Text>
                  <Image
                    source={{ uri: selectedProduct.warranty_card_url }}
                    style={styles.fullImage}
                    resizeMode="contain"
                  />
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  header: {
    paddingHorizontal: SPACING.m,
    paddingVertical: SPACING.s,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: "bold",
    color: COLORS.text,
  },
  lockButton: {
    padding: 8,
    backgroundColor: COLORS.card,
    borderRadius: 8,
  },
  // Lock Screen Styles
  lockScreenContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: SPACING.l,
  },
  lockTitle: {
    fontSize: 24,
    fontWeight: "bold",
    color: COLORS.text,
    marginTop: SPACING.m,
  },
  lockSubtitle: {
    fontSize: 16,
    color: COLORS.textSecondary,
    textAlign: "center",
    marginTop: SPACING.s,
    marginBottom: SPACING.xl,
  },
  pinInput: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    padding: 12,
    width: "80%",
    fontSize: 24,
    textAlign: "center",
    color: COLORS.text,
    marginBottom: SPACING.m,
    letterSpacing: 8,
    backgroundColor: COLORS.card,
  },
  unlockButton: {
    backgroundColor: COLORS.primary,
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 8,
    width: "80%",
    alignItems: "center",
  },
  unlockButtonText: {
    color: COLORS.white,
    fontWeight: "bold",
    fontSize: 16,
  },
  errorText: {
    color: COLORS.danger,
    marginBottom: SPACING.m,
  },
  // Filters
  filtersContainer: {
    marginBottom: SPACING.s,
    paddingLeft: SPACING.m,
  },
  sortButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginRight: 8,
  },
  sortButtonText: {
    marginLeft: 4,
    fontSize: 14,
    color: COLORS.primary,
    fontWeight: "600",
  },
  divider: {
    width: 1,
    height: 20,
    backgroundColor: COLORS.border,
    marginRight: 8,
  },
  categoryChip: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginRight: 8,
  },
  categoryChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  categoryText: {
    fontSize: 14,
    color: COLORS.textSecondary,
    fontWeight: "500",
  },
  categoryTextActive: {
    color: COLORS.white,
  },
  // List
  listContent: {
    padding: SPACING.m,
    paddingTop: 8,
  },
  gridItem: {
    flex: 1,
    backgroundColor: COLORS.card,
    margin: SPACING.s,
    padding: SPACING.m,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    height: 140,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  iconContainer: {
    marginBottom: SPACING.m,
    padding: 12,
    backgroundColor: COLORS.background,
    borderRadius: 50,
  },
  docsCount: {
    backgroundColor: COLORS.background,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    marginTop: 8,
  },
  docsCountText: {
    fontSize: 10,
    color: COLORS.primary,
    fontWeight: "bold",
  },
  itemName: {
    fontSize: 14,
    fontWeight: "600",
    color: COLORS.text,
    textAlign: "center",
    marginBottom: 4,
  },
  itemDate: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  documentItem: {
    marginBottom: SPACING.l,
  },
  documentLabel: {
    fontSize: 16,
    fontWeight: "600",
    color: COLORS.text,
    marginBottom: SPACING.s,
    backgroundColor: COLORS.background,
    padding: 8,
    borderRadius: 4,
  },
  emptyState: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 50,
  },
  emptyText: {
    fontSize: 18,
    color: COLORS.text,
    fontWeight: "bold",
  },
  emptySubText: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginTop: 8,
  },
  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.8)",
    justifyContent: "center",
    padding: SPACING.m,
  },
  modalBackgroundDetails: {
    ...StyleSheet.absoluteFillObject,
  },
  modalContent: {
    backgroundColor: COLORS.card,
    borderRadius: 16,
    padding: SPACING.l,
    maxHeight: "80%",
    width: "100%",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: SPACING.l,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: COLORS.text,
    flex: 1,
    marginRight: 10,
  },
  imageContent: {
    alignItems: "center",
    justifyContent: "center",
  },
  fullImage: {
    width: "100%",
    height: 400,
    borderRadius: 8,
  },
});
