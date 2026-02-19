import React, { useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Linking,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { supabase } from "../services/supabase";
import { ServiceContact } from "../types";
import { COLORS, SPACING } from "../constants/theme";
import { Phone, Globe } from "lucide-react-native";
import { useFocusEffect } from "@react-navigation/native";

export const ServiceDirectoryScreen = () => {
  const [contacts, setContacts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadContacts = async (showLoading = true) => {
    if (showLoading) setLoading(true);
    try {
      // Join with products to get product name
      const { data, error } = await supabase.from("service_contacts").select(`
          *,
          products (name, brand)
        `);

      if (error) throw error;
      setContacts(data || []);
    } catch (error) {
      console.error(error);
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

  const openLink = (url: string) => {
    Linking.openURL(url.startsWith("http") ? url : `https://${url}`);
  };

  const callPhone = (phone: string) => {
    Linking.openURL(`tel:${phone}`);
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
        <FlatList
          data={contacts}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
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
    gap: SPACING.m,
  },
  actionButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.background,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
  },
  actionText: {
    marginLeft: 8,
    color: COLORS.primary,
    fontWeight: "500",
  },
});
