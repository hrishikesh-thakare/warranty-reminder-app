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
import { COLORS, SPACING, RADIUS, SHADOW, WEB_MAX_WIDTH } from "../constants/theme";
import { Phone, Globe, MapPin, ChevronDown, ChevronUp, Headphones, Mail } from "lucide-react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Button } from "../components/ui/Button";

export const ServiceDirectoryScreen = () => {
  const [contacts, setContacts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});

  const toggleSection = (title: string) => {
    setCollapsedSections((prev) => ({ ...prev, [title]: !prev[title] }));
  };

  const loadContacts = async (showLoading = true) => {
    if (showLoading) setLoading(true);
    try {
      const user = auth.currentUser;
      if (!user) {
        setLoading(false);
        return;
      }

      // Get user's products first to filter contacts properly
      const userDoc = await getDoc(doc(db, "users", user.uid));
      const familyId = userDoc.exists() ? userDoc.data().family_id : null;

      let productIds: string[] = [];
      if (familyId) {
        const productsQ = query(collection(db, "products"), where("family_id", "==", familyId));
        const productsSnap = await getDocs(productsQ);
        productIds = productsSnap.docs.map((d) => d.id);
      } else {
        const productsQ = query(collection(db, "products"), where("user_id", "==", user.uid));
        const productsSnap = await getDocs(productsQ);
        productIds = productsSnap.docs.map((d) => d.id);
      }

      if (productIds.length === 0) {
        setContacts([]);
        setLoading(false);
        setRefreshing(false);
        return;
      }

      // Fetch service contacts for user's products only
      const allContacts: any[] = [];
      // Firestore 'in' queries support max 30 values
      const chunks = [];
      for (let i = 0; i < productIds.length; i += 30) {
        chunks.push(productIds.slice(i, i + 30));
      }

      for (const chunk of chunks) {
        const q = query(collection(db, "service_contacts"), where("product_id", "in", chunk));
        const snap = await getDocs(q);
        snap.docs.forEach((d) => allContacts.push({ id: d.id, ...d.data() }));
      }

      const filteredData = allContacts.filter(
        (item: any) =>
          (item.phone && item.phone.trim().length > 0) ||
          (item.website && item.website.trim().length > 0) ||
          (item.email && item.email.trim().length > 0) ||
          (item.address && item.address.trim().length > 0)
      );

      const contactsWithProducts = await Promise.all(
        filteredData.map(async (item: any) => {
          try {
            const productDoc = await getDoc(doc(db, "products", item.product_id));
            const product = productDoc.exists() ? { id: productDoc.id, ...productDoc.data() } : null;
            return { ...item, products: product, added_by_email: (product as any)?.added_by_email };
          } catch (e) {
            return { ...item, products: null };
          }
        })
      );

      setContacts(contactsWithProducts);
    } catch (error: any) {
      Alert.alert("Error", error.message || "Failed to load contacts.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const findNearbyServiceCenters = () => {
    // Open Google Maps with a generic query for service centers
    const schema = Platform.select({ ios: 'maps:0,0?q=', android: 'geo:0,0?q=' });
    const latLng = '';
    const label = 'Authorized Service Centers';
    const query = 'electronics service center';
    const url = Platform.select({
      ios: `${schema}${label}@${latLng}`,
      android: `${schema}${query}`
    });

    if (url) {
      Linking.openURL(url);
    } else {
      Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${query}`);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadContacts(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadContacts();
    }, [])
  );

  const groupedContacts = React.useMemo(() => {
    const userEmail = auth.currentUser?.email;
    const myContacts = contacts.filter((p) => !p.added_by_email || p.added_by_email === userEmail);
    const sharedContacts = contacts.filter((p) => p.added_by_email && p.added_by_email !== userEmail);

    const sections = [];
    if (myContacts.length > 0) {
      sections.push({
        title: "My Service Contacts",
        data: collapsedSections["My Service Contacts"] ? [] : myContacts,
      });
    }

    const sharedGroups = sharedContacts.reduce((acc, contact) => {
      const email = contact.added_by_email as string;
      if (!acc[email]) acc[email] = [];
      acc[email].push(contact);
      return acc;
    }, {} as Record<string, any[]>);

    Object.entries(sharedGroups).forEach(([email, data]) => {
      const title = `Added by ${email}`;
      sections.push({ title, data: collapsedSections[title] ? [] : data });
    });

    return sections;
  }, [contacts, collapsedSections]);

  const openLink = (url: string) => {
    Linking.openURL(url.startsWith("http") ? url : `https://${url}`);
  };

  const renderItem = ({ item }: { item: any }) => (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.brandIcon}>
          <Headphones size={18} color={COLORS.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.manufacturer}>{item.manufacturer || item.products?.brand}</Text>
          <Text style={styles.productName}>{item.products?.name}</Text>
        </View>
      </View>

      <View style={styles.actions}>
        {item.phone && (
          <TouchableOpacity style={styles.actionButton} onPress={() => Linking.openURL(`tel:${item.phone}`)}>
            <Phone size={16} color={COLORS.primary} />
            <Text style={styles.actionText}>Call</Text>
          </TouchableOpacity>
        )}
        {item.email && (
          <TouchableOpacity style={styles.actionButton} onPress={() => Linking.openURL(`mailto:${item.email}`)}>
            <Mail size={16} color={COLORS.primary} />
            <Text style={styles.actionText}>Email</Text>
          </TouchableOpacity>
        )}
        {item.website && (
          <TouchableOpacity style={styles.actionButton} onPress={() => openLink(item.website)}>
            <Globe size={16} color={COLORS.primary} />
            <Text style={styles.actionText}>Website</Text>
          </TouchableOpacity>
        )}
        {item.address && (
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => {
              const url = Platform.select({
                ios: `maps:0,0?q=${item.address}`,
                android: `geo:0,0?q=${item.address}`,
                default: `https://maps.google.com/?q=${encodeURIComponent(item.address)}`,
              });
              if (url) Linking.openURL(url);
            }}
          >
            <MapPin size={16} color={COLORS.primary} />
            <Text style={styles.actionText}>Map</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <View style={styles.header}>
        <Text style={styles.title}>Service Directory</Text>
        <Text style={styles.subtitle}>{contacts.length} contacts</Text>
      </View>
      <View style={{ padding: SPACING.l, paddingBottom: 0 }}>
        <Button
          title="Find Nearby Service Centers"
          onPress={findNearbyServiceCenters}
          icon={<MapPin size={18} color={COLORS.white} />}
        />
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
            <TouchableOpacity style={styles.sectionHeaderContainer} onPress={() => toggleSection(title)} activeOpacity={0.7}>
              <Text style={styles.sectionHeader}>{title}</Text>
              {collapsedSections[title] ? (
                <ChevronDown size={18} color={COLORS.textSecondary} />
              ) : (
                <ChevronUp size={18} color={COLORS.textSecondary} />
              )}
            </TouchableOpacity>
          )}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.primary} />
          }
          ListEmptyComponent={
            <View style={styles.centered}>
              <Headphones size={40} color={COLORS.textTertiary} />
              <Text style={styles.emptyText}>No service contacts yet</Text>
              <Text style={styles.emptySubtext}>Add support info when creating products</Text>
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
    paddingHorizontal: SPACING.l,
    paddingVertical: SPACING.m,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: COLORS.background,
  },
  title: {
    fontSize: 24,
    fontWeight: "700",
    color: COLORS.text,
  },
  subtitle: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  list: {
    padding: SPACING.l,
    maxWidth: WEB_MAX_WIDTH,
    width: "100%",
    alignSelf: "center",
  },
  sectionHeaderContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: SPACING.s,
    marginTop: SPACING.s,
    marginBottom: SPACING.s,
  },
  sectionHeader: {
    fontSize: 15,
    fontWeight: "600",
    color: COLORS.text,
  },
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingTop: SPACING.xl * 2,
    gap: SPACING.s,
  },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.l,
    padding: SPACING.m,
    marginBottom: SPACING.s,
    ...SHADOW.sm,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: SPACING.m,
  },
  brandIcon: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.m,
    backgroundColor: COLORS.primaryLight,
    justifyContent: "center",
    alignItems: "center",
    marginRight: SPACING.m,
  },
  manufacturer: {
    fontSize: 16,
    fontWeight: "600",
    color: COLORS.text,
  },
  productName: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  actions: {
    flexDirection: "row",
    gap: SPACING.s,
  },
  actionButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.surface,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: RADIUS.m,
    gap: 6,
  },
  actionText: {
    color: COLORS.primary,
    fontWeight: "500",
    fontSize: 13,
  },
  emptyText: {
    fontSize: 16,
    fontWeight: "600",
    color: COLORS.text,
  },
  emptySubtext: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
});
