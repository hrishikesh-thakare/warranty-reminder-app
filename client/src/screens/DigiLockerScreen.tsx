import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  SectionList,
  TouchableOpacity,
  Alert,
  TextInput,
  Modal,
  ActivityIndicator,
  ScrollView,
  RefreshControl,
  Platform,
  KeyboardAvoidingView,
  Dimensions,
} from "react-native";
import { COLORS, SPACING, RADIUS, SHADOW, WEB_MAX_WIDTH } from "../constants/theme";
import { auth } from "../services/firebase";
import { productService } from "../services/productService";
import { Product } from "../types";
import {
  Lock,
  FileText,
  X,
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  Download,
  ShieldCheck,
  Unlock,
  Eye,
  EyeOff,
} from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as FileSystem from "expo-file-system/legacy";
import * as MediaLibrary from "expo-media-library";
import * as Sharing from "expo-sharing";
import { Button } from "../components/ui/Button";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { userService } from "../services/userService";

const { width } = Dimensions.get("window");
const COLUMN_COUNT = width > 600 ? 4 : 2;
const GAP = SPACING.s;

const PIN_STORAGE_KEY = "digilocker_pin_hash";

// Simple hash for PIN storage (not crypto-grade, but better than plaintext)
const hashPin = (pin: string): string => {
  let hash = 0;
  for (let i = 0; i < pin.length; i++) {
    const char = pin.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return hash.toString(36);
};

export const DigiLockerScreen = ({ navigation }: any) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Lock State
  const [isLocked, setIsLocked] = useState(true);
  const [pin, setPin] = useState("");
  const [error, setError] = useState(false);
  const [showPin, setShowPin] = useState(false);
  const [isSettingPin, setIsSettingPin] = useState(false);
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [hasPinSet, setHasPinSet] = useState(false);

  // Filter & Sort
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [sortOrder, setSortOrder] = useState<"desc" | "asc">("desc");
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
  const [downloading, setDownloading] = useState<string | null>(null);

  useEffect(() => {
    checkPinExists();
  }, []);

  const checkPinExists = async () => {
    try {
      const storedHash = await AsyncStorage.getItem(PIN_STORAGE_KEY);
      setHasPinSet(!!storedHash);
      if (!storedHash) {
        setIsSettingPin(true);
      }
    } catch (e) {
      console.warn("Error checking PIN:", e);
    }
  };

  const handleSetPin = async () => {
    if (newPin.length < 4) {
      Alert.alert("Invalid PIN", "PIN must be at least 4 digits.");
      return;
    }
    if (newPin !== confirmPin) {
      Alert.alert("Mismatch", "PINs do not match.");
      return;
    }
    try {
      const pinHash = hashPin(newPin);
      await AsyncStorage.setItem(PIN_STORAGE_KEY, pinHash);

      // Save to Firebase for persistence after re-bundle
      if (auth.currentUser) {
        await userService.updateUserProfile(auth.currentUser.uid, {
          vault_pin_hash: pinHash
        });
      }

      setHasPinSet(true);
      setIsSettingPin(false);
      setIsLocked(false);
      setNewPin("");
      setConfirmPin("");
    } catch (e) {
      Alert.alert("Error", "Failed to save PIN.");
    }
  };

  const handleUnlock = async () => {
    try {
      const storedHash = await AsyncStorage.getItem(PIN_STORAGE_KEY);
      if (storedHash && hashPin(pin) === storedHash) {
        setIsLocked(false);
        setError(false);
        setPin("");
      } else {
        setError(true);
        setPin("");
        Alert.alert("Access Denied", "Incorrect PIN");
      }
    } catch (e) {
      Alert.alert("Error", "Could not verify PIN.");
    }
  };

  const toggleSection = (title: string) => {
    setCollapsedSections((prev) => ({ ...prev, [title]: !prev[title] }));
  };

  useEffect(() => {
    const unsubscribe = navigation.addListener("focus", () => {
      loadProducts();
    });
    return unsubscribe;
  }, [navigation]);

  const loadProducts = async (showLoading = true) => {
    if (showLoading) setLoading(true);
    try {
      const allProducts = await productService.getProducts();
      const productsWithDocs = allProducts.filter((p) => p.invoice_url || p.warranty_card_url);
      setProducts(productsWithDocs);
    } catch (error) {
      console.error(error);
      Alert.alert("Error", "Failed to load locker items");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadProducts(false);
  }, []);

  const handleDownload = async (url: string, prefix: string) => {
    try {
      setDownloading(url);

      // On Android, we use StorageAccessFramework which handles its own permissions.
      // On iOS, we use Sharing which doesn't need MediaLibrary permissions.
      // We only need MediaLibrary if saving specifically to the Photo Gallery.
      if (Platform.OS !== 'android' && Platform.OS !== 'ios') {
        const { status } = await MediaLibrary.requestPermissionsAsync(false);
        if (status !== "granted") {
          Alert.alert("Permission Required", "Storage access is needed.");
          return;
        }
      }

      const tempDir = (FileSystem as any).cacheDirectory || (FileSystem as any).documentDirectory;

      if (!tempDir || typeof tempDir !== 'string') {
        Alert.alert("Error", "Cannot access local cache.");
        return;
      }

      const fileExt = url.split(".").pop()?.split("?")[0] || "jpg";
      const filename = `${prefix.replace(/\s+/g, "_")}_${Date.now()}.${fileExt}`;
      const fileUri = tempDir.endsWith('/') ? `${tempDir}${filename}` : `${tempDir}/${filename}`;

      const { uri } = await FileSystem.downloadAsync(url, fileUri);

      if (Platform.OS === "android") {
        const extLower = fileExt.toLowerCase();
        const isImage = ['jpg', 'jpeg', 'png', 'webp'].includes(extLower);

        if (isImage) {
          try {
            const { status } = await MediaLibrary.requestPermissionsAsync(false);
            if (status === "granted") {
              await MediaLibrary.saveToLibraryAsync(uri);
              Alert.alert("Success", "Image saved to gallery!");
              return;
            }
          } catch (err) {
            console.warn("[DigiLocker] Gallery save failed, falling back to SAF:", err);
          }
        }

        // Fallback for PDFs or if Gallery access is denied
        const permissions = await (FileSystem as any).StorageAccessFramework.requestDirectoryPermissionsAsync();
        if (permissions.granted) {
          const base64 = await FileSystem.readAsStringAsync(uri, { encoding: 'base64' as any });

          let mime = "application/octet-stream";
          if (extLower === 'pdf') mime = "application/pdf";
          else if (['jpg', 'jpeg'].includes(extLower)) mime = "image/jpeg";
          else if (extLower === 'png') mime = "image/png";
          else if (extLower === 'webp') mime = "image/webp";

          const safUri = await (FileSystem as any).StorageAccessFramework.createFileAsync(
            permissions.directoryUri,
            filename,
            mime
          );
          await FileSystem.writeAsStringAsync(safUri, base64, { encoding: 'base64' as any });
          Alert.alert("Success", "File saved successfully!");
        }
      } else {
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(uri);
        } else {
          Alert.alert("Success", "File downloaded!");
        }
      }
    } catch (error) {
      console.error(error);
      Alert.alert("Download Failed", "Could not save the document.");
    } finally {
      setDownloading(null);
    }
  };

  const categories = useMemo(() => {
    const allCategories = products.map((p) => p.category).filter((c) => c && c.trim() !== "");
    return Array.from(new Set(allCategories)).sort();
  }, [products]);

  const filteredProducts = useMemo(() => {
    let result = products;
    if (selectedCategory) {
      result = result.filter((p) => p.category === selectedCategory);
    }
    return result.sort((a, b) => {
      const dateA = new Date(a.purchase_date).getTime();
      const dateB = new Date(b.purchase_date).getTime();
      return sortOrder === "desc" ? dateB - dateA : dateA - dateB;
    });
  }, [products, selectedCategory, sortOrder]);

  const groupedProducts = useMemo(() => {
    const chunkArray = (arr: Product[], size: number) => {
      const chunks = [];
      for (let i = 0; i < arr.length; i += size) {
        chunks.push(arr.slice(i, i + size));
      }
      return chunks;
    };

    const userEmail = auth.currentUser?.email;
    const myDocs = filteredProducts.filter((p) => !p.added_by_email || p.added_by_email === userEmail);
    const sharedDocs = filteredProducts.filter((p) => p.added_by_email && p.added_by_email !== userEmail);

    const sections = [];
    if (myDocs.length > 0) {
      sections.push({
        title: "My Documents",
        data: collapsedSections["My Documents"] ? [] : chunkArray(myDocs, COLUMN_COUNT),
      });
    }

    const sharedGroups = sharedDocs.reduce((acc, product) => {
      const email = product.added_by_email as string;
      if (!acc[email]) acc[email] = [];
      acc[email].push(product);
      return acc;
    }, {} as Record<string, Product[]>);

    Object.entries(sharedGroups).forEach(([email, data]) => {
      const title = `Shared by ${email}`;
      sections.push({
        title,
        data: collapsedSections[title] ? [] : chunkArray(data, COLUMN_COUNT),
      });
    });

    return sections;
  }, [filteredProducts, collapsedSections]);

  const renderItem = ({ item: row }: { item: Product[] }) => (
    <View style={styles.gridRow}>
      {row.map((item) => (
        <TouchableOpacity key={item.id} style={styles.gridItem} onPress={() => setSelectedProduct(item)}>
          <View style={styles.iconContainer}>
            <FileText size={22} color={COLORS.primary} />
            <View style={styles.badge}>
              <Text style={styles.badgeText}>
                {[item.invoice_url, item.warranty_card_url].filter(Boolean).length}
              </Text>
            </View>
          </View>
          <Text style={styles.itemName} numberOfLines={2}>{item.name}</Text>
          <Text style={styles.itemDate}>{new Date(item.purchase_date).toLocaleDateString()}</Text>
        </TouchableOpacity>
      ))}
      {row.length < COLUMN_COUNT &&
        Array.from({ length: COLUMN_COUNT - row.length }).map((_, i) => (
          <View key={`empty-${i}`} style={[styles.gridItem, { opacity: 0 }]} />
        ))}
    </View>
  );

  // PIN Setup Screen
  if (isSettingPin) {
    return (
      <SafeAreaView style={styles.lockContainer}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.lockContent}>
          <View style={styles.lockIconContainer}>
            <ShieldCheck size={48} color={COLORS.primary} />
          </View>
          <Text style={styles.lockTitle}>Set Your Vault PIN</Text>
          <Text style={styles.lockSubtitle}>Create a PIN to protect your documents</Text>

          <View style={styles.pinContainer}>
            <TextInput
              style={styles.pinInput}
              value={newPin}
              onChangeText={setNewPin}
              placeholder="Enter PIN"
              placeholderTextColor={COLORS.textTertiary}
              keyboardType="numeric"
              secureTextEntry
              maxLength={6}
            />
          </View>
          <View style={styles.pinContainer}>
            <TextInput
              style={styles.pinInput}
              value={confirmPin}
              onChangeText={setConfirmPin}
              placeholder="Confirm PIN"
              placeholderTextColor={COLORS.textTertiary}
              keyboardType="numeric"
              secureTextEntry
              maxLength={6}
            />
          </View>

          <Button
            title="Set PIN"
            onPress={handleSetPin}
            style={{ width: "100%", maxWidth: 300, marginTop: SPACING.m }}
          />
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  // Lock Screen
  if (isLocked) {
    return (
      <SafeAreaView style={styles.lockContainer}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.lockContent}>
          <View style={styles.lockIconContainer}>
            <ShieldCheck size={48} color={COLORS.primary} />
          </View>
          <Text style={styles.lockTitle}>Secure Vault</Text>
          <Text style={styles.lockSubtitle}>Enter your PIN to access documents</Text>

          <View style={styles.pinContainer}>
            <TextInput
              style={[styles.pinInput, error && styles.pinError]}
              value={pin}
              onChangeText={(t) => { setPin(t); setError(false); }}
              placeholder="••••"
              placeholderTextColor={COLORS.textTertiary}
              keyboardType="numeric"
              secureTextEntry={!showPin}
              maxLength={6}
            />
            <TouchableOpacity onPress={() => setShowPin(!showPin)} style={styles.eyeIcon}>
              {showPin ? <EyeOff size={18} color={COLORS.textSecondary} /> : <Eye size={18} color={COLORS.textSecondary} />}
            </TouchableOpacity>
          </View>

          {error && <Text style={styles.errorText}>Incorrect PIN</Text>}

          <Button
            title="Unlock Vault"
            onPress={handleUnlock}
            style={{ width: "100%", maxWidth: 300, marginTop: SPACING.m }}
            icon={<Unlock size={18} color={COLORS.white} />}
          />
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Vault</Text>
          <Text style={styles.headerSubtitle}>{products.length} items stored</Text>
        </View>
        <TouchableOpacity style={styles.lockButton} onPress={() => setIsLocked(true)}>
          <Lock size={18} color={COLORS.primary} />
        </TouchableOpacity>
      </View>

      <View style={styles.filtersWrapper}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filtersContent}>
          <TouchableOpacity style={styles.filterChip} onPress={() => setSortOrder((prev) => (prev === "desc" ? "asc" : "desc"))}>
            <ArrowUpDown size={14} color={COLORS.text} />
            <Text style={styles.filterText}>{sortOrder === "desc" ? "Newest" : "Oldest"}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.filterChip, !selectedCategory && styles.filterActive]}
            onPress={() => setSelectedCategory(null)}
          >
            <Text style={[styles.filterText, !selectedCategory && styles.filterTextActive]}>All</Text>
          </TouchableOpacity>

          {categories.map((cat) => (
            <TouchableOpacity
              key={cat}
              style={[styles.filterChip, selectedCategory === cat && styles.filterActive]}
              onPress={() => setSelectedCategory(cat)}
            >
              <Text style={[styles.filterText, selectedCategory === cat && styles.filterTextActive]}>{cat}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {loading ? (
        <View style={styles.centerLoading}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : filteredProducts.length === 0 ? (
        <View style={styles.emptyState}>
          <FileText size={40} color={COLORS.textTertiary} />
          <Text style={styles.emptyText}>No documents found</Text>
          <Text style={styles.emptySubText}>Add products with invoices to see them here.</Text>
        </View>
      ) : (
        <SectionList
          sections={groupedProducts}
          renderItem={renderItem}
          renderSectionHeader={({ section: { title } }) => (
            <TouchableOpacity style={styles.sectionHeader} onPress={() => toggleSection(title)} activeOpacity={0.8}>
              <Text style={styles.sectionTitle}>{title}</Text>
              {collapsedSections[title] ? (
                <ChevronDown size={16} color={COLORS.textSecondary} />
              ) : (
                <ChevronUp size={16} color={COLORS.textSecondary} />
              )}
            </TouchableOpacity>
          )}
          keyExtractor={(item, index) => item[0].id + index}
          contentContainerStyle={styles.listContent}
          stickySectionHeadersEnabled={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        />
      )}

      {/* Document Viewer Modal */}
      <Modal visible={!!selectedProduct} transparent animationType="fade" onRequestClose={() => setSelectedProduct(null)}>
        <View style={styles.modalOverlay}>
          <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={() => setSelectedProduct(null)} />
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle} numberOfLines={1}>{selectedProduct?.name}</Text>
              <TouchableOpacity onPress={() => setSelectedProduct(null)} style={styles.modalClose}>
                <X size={20} color={COLORS.text} />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.modalScroll}>
              {selectedProduct?.invoice_url && (
                <View style={styles.docRow}>
                  <View style={styles.docIconBg}>
                    <FileText size={20} color={COLORS.primary} />
                  </View>
                  <View style={styles.docInfo}>
                    <Text style={styles.docName}>Invoice / Receipt</Text>
                    <Text style={styles.docType}>Official Document</Text>
                  </View>
                  <TouchableOpacity
                    style={styles.downloadBtn}
                    onPress={() => handleDownload(selectedProduct.invoice_url!, `${selectedProduct.name}_Invoice`)}
                  >
                    {downloading === selectedProduct.invoice_url ? (
                      <ActivityIndicator size="small" color={COLORS.primary} />
                    ) : (
                      <Download size={18} color={COLORS.primary} />
                    )}
                  </TouchableOpacity>
                </View>
              )}

              {selectedProduct?.warranty_card_url && (
                <View style={styles.docRow}>
                  <View style={styles.docIconBg}>
                    <ShieldCheck size={20} color={COLORS.primary} />
                  </View>
                  <View style={styles.docInfo}>
                    <Text style={styles.docName}>Warranty Card</Text>
                    <Text style={styles.docType}>Warranty Proof</Text>
                  </View>
                  <TouchableOpacity
                    style={styles.downloadBtn}
                    onPress={() => handleDownload(selectedProduct.warranty_card_url!, `${selectedProduct.name}_Warranty`)}
                  >
                    {downloading === selectedProduct.warranty_card_url ? (
                      <ActivityIndicator size="small" color={COLORS.primary} />
                    ) : (
                      <Download size={18} color={COLORS.primary} />
                    )}
                  </TouchableOpacity>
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
  lockContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: "center",
    alignItems: "center",
  },
  lockContent: {
    width: "100%",
    alignItems: "center",
    padding: SPACING.xl,
  },
  lockIconContainer: {
    width: 88,
    height: 88,
    borderRadius: RADIUS.xl,
    backgroundColor: COLORS.primaryLight,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: SPACING.l,
  },
  lockTitle: {
    fontSize: 22,
    fontWeight: "700",
    color: COLORS.text,
    marginBottom: SPACING.xs,
  },
  lockSubtitle: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginBottom: SPACING.xl,
    textAlign: "center",
  },
  pinContainer: {
    flexDirection: "row",
    alignItems: "center",
    width: "100%",
    maxWidth: 300,
    marginBottom: SPACING.m,
  },
  pinInput: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.m,
    padding: SPACING.m,
    fontSize: 20,
    fontWeight: "700",
    color: COLORS.text,
    textAlign: "center",
    letterSpacing: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  pinError: {
    borderColor: COLORS.danger,
  },
  eyeIcon: {
    position: "absolute",
    right: SPACING.m,
  },
  errorText: {
    color: COLORS.danger,
    marginBottom: SPACING.m,
    fontWeight: "500",
  },
  header: {
    paddingHorizontal: SPACING.l,
    paddingVertical: SPACING.m,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: COLORS.background,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: "700",
    color: COLORS.text,
  },
  headerSubtitle: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  lockButton: {
    padding: SPACING.s,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.m,
  },
  filtersWrapper: {
    paddingVertical: SPACING.s,
  },
  filtersContent: {
    paddingHorizontal: SPACING.l,
    alignItems: "center",
    gap: SPACING.s,
  },
  filterChip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: SPACING.m,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surface,
    gap: 4,
  },
  filterActive: {
    backgroundColor: COLORS.primary,
  },
  filterText: {
    fontSize: 13,
    color: COLORS.text,
    fontWeight: "500",
  },
  filterTextActive: {
    color: COLORS.white,
  },
  listContent: {
    padding: SPACING.l,
    maxWidth: WEB_MAX_WIDTH,
    width: "100%",
    alignSelf: "center",
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: SPACING.s,
    marginTop: SPACING.m,
    paddingVertical: SPACING.s,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: COLORS.text,
  },
  gridRow: {
    flexDirection: "row",
    gap: GAP,
    marginBottom: GAP,
  },
  gridItem: {
    flex: 1,
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.l,
    padding: SPACING.m,
    ...SHADOW.sm,
  },
  iconContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: SPACING.s,
  },
  badge: {
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.xs,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: "bold",
    color: COLORS.primary,
  },
  itemName: {
    fontSize: 14,
    fontWeight: "600",
    color: COLORS.text,
    marginBottom: 2,
  },
  itemDate: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  centerLoading: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  emptyState: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: SPACING.xl,
    gap: SPACING.s,
  },
  emptyText: {
    fontSize: 16,
    fontWeight: "600",
    color: COLORS.text,
  },
  emptySubText: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "flex-end",
  },
  modalCard: {
    backgroundColor: COLORS.card,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: SPACING.l,
    maxHeight: "70%",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: SPACING.l,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: COLORS.text,
    flex: 1,
    marginRight: SPACING.m,
  },
  modalClose: {
    padding: 4,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.s,
  },
  modalScroll: {
    paddingBottom: SPACING.xl,
  },
  docRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: SPACING.m,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.l,
    marginBottom: SPACING.s,
  },
  docIconBg: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.m,
    backgroundColor: COLORS.primaryLight,
    justifyContent: "center",
    alignItems: "center",
    marginRight: SPACING.m,
  },
  docInfo: {
    flex: 1,
  },
  docName: {
    fontSize: 15,
    fontWeight: "600",
    color: COLORS.text,
  },
  docType: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  downloadBtn: {
    padding: SPACING.s,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.m,
  },
});
