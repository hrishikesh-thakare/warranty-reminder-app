import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  Alert,
  TouchableOpacity,
  Linking,
  Platform,
  FlatList,
  StatusBar,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Location from "expo-location";
import {
  ChevronLeft,
  MapPin,
  Star,
  Phone,
  Globe,
  Navigation,
  Clock,
  ExternalLink,
} from "lucide-react-native";
import { COLORS, SPACING, RADIUS, SHADOW, WEB_MAX_WIDTH } from "../constants/theme";
import {
  placesService,
  ServiceCenter,
  PlaceDetails,
} from "../services/placesService";

// Helper function to calculate straight-line distance (in km) using Haversine formula
const getDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const R = 6371; // Radius of the earth in km
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const d = R * c;
  return d;
};

// ─── Main Screen ────────────────────────────────────────

export const ServiceCenterMapScreen = ({ navigation, route }: any) => {
  const brand: string = route.params?.brand || "";
  const product: string = route.params?.product || "";

  const [loading, setLoading] = useState(true);
  const [centers, setCenters] = useState<ServiceCenter[]>([]);
  const [userLat, setUserLat] = useState<number | null>(null);
  const [userLng, setUserLng] = useState<number | null>(null);
  const [selected, setSelected] = useState<ServiceCenter | null>(null);
  const [details, setDetails] = useState<PlaceDetails | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // ─── Load location & fetch centers ────────────────────
  useEffect(() => {
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== "granted") {
          setError("Location permission is required to find nearby service centers.");
          setLoading(false);
          return;
        }

        const loc = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        const { latitude, longitude } = loc.coords;
        setUserLat(latitude);
        setUserLng(longitude);

        const results = await placesService.findNearby(
          brand,
          product,
          latitude,
          longitude
        );

        // Calculate distance for each and sort
        const sortedResults = results.map(center => {
          center.distance = getDistance(latitude, longitude, center.lat, center.lng);
          return center;
        }).sort((a, b) => (a.distance || 0) - (b.distance || 0));

        setCenters(sortedResults);
      } catch (err: any) {
        console.log("[ServiceCenterMap] Location unavailable, handled gracefully:", err.message);

        // Make the error user friendly
        const errMsg = err.message || "";
        if (errMsg.includes("Location provider is unavailable") || errMsg.includes("location is unavailable")) {
          setError("Location services are disabled on your device. Please turn them on in your Settings to find nearby service centers.");
        } else {
          setError(errMsg || "Failed to find service centers nearby.");
        }
      } finally {
        setLoading(false);
      }
    })();
  }, [brand, product]);

  // ─── Load details for selected center ─────────────────
  const handleSelectCenter = async (center: ServiceCenter) => {
    setSelected(center);
    setDetails(null);
    setDetailsLoading(true);
    try {
      const d = await placesService.getDetails(center.place_id);
      setDetails(d);
    } catch (err) {
      console.warn("Failed to load place details:", err);
    } finally {
      setDetailsLoading(false);
    }
  };

  // ─── Open in Maps ─────────────────────────────────────
  const openInMaps = (center: ServiceCenter) => {
    const url = Platform.select({
      ios: `maps:0,0?q=${center.lat},${center.lng}(${encodeURIComponent(center.name)})`,
      android: `geo:${center.lat},${center.lng}?q=${center.lat},${center.lng}(${encodeURIComponent(center.name)})`,
      default: `https://www.google.com/maps/search/?api=1&query=${center.lat},${center.lng}`,
    });
    Linking.openURL(url);
  };

  // ─── Rating Stars ─────────────────────────────────────
  const RatingBadge = ({ rating, total }: { rating: number | null; total?: number }) => {
    if (!rating) return null;
    return (
      <View style={styles.ratingBadge}>
        <Star size={14} color="#F59E0B" fill="#F59E0B" />
        <Text style={styles.ratingText}>{rating.toFixed(1)}</Text>
        {total ? <Text style={styles.ratingCount}>({total})</Text> : null}
      </View>
    );
  };

  // ─── Center Card ──────────────────────────────────────
  const CenterCard = ({ center }: { center: ServiceCenter }) => {
    const isSelected = selected?.place_id === center.place_id;
    return (
      <TouchableOpacity
        style={[styles.centerCard, isSelected && styles.centerCardSelected]}
        onPress={() => handleSelectCenter(center)}
        activeOpacity={0.7}
      >
        <View style={styles.centerCardIcon}>
          <MapPin size={20} color={COLORS.primary} />
        </View>
        <View style={styles.centerCardContent}>
          <Text style={styles.centerName} numberOfLines={1}>
            {center.name}
          </Text>
          <Text style={styles.centerAddress} numberOfLines={2}>
            {center.address}
          </Text>
          <View style={styles.centerMeta}>
            <RatingBadge rating={center.rating} total={center.user_ratings_total} />

            {center.distance !== undefined && (
              <>
                <Text style={styles.dotSeparator}>•</Text>
                <Text style={styles.distanceText}>
                  {center.distance < 1
                    ? `${Math.round(center.distance * 1000)} m`
                    : `${center.distance.toFixed(1)} km`}
                </Text>
              </>
            )}

            {center.open_now !== null && (
              <>
                <Text style={styles.dotSeparator}>•</Text>
                <View style={[styles.statusBadge, center.open_now ? styles.openBadge : styles.closedBadge]}>
                  <Text style={[styles.statusText, center.open_now ? styles.openText : styles.closedText]}>
                    {center.open_now ? "Open" : "Closed"}
                  </Text>
                </View>
              </>
            )}
          </View>
        </View>
        <TouchableOpacity style={styles.directionBtn} onPress={() => openInMaps(center)}>
          <Navigation size={18} color={COLORS.primary} />
        </TouchableOpacity>
      </TouchableOpacity>
    );
  };

  // ─── Render ───────────────────────────────────────────

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={["top"]}>
        <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Finding service centers nearby...</Text>
          <Text style={styles.loadingSubtext}>
            Searching for {brand} {product} service centers
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (error) {
    return (
      <SafeAreaView style={styles.container} edges={["top"]}>
        <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
            <ChevronLeft size={22} color={COLORS.text} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Service Centers</Text>
          <View style={{ width: 40 }} />
        </View>
        <View style={styles.errorContainer}>
          <MapPin size={48} color={COLORS.textTertiary} />
          <Text style={styles.errorTitle}>Could not load results</Text>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <ChevronLeft size={22} color={COLORS.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Service Centers</Text>
          <Text style={styles.headerSubtitle}>
            {brand} {product ? `· ${product}` : ""} · {centers.length} found
          </Text>
        </View>
      </View>

      {/* Centers List */}
      <FlatList
        data={centers}
        keyExtractor={(item) => item.place_id}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <MapPin size={48} color={COLORS.textTertiary} />
            <Text style={styles.emptyTitle}>No service centers found</Text>
            <Text style={styles.emptyText}>
              Try searching in a larger area or with different keywords.
            </Text>
          </View>
        }
        renderItem={({ item }) => <CenterCard center={item} />}
        ListFooterComponent={<View style={{ height: 20 }} />}
      />

      {/* Detail Card (when a center is selected) */}
      {selected && details && (
        <View style={styles.detailCard}>
          <View style={styles.detailHandle} />
          <Text style={styles.detailName}>{details.name}</Text>
          <Text style={styles.detailAddress}>{details.address}</Text>

          <View style={styles.detailActions}>
            {details.phone && (
              <TouchableOpacity
                style={styles.detailActionBtn}
                onPress={() => Linking.openURL(`tel:${details.phone}`)}
              >
                <Phone size={18} color={COLORS.primary} />
                <Text style={styles.detailActionText}>Call</Text>
              </TouchableOpacity>
            )}
            {details.website && (
              <TouchableOpacity
                style={styles.detailActionBtn}
                onPress={() => Linking.openURL(details.website!)}
              >
                <Globe size={18} color={COLORS.primary} />
                <Text style={styles.detailActionText}>Website</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.detailActionBtn}
              onPress={() => openInMaps(selected)}
            >
              <Navigation size={18} color={COLORS.primary} />
              <Text style={styles.detailActionText}>Directions</Text>
            </TouchableOpacity>
            {details.maps_url && (
              <TouchableOpacity
                style={styles.detailActionBtn}
                onPress={() => Linking.openURL(details.maps_url!)}
              >
                <ExternalLink size={18} color={COLORS.primary} />
                <Text style={styles.detailActionText}>Google Maps</Text>
              </TouchableOpacity>
            )}
          </View>

          {details.rating && (
            <View style={styles.detailRow}>
              <Star size={16} color="#F59E0B" fill="#F59E0B" />
              <Text style={styles.detailRowText}>
                {details.rating.toFixed(1)} rating
              </Text>
            </View>
          )}

          {details.hours.length > 0 && (
            <View style={styles.hoursSection}>
              <View style={styles.detailRow}>
                <Clock size={16} color={COLORS.textSecondary} />
                <Text style={styles.detailRowText}>Hours</Text>
              </View>
              {details.hours.map((h, i) => (
                <Text key={i} style={styles.hourText}>{h}</Text>
              ))}
            </View>
          )}
        </View>
      )}

      {selected && detailsLoading && (
        <View style={styles.detailCard}>
          <ActivityIndicator color={COLORS.primary} style={{ marginVertical: SPACING.m }} />
        </View>
      )}
    </SafeAreaView>
  );
};

// ─── Styles ─────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: SPACING.l,
    paddingVertical: SPACING.m,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: COLORS.background,
  },
  backBtn: {
    padding: SPACING.s,
    marginRight: SPACING.s,
    marginLeft: -SPACING.s,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: COLORS.text,
  },
  headerSubtitle: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  listContent: {
    padding: SPACING.l,
    maxWidth: WEB_MAX_WIDTH,
    width: "100%",
    alignSelf: "center",
  },

  // Loading
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: SPACING.xl,
  },
  loadingText: {
    fontSize: 16,
    fontWeight: "600",
    color: COLORS.text,
    marginTop: SPACING.m,
  },
  loadingSubtext: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 4,
  },

  // Error
  errorContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: SPACING.xl,
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: COLORS.text,
    marginTop: SPACING.m,
  },
  errorText: {
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: "center",
    marginTop: SPACING.s,
    lineHeight: 20,
  },

  // Empty
  emptyContainer: {
    alignItems: "center",
    paddingVertical: SPACING.xxl,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: COLORS.text,
    marginTop: SPACING.m,
  },
  emptyText: {
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: "center",
    marginTop: SPACING.s,
  },

  // Center Card
  centerCard: {
    flexDirection: "row",
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.l,
    padding: SPACING.m,
    marginBottom: SPACING.m,
    ...SHADOW.sm,
    alignItems: "center",
  },
  centerCardSelected: {
    borderWidth: 2,
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primaryLight,
  },
  centerCardIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.primaryLight,
    justifyContent: "center",
    alignItems: "center",
    marginRight: SPACING.m,
  },
  centerCardContent: {
    flex: 1,
  },
  centerName: {
    fontSize: 15,
    fontWeight: "700",
    color: COLORS.text,
    marginBottom: 2,
  },
  centerAddress: {
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 18,
    marginBottom: 4,
  },
  centerMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.s,
  },
  ratingBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  ratingText: {
    fontSize: 13,
    fontWeight: "600",
    color: COLORS.text,
  },
  ratingCount: {
    fontSize: 11,
    color: COLORS.textTertiary,
  },
  dotSeparator: {
    fontSize: 14,
    color: COLORS.textTertiary,
  },
  distanceText: {
    fontSize: 13,
    color: COLORS.textSecondary,
    fontWeight: "500",
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  openBadge: {
    backgroundColor: COLORS.successLight,
  },
  closedBadge: {
    backgroundColor: COLORS.dangerLight,
  },
  statusText: {
    fontSize: 11,
    fontWeight: "600",
  },
  openText: {
    color: COLORS.success,
  },
  closedText: {
    color: COLORS.danger,
  },
  directionBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.primaryLight,
    justifyContent: "center",
    alignItems: "center",
    marginLeft: SPACING.s,
  },

  // Detail Card (bottom)
  detailCard: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: COLORS.card,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: SPACING.l,
    paddingBottom: Platform.OS === "ios" ? 40 : SPACING.l,
    maxWidth: WEB_MAX_WIDTH,
    alignSelf: "center",
    width: "100%",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 10,
  },
  detailHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.border,
    alignSelf: "center",
    marginBottom: SPACING.m,
  },
  detailName: {
    fontSize: 18,
    fontWeight: "700",
    color: COLORS.text,
    marginBottom: 4,
  },
  detailAddress: {
    fontSize: 13,
    color: COLORS.textSecondary,
    lineHeight: 20,
    marginBottom: SPACING.m,
  },
  detailActions: {
    flexDirection: "row",
    gap: SPACING.s,
    marginBottom: SPACING.m,
  },
  detailActionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: RADIUS.m,
    backgroundColor: COLORS.primaryLight,
  },
  detailActionText: {
    fontSize: 12,
    fontWeight: "600",
    color: COLORS.primary,
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 4,
  },
  detailRowText: {
    fontSize: 14,
    color: COLORS.text,
    fontWeight: "500",
  },
  hoursSection: {
    marginTop: SPACING.s,
  },
  hourText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginLeft: 22,
    lineHeight: 20,
  },
});
