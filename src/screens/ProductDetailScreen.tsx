import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  ActivityIndicator,
  Alert,
  Linking,
  RefreshControl,
  TouchableOpacity,
  Platform,
  TextInput,
} from "react-native";
import { Product, ServiceContact } from "../types";
import { productService } from "../services/productService";
import { notificationService } from "../services/notificationService";
import { COLORS, SPACING } from "../constants/theme";
import { differenceInDays, parseISO, format } from "date-fns";
import { useFocusEffect } from "@react-navigation/native";
import { Button } from "../components/ui/Button";
import { Phone, Globe, Trash2, Edit, MapPin, FileText } from "lucide-react-native";
import * as WebBrowser from 'expo-web-browser';
import { auth } from "../services/firebase";
import { familyService } from "../services/familyService";

export const ProductDetailScreen = ({ route, navigation }: any) => {
  const { productId } = route.params;
  const [product, setProduct] = useState<
    (Product & { service_contacts?: ServiceContact[] }) | null
  >(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [canModify, setCanModify] = useState(false);

  useEffect(() => {
    if (canModify) {
      navigation.setOptions({
        headerRight: () => (
          <TouchableOpacity
            onPress={() => navigation.navigate("EditProduct", { productId })}
          >
            <Text
              style={{ color: COLORS.primary, fontWeight: "600", fontSize: 16 }}
            >
              Edit
            </Text>
          </TouchableOpacity>
        ),
      });
    } else {
      navigation.setOptions({ headerRight: () => null });
    }
  }, [navigation, productId, canModify]);

  const loadProduct = async () => {
    try {
      const user = auth.currentUser;
      const data = await productService.getProductById(productId);
      setProduct(data);

      if (user) {
        // Check if user is the owner
        if (data.user_id === user.uid) {
          setCanModify(true);
        } else {
          // Check if user is a family admin
          const myFamily = await familyService.getMyFamily();
          if (myFamily && myFamily.current_user_role === 'admin') {
            setCanModify(true);
          }
        }
      }
    } catch (error) {
      Alert.alert("Error", "Failed to load product details");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    React.useCallback(() => {
      loadProduct();
    }, [productId]),
  );

  const handleDelete = () => {
    Alert.alert(
      "Delete Product",
      "Are you sure you want to delete this product?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              // 1. Cancel notifications first (this is where the error likely occurs)
              try {
                await notificationService.cancelProductNotifications(productId);
              } catch (notifyError) {
                console.warn("Failed to cancel notifications:", notifyError);
              }

              // 2. Delete product from Supabase
              await productService.deleteProduct(productId);

              // 3. Redirect to MainApp -> Dashboard with message
              navigation.navigate("MainApp", {
                screen: "Dashboard",
                params: {
                  message: `Product "${product?.name || "Item"}" deleted`,
                },
              });
            } catch (error: any) {
              console.error("Delete error:", error);
              Alert.alert(
                "Error",
                error.message || "Failed to delete product. Please try again.",
              );
            }
          },
        },
      ],
    );
  };

  const contact = product?.service_contacts?.[0];

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  if (!product) {
    return (
      <View style={styles.centered}>
        <Text>Product not found</Text>
      </View>
    );
  }

  const expiryDate = parseISO(product.expiry_date);
  const daysLeft = differenceInDays(expiryDate, new Date());
  const purchaseDate = parseISO(product.purchase_date);

  const openLink = (url?: string) => {
    if (url) {
      const fullUrl = url.startsWith("http") ? url : `https://${url}`;
      Linking.openURL(fullUrl).catch(() =>
        Alert.alert("Error", "Could not open link"),
      );
    }
  };

  const openMap = (address?: string) => {
    if (address) {
      const url = Platform.select({
        ios: `maps:0,0?q=${address}`,
        android: `geo:0,0?q=${address}`,
      });
      if (url) {
        Linking.openURL(url).catch(() =>
          Alert.alert("Error", "Could not open maps"),
        );
      }
    }
  };

  const callPhone = (phone?: string) => {
    if (phone) {
      Linking.openURL(`tel:${phone}`).catch(() =>
        Alert.alert("Error", "Could not make call"),
      );
    }
  };

  const renderPreview = (uri?: string, label?: string) => {
    if (!uri) return null;
    const isPDF = uri.toLowerCase().split('?')[0].endsWith('.pdf');

    return (
      <View style={styles.previewContainer}>
        <Text style={styles.previewLabel}>{label}</Text>
        {isPDF ? (
          <TouchableOpacity
            style={styles.pdfPreviewContainer}
            onPress={() => WebBrowser.openBrowserAsync(uri)}
          >
            <FileText size={48} color={COLORS.primary} />
            <Text style={styles.pdfPreviewText}>PDF Document</Text>
          </TouchableOpacity>
        ) : (
          <Image source={{ uri }} style={styles.invoiceImage} />
        )}
      </View>
    );
  };

  return (
    <ScrollView
      style={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            loadProduct();
          }}
        />
      }
    >
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{product.name}</Text>
          <Text style={styles.brand}>{product.brand}</Text>
        </View>
        <View
          style={[
            styles.statusBadge,
            {
              backgroundColor:
                daysLeft < 0
                  ? COLORS.danger
                  : daysLeft <= 30
                    ? COLORS.warning
                    : COLORS.success,
            },
          ]}
        >
          <Text style={styles.statusText}>
            {daysLeft < 0 ? "Expired" : "Active"}
          </Text>
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.row}>
          <View>
            <Text style={styles.label}>Warranty Status</Text>
            <Text style={styles.value}>
              {daysLeft < 0
                ? `Expired on ${format(expiryDate, "dd MMM yyyy")}`
                : `${daysLeft} days remaining`}
            </Text>
          </View>
        </View>

        <View style={styles.row}>
          <View>
            <Text style={styles.label}>Expires</Text>
            <Text style={styles.value}>
              {format(expiryDate, "dd MMM yyyy")}
            </Text>
          </View>
          <View>
            <Text style={styles.label}>Purchased</Text>
            <Text style={styles.value}>
              {format(purchaseDate, "dd MMM yyyy")}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Service & Support</Text>
        <View style={styles.card}>
          <View style={styles.infoRow}>
            <Text style={styles.label}>Manufacturer / Service Provider</Text>
            <Text style={styles.value}>
              {contact?.manufacturer || product.brand}
            </Text>
          </View>

          {contact?.phone && contact.phone.trim().length > 0 && (
            <TouchableOpacity
              style={styles.actionRow}
              onPress={() => callPhone(contact.phone)}
            >
              <Phone size={20} color={COLORS.primary} />
              <Text style={styles.actionText}>{contact.phone}</Text>
            </TouchableOpacity>
          )}

          {contact?.website && contact.website.trim().length > 0 && (
            <TouchableOpacity
              style={styles.actionRow}
              onPress={() => openLink(contact.website)}
            >
              <Globe size={20} color={COLORS.primary} />
              <Text style={styles.actionText}>{contact.website}</Text>
            </TouchableOpacity>
          )}

          {contact?.address && contact.address.trim().length > 0 && (
            <TouchableOpacity
              style={styles.actionRow}
              onPress={() => openMap(contact.address)}
            >
              <MapPin size={20} color={COLORS.primary} />
              <Text style={styles.actionText}>{contact.address}</Text>
            </TouchableOpacity>
          )}

          {(!contact ||
            (!contact.phone?.trim() &&
              !contact.website?.trim() &&
              !contact.address?.trim())) && (
              <Text
                style={[
                  styles.value,
                  {
                    color: COLORS.textSecondary,
                    fontStyle: "italic",
                    marginTop: 10,
                  },
                ]}
              >
                No contact details available for this product.
              </Text>
            )}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Documents</Text>
        {renderPreview(product.invoice_url, "Purchase Invoice")}
        {renderPreview(product.warranty_card_url, "Warranty Card")}
        {!product.invoice_url && !product.warranty_card_url && (
          <Text style={styles.noDocsText}>No documents attached to this product.</Text>
        )}
      </View>

      {canModify && (
        <Button
          title="Delete Product"
          variant="danger"
          onPress={handleDelete}
          style={{ marginTop: 10, marginBottom: 30 }}
        />
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    padding: SPACING.m,
  },
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: SPACING.l,
  },
  name: {
    fontSize: 28,
    fontWeight: "bold",
    color: COLORS.text,
    width: "70%",
  },
  brand: {
    fontSize: 18,
    color: COLORS.textSecondary,
    marginBottom: SPACING.s,
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  statusText: {
    color: COLORS.white,
    fontWeight: "bold",
    fontSize: 14,
  },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 12,
    padding: SPACING.m,
    marginBottom: SPACING.m,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  label: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginBottom: 4,
  },
  value: {
    fontSize: 16,
    color: COLORS.text,
    fontWeight: "500",
    marginBottom: SPACING.m,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  invoiceImage: {
    width: "100%",
    height: 300,
    borderRadius: 8,
    backgroundColor: COLORS.background,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "600",
    marginBottom: SPACING.m,
  },
  section: {
    marginTop: SPACING.l,
    marginBottom: SPACING.s,
  },
  infoRow: {
    marginBottom: SPACING.m,
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.background,
  },
  actionText: {
    marginLeft: SPACING.m,
    fontSize: 16,
    color: COLORS.primary,
  },
  noDocsText: {
    color: COLORS.textSecondary,
    fontStyle: "italic",
    textAlign: "center",
    marginTop: SPACING.m,
  },
  previewContainer: {
    marginBottom: SPACING.l,
  },
  previewLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: COLORS.textSecondary,
    marginBottom: SPACING.s,
  },
  pdfPreviewContainer: {
    width: "100%",
    height: 200,
    borderRadius: 8,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    justifyContent: "center",
    alignItems: "center",
  },
  pdfPreviewText: {
    marginTop: SPACING.s,
    color: COLORS.text,
    fontWeight: "600",
    fontSize: 16,
  },
});
