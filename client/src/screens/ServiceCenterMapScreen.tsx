import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  Linking,
  Platform,
  FlatList,
  StatusBar,
  Dimensions,
  Animated,
  PanResponder,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Location from "expo-location";
import MapView, { Marker, PROVIDER_GOOGLE, Region } from "react-native-maps";
import {
  ChevronLeft,
  MapPin,
  Star,
  Phone,
  Globe,
  Navigation,
  Clock,
  ExternalLink,
  Plus,
  Minus,
} from "lucide-react-native";
import { COLORS, SPACING, RADIUS, SHADOW, WEB_MAX_WIDTH } from "../constants/theme";
import {
  placesService,
  ServiceCenter,
  PlaceDetails,
} from "../services/placesService";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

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
  const mapRef = useRef<MapView>(null);
  const listRef = useRef<FlatList>(null);
  const [currentRegion, setCurrentRegion] = useState<Region | null>(null);

  // In-memory cache: place_id → PlaceDetails (persists for the lifetime of this screen)
  const detailsCache = useRef<Map<string, PlaceDetails>>(new Map()).current;

  // ─── Swipe-to-dismiss for detail card ─────────────────
  const cardTranslateY = useRef(new Animated.Value(400)).current;

  const dismissCard = useCallback(() => {
    Animated.timing(cardTranslateY, {
      toValue: 600,
      duration: 280,
      useNativeDriver: true,
    }).start(() => {
      setSelected(null);
      setDetails(null);
      cardTranslateY.setValue(400); // reset for next time
    });
  }, [cardTranslateY]);

  // Slide in whenever details arrive
  useEffect(() => {
    if (details) {
      cardTranslateY.setValue(400);
      Animated.spring(cardTranslateY, {
        toValue: 0,
        useNativeDriver: true,
        bounciness: 4,
      }).start();
    }
  }, [details]);

  const panResponder = useRef(
    PanResponder.create({
      // Only claim gesture when moving downward — this lets taps on buttons pass through
      onMoveShouldSetPanResponder: (_, g) => g.dy > 8 && Math.abs(g.dy) > Math.abs(g.dx),
      onMoveShouldSetPanResponderCapture: (_, g) => g.dy > 8 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderMove: (_, g) => {
        if (g.dy > 0) cardTranslateY.setValue(g.dy);
      },
      onPanResponderRelease: (_, g) => {
        if (g.dy > 80 || g.vy > 0.8) {
          // Dismiss
          Animated.timing(cardTranslateY, {
            toValue: 600,
            duration: 220,
            useNativeDriver: true,
          }).start(() => {
            setSelected(null);
            setDetails(null);
            cardTranslateY.setValue(400);
          });
        } else {
          // Snap back
          Animated.spring(cardTranslateY, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 6,
          }).start();
        }
      },
    })
  ).current;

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

        const servicesEnabled = await Location.hasServicesEnabledAsync();
        if (!servicesEnabled) {
          setError("Location services are disabled on your device. Please turn them on in your Settings to find nearby service centers.");
          setLoading(false);
          return;
        }

        // Retry helper — Android emulators often need a moment after the
        // location is set in Extended Controls before the GPS provider
        // starts reporting.  We try up to 3 times with a 2-second gap.
        const MAX_RETRIES = 3;
        const RETRY_DELAY_MS = 2000;
        let loc: Location.LocationObject | null = null;

        for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
          // 1. Try last-known position first (fast, never throws)
          try {
            loc = await Location.getLastKnownPositionAsync({});
          } catch (_) { /* swallow */ }

          // 2. Fall back to getCurrentPositionAsync with low accuracy + timeout
          if (!loc) {
            try {
              loc = await Location.getCurrentPositionAsync({
                accuracy: Location.Accuracy.Lowest,
                timeInterval: 5000,
              });
            } catch (e: any) {
              console.log(
                `[ServiceCenterMap] Attempt ${attempt}/${MAX_RETRIES} failed:`,
                e.message
              );
            }
          }

          if (loc) break; // success – stop retrying

          // Wait before the next attempt (skip wait on the last try)
          if (attempt < MAX_RETRIES) {
            await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
          }
        }

        if (!loc) {
          throw new Error("Location provider is unavailable after retries");
        }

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
          setError("Current location is temporarily unavailable. If you are on an emulator, please manually open the emulator location settings and set an active location (e.g. Mumbai) so the GPS can get a fix. After setting the location, go back to the previous screen and come back here to retry.");
        } else {
          setError(errMsg || "Failed to find service centers nearby.");
        }
      } finally {
        setLoading(false);
      }
    })();
  }, [brand, product]);

  // ─── Load details for selected center ─────────────────
  const handleSelectCenter = async (center: ServiceCenter, fromMarker = false) => {
    setSelected(center);
    setDetails(null);
    setDetailsLoading(true);

    // Pan the map to the selected center
    mapRef.current?.animateToRegion({
      latitude: center.lat,
      longitude: center.lng,
      latitudeDelta: 0.02,
      longitudeDelta: 0.02,
    }, 500);

    // Scroll list to the selected item if triggered from a marker
    if (fromMarker) {
      const idx = centers.findIndex(c => c.place_id === center.place_id);
      if (idx >= 0) listRef.current?.scrollToIndex({ index: idx, animated: true, viewPosition: 0 });
    }

    try {
      // ── Check cache first ─────────────────────────────────
      const cached = detailsCache.get(center.place_id);
      if (cached) {
        setDetails(cached);
        setDetailsLoading(false);
        return;
      }
      // ── Cache miss: fetch from API ──────────────────────────
      const d = await placesService.getDetails(center.place_id);
      detailsCache.set(center.place_id, d); // store in cache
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

  // ─── Compute initial map region ───────────────────────
  const mapRegion: Region | undefined = userLat && userLng ? {
    latitude: userLat,
    longitude: userLng,
    latitudeDelta: 0.08,
    longitudeDelta: 0.08,
  } : undefined;

  // ─── Zoom helpers ──────────────────────────────────────
  const handleZoom = (direction: "in" | "out") => {
    const region = currentRegion || mapRegion;
    if (!region) return;
    const factor = direction === "in" ? 0.5 : 2;
    const newRegion: Region = {
      ...region,
      latitudeDelta: region.latitudeDelta * factor,
      longitudeDelta: region.longitudeDelta * factor,
    };
    mapRef.current?.animateToRegion(newRegion, 300);
    setCurrentRegion(newRegion);
  };

  // ─── Open full map in Google Maps app ─────────────────
  const openMapInGoogleMaps = () => {
    const region = currentRegion || mapRegion;
    if (!region) return;
    const url = Platform.select({
      ios: `comgooglemaps://?center=${region.latitude},${region.longitude}&zoom=14`,
      android: `geo:${region.latitude},${region.longitude}?z=14`,
      default: `https://www.google.com/maps/@${region.latitude},${region.longitude},14z`,
    });
    Linking.openURL(url).catch(() => {
      // Fallback to web if app isn't installed
      Linking.openURL(`https://www.google.com/maps/@${region.latitude},${region.longitude},14z`);
    });
  };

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

      {/* ── Map Preview ────────────────────────────── */}
      {mapRegion && (
        <View style={styles.mapWrapper}>
          <View style={styles.mapContainer}>
            <MapView
              ref={mapRef}
              provider={PROVIDER_GOOGLE}
              style={styles.map}
              initialRegion={mapRegion}
              showsUserLocation
              showsMyLocationButton={false}
              onRegionChangeComplete={(region) => setCurrentRegion(region)}
            >
              {centers.map((center) => (
                <Marker
                  key={center.place_id}
                  coordinate={{ latitude: center.lat, longitude: center.lng }}
                  title={center.name}
                  description={center.address}
                  pinColor={selected?.place_id === center.place_id ? COLORS.primary : "#E63946"}
                  onPress={() => handleSelectCenter(center, true)}
                />
              ))}
            </MapView>

            {/* Zoom controls */}
            <View style={styles.mapControls}>
              <TouchableOpacity style={styles.mapControlBtn} onPress={() => handleZoom("in")}>
                <Plus size={18} color={COLORS.text} />
              </TouchableOpacity>
              <View style={styles.mapControlDivider} />
              <TouchableOpacity style={styles.mapControlBtn} onPress={() => handleZoom("out")}>
                <Minus size={18} color={COLORS.text} />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}

      {/* Centers List */}
      <FlatList
        ref={listRef}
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

      {/* Backdrop to dismiss detail card when tapping outside */}
      {(selected && (details || detailsLoading)) && (
        <TouchableOpacity
          style={styles.detailBackdrop}
          activeOpacity={1}
          onPress={dismissCard}
        />
      )}

      {/* Detail Card — swipe down anywhere on the card to dismiss */}
      {selected && details && (
        <Animated.View
          style={[styles.detailCard, { transform: [{ translateY: cardTranslateY }] }]}
          {...panResponder.panHandlers}
        >
          {/* Visual drag handle pill */}
          <View style={styles.detailCardHeader}>
            <View style={styles.detailHandle} />
          </View>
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
        </Animated.View>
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

  // Map
  mapWrapper: {
    paddingHorizontal: SPACING.l,
    paddingTop: SPACING.m,
    paddingBottom: SPACING.s,
    maxWidth: WEB_MAX_WIDTH,
    width: "100%",
    alignSelf: "center",
  },
  mapContainer: {
    height: 200,
    width: "100%",
    borderRadius: RADIUS.l,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: COLORS.border,
    position: "relative",
    backgroundColor: COLORS.surface,
    ...SHADOW.md,
  },
  map: {
    flex: 1,
  },
  // tap overlay — sits on top of the map but below zoom controls
  // so that tapping blank map areas triggers openMapInGoogleMaps
  mapTapOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1,
  },
  // Zoom control pill
  mapControls: {
    position: "absolute",
    right: 12,
    bottom: 12,
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.m,
    overflow: "hidden",
    zIndex: 10,
    ...SHADOW.md,
  },
  mapControlBtn: {
    width: 38,
    height: 38,
    justifyContent: "center",
    alignItems: "center",
  },
  mapControlDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginHorizontal: 6,
  },
  // Open in Maps badge
  openInMapsBtn: {
    position: "absolute",
    top: 10,
    right: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(0,0,0,0.65)",
    borderRadius: RADIUS.full,
    paddingHorizontal: 12,
    paddingVertical: 6,
    zIndex: 10,
  },
  openInMapsText: {
    fontSize: 12,
    fontWeight: "600",
    color: COLORS.white,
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

  // Dismiss backdrop behind the detail card
  detailBackdrop: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 8,
  },

  // Detail card header row - large grab zone for swipe dismiss
  detailCardHeader: {
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 12,
    paddingBottom: 16,
    marginHorizontal: -SPACING.l, // stretch edge-to-edge
    paddingHorizontal: SPACING.l,
  },
  detailCloseBtn: {
    position: "absolute",
    right: 0,
    top: -4,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.surface,
    justifyContent: "center",
    alignItems: "center",
  },
  detailCloseBtnText: {
    fontSize: 14,
    color: COLORS.textSecondary,
    fontWeight: "600",
    lineHeight: 16,
  },
});
