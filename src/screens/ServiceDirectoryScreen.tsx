import React, { useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  SectionList,
  TouchableOpacity,
  Linking,
  ActivityIndicator,
  RefreshControl,
  Platform,
  Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { db, auth } from "../services/firebase";
import { collection, getDocs, query, where, getDoc, doc } from "firebase/firestore";
import { ServiceContact } from "../types";
import { COLORS, SPACING } from "../constants/theme";
import { Phone, Globe, MapPin, ChevronDown, ChevronUp } from "lucide-react-native";
import { useFocusEffect } from "@react-navigation/native";

export const ServiceDirectoryScreen = () => {
  const [contacts, setContacts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});

  const toggleSection = (title: string) => {
    setCollapsedSections((prev) => ({
      ...prev,
      [title]: !prev[title],
    }));
  };

  const loadContacts = async (showLoading = true) => {
    if (showLoading) setLoading(true);
    console.log("[DEBUG] Starting loadContacts...");
    try {
      const user = auth.currentUser;
      if (!user) {
        console.log("[DEBUG] No current user found in loadContacts");
        setLoading(false);
        return;
      }

      // In Firestore, we have to get service_contacts and join manually if needed
      const querySnapshot = await getDocs(collection(db, "service_contacts"));
      const data = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));

      const filteredData = (data || []).filter((item: any) =>
        (item.phone && item.phone.trim().length > 0) ||
        (item.website && item.website.trim().length > 0) ||
        (item.address && item.address.trim().length > 0)
      );

      // Join with products (simplified for now)
      const contactsWithProducts = await Promise.all(
        filteredData.map(async (item: any) => {
          try {
            const productDoc = await getDoc(doc(db, "products", item.product_id));
            const product = productDoc.exists() ? { id: productDoc.id, ...productDoc.data() } : null;

            if (!product) return { ...item, products: null };

            return {
              ...item,
              products: product,
              added_by_email: (product as any).added_by_email
            };
          } catch (e) {
            console.warn("[DEBUG] Error fetching product for contact:", item.product_id, e);
            return { ...item, products: null };
          }
        })
      );

      console.log("[DEBUG] loadContacts success, count:", contactsWithProducts.length);
      setContacts(contactsWithProducts);
    } catch (error: any) {
      console.error("[DEBUG] ServiceDirectory loadContacts error:", error);
      Alert.alert("Database Error", error.message || "Failed to load service contacts.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadContacts(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadContacts();
    }, []),
  );

  const groupedContacts = React.useMemo(() => {
    const userEmail = auth.currentUser?.email;
    const myContacts = contacts.filter(
      (p) => !p.added_by_email || p.added_by_email === userEmail
    );
    const sharedContacts = contacts.filter(
      (p) => p.added_by_email && p.added_by_email !== userEmail
    );

    const sections = [];

    if (myContacts.length > 0) {
      sections.push({
        title: "My Service Contacts",
        data: collapsedSections["My Service Contacts"] ? [] : myContacts,
      });
    }

    const sharedGroups = sharedContacts.reduce(
      (acc, contact) => {
        const email = contact.added_by_email as string;
        if (!acc[email]) acc[email] = [];
        acc[email].push(contact);
        return acc;
      },
      {} as Record<string, any[]>,
    );

    Object.entries(sharedGroups).forEach(([email, data]) => {
      const title = `Added by ${email}`;
      sections.push({
        title,
        data: collapsedSections[title] ? [] : data,
      });
    });

    return sections;
  }, [contacts, collapsedSections]);

  const openLink = (url: string) => {
    Linking.openURL(url.startsWith("http") ? url : `https://${url}`);
  };

  const callPhone = (phone: string) => {
    Linking.openURL(`tel:${phone}`);
  };

  const openMap = (address: string) => {
    const url = Platform.select({
      ios: `maps:0,0?q=${address}`,
      android: `geo:0,0?q=${address}`,
    });
    if (url) {
      Linking.openURL(url).catch(() =>
        Alert.alert("Error", "Could not open maps"),
      );
    }
  };

  const renderItem = ({ item }: { item: any }) => (
    <View style={styles.card}>
      <Text style={styles.manufacturer}>
        {item.manufacturer || item.products?.brand}
      </Text>
      <Text style={styles.productName}>For: {item.products?.name}</Text>

      <View style={styles.actions}>
        {item.phone && (
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => callPhone(item.phone)}
          >
            <Phone size={18} color={COLORS.primary} />
            <Text style={styles.actionText}>Call</Text>
          </TouchableOpacity>
        )}
        {item.website && (
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => openLink(item.website)}
          >
            <Globe size={18} color={COLORS.primary} />
            <Text style={styles.actionText}>Visit Site</Text>
          </TouchableOpacity>
        )}
        {item.address && (
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => {
              if (item.address) openMap(item.address);
            }}
          >
            <MapPin size={18} color={COLORS.primary} />
            <Text style={styles.actionText}>Location</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <View style={styles.header}>
        <Text style={styles.title}>Service Directory</Text>
      </View>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : (
        <SectionList
          sections={groupedContacts}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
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
              colors={[COLORS.primary]}
              tintColor={COLORS.primary}
            />
          }
          ListEmptyComponent={
            <View style={styles.centered}>
              <Text>No service contacts found.</Text>
            </View>
          }
        />
      )}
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
    backgroundColor: COLORS.background,
  },
  title: {
    fontSize: 28,
    fontWeight: "bold",
    color: COLORS.text,
  },
  list: {
    padding: SPACING.m,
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
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 50,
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
  manufacturer: {
    fontSize: 18,
    fontWeight: "bold",
    color: COLORS.text,
  },
  productName: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginBottom: SPACING.m,
  },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  actionButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.background,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    minWidth: 80,
  },
  actionText: {
    marginLeft: 8,
    color: COLORS.primary,
    fontWeight: "500",
  },
});
