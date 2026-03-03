import React, { useState, useCallback, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  SectionList,
  ActivityIndicator,
  TextInput,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { COLORS, SPACING } from "../constants/theme";
import { ProductCard } from "../components/ProductCard";
import { productService } from "../services/productService";
import { auth } from "../services/firebase";
import { Product } from "../types";
import { useFocusEffect } from "@react-navigation/native";
import { Button } from "../components/ui/Button";
import { Search, X, CheckCircle, ChevronDown, ChevronUp } from "lucide-react-native";
import { Snackbar } from "../components/ui/Snackbar";

export const DashboardScreen = ({ navigation, route }: any) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState<string | null>(null);
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});


  const toggleSection = (title: string) => {
    setCollapsedSections((prev) => ({
      ...prev,
      [title]: !prev[title],
    }));
  };

  const loadProducts = async (showLoading = true) => {
    if (showLoading) setLoading(true);
    console.log("[DEBUG] Starting loadProducts...");
    try {
      const data = await productService.getProducts();
      console.log("[DEBUG] loadProducts success, count:", data.length);
      setProducts(data);
    } catch (error: any) {
      console.error("[DEBUG] loadProducts error:", error);
      Alert.alert("Database Error", error.message || "Failed to fetch products. Check if Firestore is enabled and rules are open.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadProducts(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadProducts();

      // Check for messages from navigation
      if (route.params?.message) {
        setSnackbarMessage(route.params.message);
        // Clear message from route params so it doesn't show again on focus
        navigation.setParams({ message: undefined });
      }
    }, [route.params?.message]),
  );

  const categories = useMemo(() => {
    const allCategories = products
      .map((p) => p.category)
      .filter((c) => c && c.trim() !== "");
    return Array.from(new Set(allCategories)).sort();
  }, [products]);

  const filteredProducts = useMemo(() => {
    return products.filter((product) => {
      const matchesSearch =
        product.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        product.brand.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesCategory = selectedCategory
        ? product.category === selectedCategory
        : true;
      return matchesSearch && matchesCategory;
    });
  }, [products, searchQuery, selectedCategory]);

  const groupedProducts = useMemo(() => {
    const userEmail = auth.currentUser?.email;
    const myWarranties = filteredProducts.filter(
      (p) => !p.added_by_email || p.added_by_email === userEmail
    );
    const sharedWarranties = filteredProducts.filter(
      (p) => p.added_by_email && p.added_by_email !== userEmail
    );

    const sections = [];

    if (myWarranties.length > 0) {
      sections.push({
        title: "My Warranties",
        data: collapsedSections["My Warranties"] ? [] : myWarranties,
      });
    }

    const sharedGroups = sharedWarranties.reduce(
      (acc, product) => {
        const email = product.added_by_email as string;
        if (!acc[email]) {
          acc[email] = [];
        }
        acc[email].push(product);
        return acc;
      },
      {} as Record<string, Product[]>,
    );

    // Add shared sections after personal ones
    Object.entries(sharedGroups).forEach(([email, data]) => {
      const title = `Added by ${email}`;
      sections.push({
        title,
        data: collapsedSections[title] ? [] : data,
      });
    });

    return sections;
  }, [filteredProducts, collapsedSections]);

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <View style={styles.header}>
        <Text style={styles.title}>My Warranties</Text>
      </View>

      <View style={styles.searchContainer}>
        <View style={styles.searchBar}>
          <Search size={20} color={COLORS.textSecondary} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search products..."
            placeholderTextColor={COLORS.textSecondary}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery("")}>
              <X size={20} color={COLORS.textSecondary} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {categories.length > 0 && (
        <View style={styles.categoryContainer}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.categoryContent}
          >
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
      )}

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : (
        <SectionList
          sections={groupedProducts}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <ProductCard
              product={item}
              onPress={() =>
                navigation.navigate("ProductDetail", { productId: item.id })
              }
            />
          )}
          renderSectionHeader={({ section: { title } }) => (
            <TouchableOpacity
              style={styles.sectionHeaderContainer}
              onPress={() => toggleSection(title)}
              activeOpacity={0.7}
            >
              <Text style={styles.sectionHeader}>{title}</Text>
              {collapsedSections[title] ? (
                <ChevronUp size={20} color={COLORS.text} />
              ) : (
                <ChevronDown size={20} color={COLORS.text} />
              )}
            </TouchableOpacity>
          )}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[COLORS.primary]} // Android
              tintColor={COLORS.primary} // iOS
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>
                {searchQuery || selectedCategory
                  ? "No matching products found."
                  : "No products found."}
              </Text>
              {!searchQuery && !selectedCategory && (
                <>
                  <Text style={styles.emptySubtext}>
                    Add your first product to start tracking warranties.
                  </Text>
                  <Button
                    title="Add Product"
                    onPress={() => navigation.navigate("AddProduct")}
                    style={{ marginTop: 20, width: 200 }}
                  />
                </>
              )}
            </View>
          }
        />
      )}
      <Snackbar
        message={snackbarMessage}
        onHide={() => setSnackbarMessage(null)}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    padding: SPACING.m,
    paddingBottom: SPACING.s,
    backgroundColor: COLORS.background,
  },
  title: {
    fontSize: 28,
    fontWeight: "bold",
    color: COLORS.text,
  },
  searchContainer: {
    paddingHorizontal: SPACING.m,
    marginBottom: SPACING.s,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.card,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  searchInput: {
    flex: 1,
    marginLeft: 8,
    fontSize: 16,
    color: COLORS.text,
  },
  categoryContainer: {
    marginBottom: SPACING.s,
  },
  categoryContent: {
    paddingHorizontal: SPACING.m,
    gap: 8,
  },
  categoryChip: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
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
  list: {
    padding: SPACING.m,
    paddingTop: 0,
    flexGrow: 1,
  },
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  sectionHeaderContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: COLORS.background,
    paddingVertical: 8,
    marginTop: SPACING.m,
    marginBottom: SPACING.s,
    paddingHorizontal: 4,
  },
  sectionHeader: {
    fontSize: 18,
    fontWeight: "bold",
    color: COLORS.text,
  },
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 50,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: "bold",
    color: COLORS.text,
    marginBottom: 8,
  },
  emptySubtext: {
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: "center",
    marginBottom: SPACING.l,
  },
});
