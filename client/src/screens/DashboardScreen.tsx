import React, { useState, useCallback, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  TextInput,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  Platform,
  FlatList,
  StatusBar,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { COLORS, SPACING, RADIUS, SHADOW, WEB_MAX_WIDTH } from "../constants/theme";
import { ProductCard } from "../components/ProductCard";
import { productService } from "../services/productService";
import { auth } from "../services/firebase";
import { Product } from "../types";
import { useFocusEffect } from "@react-navigation/native";
import {
  Search,
  X,
  Plus,
  AlertTriangle,
  CheckCircle,
  Clock,
  LayoutGrid,
  List as ListIcon,
} from "lucide-react-native";
import { Snackbar } from "../components/ui/Snackbar";

export const DashboardScreen = ({ navigation }: any) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [snackbarMessage, setSnackbarMessage] = useState<string | null>(null);

  const loadProducts = async (showLoading = true) => {
    if (showLoading) setLoading(true);
    try {
      const data = await productService.getProducts();
      setProducts(data);
    } catch (error: any) {
      console.error(error);
      setSnackbarMessage("Failed to load products");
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
      loadProducts(true);
    }, [])
  );

  const stats = useMemo(() => {
    const total = products.length;
    const now = new Date();
    const expiringSoon = products.filter((p) => {
      const expiry = new Date(p.expiry_date);
      const days = Math.ceil((expiry.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
      return days > 0 && days <= 30;
    }).length;
    const expired = products.filter((p) => {
      const expiry = new Date(p.expiry_date);
      return expiry < now;
    }).length;
    return { total, expiringSoon, expired };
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

  const categories = useMemo(() => {
    const unique = new Set(products.map((p) => p.category).filter(Boolean));
    return Array.from(unique);
  }, [products]);

  const StatCard = ({ title, value, icon: Icon, color }: any) => (
    <View style={styles.statCard}>
      <View style={[styles.statIcon, { backgroundColor: color + "14" }]}>
        <Icon size={18} color={color} />
      </View>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{title}</Text>
    </View>
  );

  const renderHeader = () => (
    <View>
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>Hello, {auth.currentUser?.displayName || "Overview"}</Text>
          <Text style={styles.title}>My Warranties</Text>
        </View>
        {/* <TouchableOpacity
          style={styles.addButton}
          onPress={() => navigation.navigate("AddProduct")}
        >
          <Plus size={20} color={COLORS.white} />
        </TouchableOpacity> */}
      </View>

      {/* <View style={styles.statsRow}>
        <StatCard title="Total" value={stats.total} icon={CheckCircle} color={COLORS.primary} />
        <StatCard title="Expiring" value={stats.expiringSoon} icon={Clock} color={COLORS.warning} />
        <StatCard title="Expired" value={stats.expired} icon={AlertTriangle} color={COLORS.danger} />
      </View> */}

      <View style={styles.searchSection}>
        <View style={styles.searchBar}>
          <Search size={18} color={COLORS.textTertiary} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search products..."
            placeholderTextColor={COLORS.textTertiary}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery("")}>
              <X size={18} color={COLORS.textSecondary} />
            </TouchableOpacity>
          )}
        </View>
        <TouchableOpacity
          style={styles.viewToggle}
          onPress={() => setViewMode((prev) => (prev === "list" ? "grid" : "list"))}
        >
          {viewMode === "list" ? (
            <LayoutGrid size={18} color={COLORS.text} />
          ) : (
            <ListIcon size={18} color={COLORS.text} />
          )}
        </TouchableOpacity>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.categoryList}
      >
        <TouchableOpacity
          style={[styles.categoryChip, !selectedCategory && styles.categoryChipActive]}
          onPress={() => setSelectedCategory(null)}
        >
          <Text style={[styles.categoryText, !selectedCategory && styles.categoryTextActive]}>
            All
          </Text>
        </TouchableOpacity>
        {categories.map((cat) => (
          <TouchableOpacity
            key={cat}
            style={[styles.categoryChip, selectedCategory === cat && styles.categoryChipActive]}
            onPress={() => setSelectedCategory(cat as string)}
          >
            <Text
              style={[styles.categoryText, selectedCategory === cat && styles.categoryTextActive]}
            >
              {cat}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <View style={styles.listHeader}>
        <Text style={styles.listTitle}>
          {selectedCategory || "All Products"}
          <Text style={styles.countText}> ({filteredProducts.length})</Text>
        </Text>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />
      <View style={styles.contentContainer}>
        {loading ? (
          <View style={styles.centerContainer}>
            <ActivityIndicator size="large" color={COLORS.primary} />
          </View>
        ) : (
          <FlatList
            data={filteredProducts}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <View style={viewMode === "grid" ? styles.gridItem : styles.listItem}>
                <ProductCard
                  product={item}
                  compact={viewMode === "grid"}
                  onPress={() => navigation.navigate("ProductDetail", { productId: item.id })}
                />
              </View>
            )}
            numColumns={viewMode === "grid" ? 2 : 1}
            key={viewMode}
            ListHeaderComponent={renderHeader}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.primary} />
            }
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <View style={styles.emptyIcon}>
                  <CheckCircle size={32} color={COLORS.textTertiary} />
                </View>
                <Text style={styles.emptyText}>No products found</Text>
                <Text style={styles.emptySubtext}>
                  Add your first product to start tracking
                </Text>
              </View>
            }
          />
        )}
      </View>
      <Snackbar message={snackbarMessage} onHide={() => setSnackbarMessage(null)} />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  contentContainer: {
    flex: 1,
    maxWidth: WEB_MAX_WIDTH,
    width: "100%",
    alignSelf: "center",
  },
  centerContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: SPACING.l,
    paddingVertical: SPACING.m,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: COLORS.background,
  },
  greeting: {
    fontSize: 13,
    color: COLORS.textSecondary,
    fontWeight: "500",
    marginBottom: 2,
  },
  title: {
    fontSize: 24,
    color: COLORS.text,
    fontWeight: "700",
  },
  addButton: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.m,
    backgroundColor: COLORS.primary,
    justifyContent: "center",
    alignItems: "center",
    ...SHADOW.md,
  },
  statsRow: {
    flexDirection: "row",
    paddingHorizontal: SPACING.l,
    paddingVertical: SPACING.m,
    gap: SPACING.s,
  },
  statCard: {
    flex: 1,
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.l,
    padding: SPACING.m,
    alignItems: "center",
    ...SHADOW.sm,
  },
  statIcon: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.m,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: SPACING.s,
  },
  statValue: {
    fontSize: 22,
    fontWeight: "700",
    color: COLORS.text,
  },
  statLabel: {
    fontSize: 11,
    color: COLORS.textSecondary,
    fontWeight: "500",
    marginTop: 2,
  },
  searchSection: {
    paddingTop: SPACING.m,
    flexDirection: "row",
    // paddingHorizontal: SPACING.l,
    gap: SPACING.s,
    marginBottom: SPACING.s,
  },
  searchBar: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.m,
    paddingHorizontal: SPACING.m,
    height: 44,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  searchInput: {
    flex: 1,
    marginLeft: SPACING.s,
    fontSize: 15,
    color: COLORS.text,
  },
  viewToggle: {
    width: 44,
    height: 44,
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.m,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  categoryList: {
    paddingHorizontal: SPACING.m,
    gap: SPACING.s,
    marginBottom: SPACING.m,
  },
  categoryChip: {
    paddingHorizontal: SPACING.m,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surface,
  },
  categoryChipActive: {
    backgroundColor: COLORS.primary,
  },
  categoryText: {
    fontSize: 13,
    color: COLORS.textSecondary,
    fontWeight: "500",
  },
  categoryTextActive: {
    color: COLORS.white,
  },
  listHeader: {
    paddingHorizontal: SPACING.l,
    paddingBottom: SPACING.s,
  },
  listTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: COLORS.text,
  },
  countText: {
    color: COLORS.textSecondary,
    fontSize: 14,
    fontWeight: "400",
  },
  listContent: {
    paddingBottom: SPACING.xl,
    paddingHorizontal: SPACING.m,
  },
  listItem: {
    marginBottom: SPACING.s,
    paddingHorizontal: SPACING.xs,
  },
  gridItem: {
    flex: 1,
    marginBottom: SPACING.s,
    paddingHorizontal: SPACING.xs,
    maxWidth: "50%",
  },
  emptyState: {
    alignItems: "center",
    paddingTop: SPACING.xl * 2,
  },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: COLORS.surface,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: SPACING.m,
  },
  emptyText: {
    fontSize: 17,
    fontWeight: "600",
    color: COLORS.text,
    marginBottom: SPACING.xs,
  },
  emptySubtext: {
    fontSize: 14,
    color: COLORS.textSecondary,
  },
});
