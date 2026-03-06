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
  Maximize2,
} from "lucide-react-native";
import {
  COLORS,
  SPACING,
  RADIUS,
  SHADOW,
  WEB_MAX_WIDTH,
} from "../constants/theme";
import {
  placesService,
  ServiceCenter,
  PlaceDetails,
} from "../services/placesService";

// Helper function to calculate straight-line distance (in km) using Haversine formula
const getDistance = (
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
) => {
  const R = 6371;
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) *
      Math.cos(lat2 * (Math.PI / 180)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

const PLACES_BATCH_SIZE = 5;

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
  const [isMapExpanded, setIsMapExpanded] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PLACES_BATCH_SIZE);

  const mapRef = useRef<MapView>(null);
  const listRef = useRef<FlatList>(null);
  const [currentRegion, setCurrentRegion] = useState<Region | null>(null);

  const detailsCache = useRef<Map<string, PlaceDetails>>(new Map()).current;

  const cardTranslateY = useRef(new Animated.Value(400)).current;

  const dismissCard = useCallback(() => {
    Animated.timing(cardTranslateY, {
      toValue: 600,
      duration: 280,
      useNativeDriver: true,
    }).start(() => {
      setSelected(null);
      setDetails(null);
      cardTranslateY.setValue(400);
    });
  }, [cardTranslateY]);

  useEffect(() => {
    if (details) {
      cardTranslateY.setValue(400);
      Animated.spring(cardTranslateY, {
        toValue: 0,
        useNativeDriver: true,
        bounciness: 4,
      }).start();
    }
  }, [details, cardTranslateY]);

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) =>
        g.dy > 8 && Math.abs(g.dy) > Math.abs(g.dx),
      onMoveShouldSetPanResponderCapture: (_, g) =>
        g.dy > 8 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderMove: (_, g) => {
        if (g.dy > 0) cardTranslateY.setValue(g.dy);
      },
      onPanResponderRelease: (_, g) => {
        if (g.dy > 80 || g.vy > 0.8) {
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
          Animated.spring(cardTranslateY, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 6,
          }).start();
        }
      },
    }),
  ).current;

  useEffect(() => {
    setVisibleCount(Math.min(PLACES_BATCH_SIZE, centers.length));
  }, [centers.length]);

  useEffect(() => {
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== "granted") {
          setError(
            "Location permission is required to find nearby service centers.",
          );
          setLoading(false);
          return;
        }

        const servicesEnabled = await Location.hasServicesEnabledAsync();
        if (!servicesEnabled) {
          setError(
            "Location services are disabled on your device. Please enable them to continue.",
          );
          setLoading(false);
          return;
        }

        const MAX_RETRIES = 3;
        const RETRY_DELAY_MS = 2000;
        let loc: Location.LocationObject | null = null;

        for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
          try {
            loc = await Location.getLastKnownPositionAsync({});
          } catch (_) {
            // Intentionally ignored.
          }

          if (!loc) {
            try {
              loc = await Location.getCurrentPositionAsync({
                accuracy: Location.Accuracy.Lowest,
                timeInterval: 5000,
              });
            } catch (e: any) {
              console.log(
                `[ServiceCenterMap] Attempt ${attempt}/${MAX_RETRIES} failed:`,
                e.message,
              );
            }
          }

          if (loc) break;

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
          longitude,
        );

        const sortedResults = results
          .map((center) => ({
            ...center,
            distance: getDistance(latitude, longitude, center.lat, center.lng),
          }))
          .sort((a, b) => (a.distance || 0) - (b.distance || 0));

        setCenters(sortedResults);
      } catch (err: any) {
        console.log(
          "[ServiceCenterMap] Location unavailable, handled gracefully:",
          err.message,
        );

        const errMsg = err.message || "";
        if (
          errMsg.includes("Location provider is unavailable") ||
          errMsg.includes("location is unavailable")
        ) {
          setError(
            "Current location is temporarily unavailable. If you are on an emulator, set an active location (for example Mumbai) and retry.",
          );
        } else {
          setError(errMsg || "Failed to find service centers nearby.");
        }
      } finally {
        setLoading(false);
      }
    })();
  }, [brand, product]);

  const getDetailsWithCache = useCallback(
    async (placeId: string) => {
      const cached = detailsCache.get(placeId);
      if (cached) return cached;

      const fetched = await placesService.getDetails(placeId);
      detailsCache.set(placeId, fetched);
      return fetched;
    },
    [detailsCache],
  );

  const handleSelectCenter = async (
    center: ServiceCenter,
    fromMarker = false,
  ) => {
    setSelected(center);
    setDetails(null);
    setDetailsLoading(true);

    const targetRegion: Region = {
      latitude: center.lat,
      longitude: center.lng,
      latitudeDelta: 0.02,
      longitudeDelta: 0.02,
    };

    mapRef.current?.animateToRegion(targetRegion, 500);

    if (fromMarker) {
      const idx = centers.findIndex((c) => c.place_id === center.place_id);
      if (idx >= 0) {
        listRef.current?.scrollToIndex({
          index: idx,
          animated: true,
          viewPosition: 0,
        });
      }
    }

    try {
      const d = await getDetailsWithCache(center.place_id);
      setDetails(d);
    } catch (err) {
      console.warn("Failed to load place details:", err);
    } finally {
      setDetailsLoading(false);
    }
  };

  const openInMaps = (center: ServiceCenter) => {
    const url = Platform.select({
      ios: `maps:0,0?q=${center.lat},${center.lng}(${encodeURIComponent(center.name)})`,
      android: `geo:${center.lat},${center.lng}?q=${center.lat},${center.lng}(${encodeURIComponent(center.name)})`,
      default: `https://www.google.com/maps/search/?api=1&query=${center.lat},${center.lng}`,
    });
    Linking.openURL(url || "https://www.google.com/maps");
  };

  const openCenterWebsite = async (center: ServiceCenter) => {
    try {
      const d = await getDetailsWithCache(center.place_id);
      if (d.website) {
        await Linking.openURL(d.website);
      }
    } catch (err) {
      console.warn("Failed to open website:", err);
    }
  };

  const mapRegion: Region | undefined =
    userLat && userLng
      ? {
          latitude: userLat,
          longitude: userLng,
          latitudeDelta: 0.08,
          longitudeDelta: 0.08,
        }
      : undefined;

  const visibleCenters = centers.slice(0, visibleCount);
  const hasMoreCenters = visibleCount < centers.length;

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

  const renderMapMarkers = () => (
    <>
      {centers.map((center) => {
        return (
          <Marker
            key={center.place_id}
            coordinate={{ latitude: center.lat, longitude: center.lng }}
            title={center.name}
            description={center.address}
            pinColor={
              selected?.place_id === center.place_id
                ? COLORS.primary
                : "#E63946"
            }
            onPress={() => handleSelectCenter(center, true)}
          />
        );
      })}
    </>
  );

  const RatingBadge = ({
    rating,
    total,
  }: {
    rating: number | null;
    total?: number;
  }) => {
    if (!rating) return null;

    return (
      <View style={styles.ratingBadge}>
        <Star size={14} color="#F59E0B" fill="#F59E0B" />
        <Text style={styles.ratingText}>{rating.toFixed(1)}</Text>
        {total ? <Text style={styles.ratingCount}>({total})</Text> : null}
      </View>
    );
  };

  const CenterRow = ({ center }: { center: ServiceCenter }) => {
    const isSelected = selected?.place_id === center.place_id;

    return (
      <TouchableOpacity
        style={[styles.centerRow, isSelected && styles.centerRowSelected]}
        onPress={() => handleSelectCenter(center)}
        activeOpacity={0.75}
      >
        <View style={styles.centerRowMain}>
          <View style={styles.centerInfoBlock}>
            <Text style={styles.centerName} numberOfLines={1}>
              {center.name}
            </Text>

            <Text style={styles.centerAddress} numberOfLines={2}>
              {center.address}
            </Text>

            <View style={styles.centerMeta}>
              <RatingBadge
                rating={center.rating}
                total={center.user_ratings_total}
              />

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
                  <View
                    style={[
                      styles.openChip,
                      center.open_now ? styles.openChipBg : styles.closedChipBg,
                    ]}
                  >
                    <Text
                      style={[
                        styles.openChipText,
                        center.open_now ? styles.openText : styles.closedText,
                      ]}
                    >
                      {center.open_now ? "Open" : "Closed"}
                    </Text>
                  </View>
                </>
              )}
            </View>
          </View>

          <TouchableOpacity
            style={styles.directionBtn}
            onPress={() => openInMaps(center)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Navigation size={22} color={COLORS.primary} />
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={["top"]}>
        <StatusBar
          barStyle="dark-content"
          backgroundColor={COLORS.background}
        />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#F87171" />
          <Text style={styles.loadingText}>
            Finding service centers nearby...
          </Text>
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
        <StatusBar
          barStyle="dark-content"
          backgroundColor={COLORS.background}
        />
        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.backBtn}
          >
            <ChevronLeft size={22} color={COLORS.text} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Service Centers</Text>
          <View style={{ width: 40 }} />
        </View>

        <View style={styles.errorContainer}>
          <MapPin size={48} color="#7A8DA5" />
          <Text style={styles.errorTitle}>Could not load results</Text>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />

      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
        >
          <ChevronLeft size={22} color={COLORS.text} />
        </TouchableOpacity>

        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Service Centers</Text>
          <Text style={styles.headerSubtitle}>
            {brand} {product ? `· ${product}` : ""} · {centers.length} found
          </Text>
        </View>
      </View>

      {mapRegion && (
        <View style={styles.mapWrapper}>
          <View
            style={[
              styles.mapContainer,
              isMapExpanded && styles.mapContainerExpanded,
            ]}
          >
            <MapView
              ref={mapRef}
              provider={PROVIDER_GOOGLE}
              style={styles.map}
              initialRegion={mapRegion}
              showsUserLocation
              showsMyLocationButton={false}
              onRegionChangeComplete={(region) => setCurrentRegion(region)}
            >
              {renderMapMarkers()}
            </MapView>

            <TouchableOpacity
              style={styles.expandMapBtn}
              onPress={() => setIsMapExpanded((prev) => !prev)}
              activeOpacity={0.85}
            >
              <Maximize2 size={14} color={COLORS.white} />
              <Text style={styles.expandMapText}>
                {isMapExpanded ? "Collapse map" : "Expand map"}
              </Text>
            </TouchableOpacity>

            <View style={styles.mapControls}>
              <TouchableOpacity
                style={styles.mapControlBtn}
                onPress={() => handleZoom("in")}
              >
                <Plus size={18} color={COLORS.text} />
              </TouchableOpacity>
              <View style={styles.mapControlDivider} />
              <TouchableOpacity
                style={styles.mapControlBtn}
                onPress={() => handleZoom("out")}
              >
                <Minus size={18} color={COLORS.text} />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}

      <FlatList
        ref={listRef}
        data={visibleCenters}
        keyExtractor={(item) => item.place_id}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <MapPin size={48} color="#7A8DA5" />
            <Text style={styles.emptyTitle}>No service centers found</Text>
            <Text style={styles.emptyText}>
              Try searching in a larger area or with different keywords.
            </Text>
          </View>
        }
        renderItem={({ item }) => <CenterRow center={item} />}
        ListFooterComponent={
          <View style={styles.listFooterWrap}>
            {hasMoreCenters && (
              <TouchableOpacity
                style={styles.findMoreBtn}
                onPress={() =>
                  setVisibleCount((prev) =>
                    Math.min(prev + PLACES_BATCH_SIZE, centers.length),
                  )
                }
              >
                <Text style={styles.findMoreBtnText}>Find more places</Text>
              </TouchableOpacity>
            )}
            <View style={{ height: 20 }} />
          </View>
        }
      />

      {selected && (details || detailsLoading) && (
        <TouchableOpacity
          style={styles.detailBackdrop}
          activeOpacity={1}
          onPress={dismissCard}
        />
      )}

      {selected && details && (
        <Animated.View
          style={[
            styles.detailCard,
            { transform: [{ translateY: cardTranslateY }] },
          ]}
          {...panResponder.panHandlers}
        >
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
                onPress={() => Linking.openURL(details.website || "")}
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
                onPress={() => Linking.openURL(details.maps_url || "")}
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
                <Text key={i} style={styles.hourText}>
                  {h}
                </Text>
              ))}
            </View>
          )}
        </Animated.View>
      )}

      {selected && detailsLoading && (
        <View style={styles.detailCard}>
          <ActivityIndicator
            color={COLORS.primary}
            style={{ marginVertical: SPACING.m }}
          />
        </View>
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
  listFooterWrap: {
    paddingTop: SPACING.m,
  },
  findMoreBtn: {
    alignSelf: "center",
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.full,
    paddingHorizontal: 18,
    paddingVertical: 10,
    ...SHADOW.sm,
  },
  findMoreBtnText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: "700",
  },
  mapWrapper: {
    paddingHorizontal: SPACING.l,
    paddingTop: SPACING.m,
    paddingBottom: SPACING.s,
    maxWidth: WEB_MAX_WIDTH,
    width: "100%",
    alignSelf: "center",
  },
  mapContainer: {
    height: 190,
    width: "100%",
    borderRadius: RADIUS.l,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: COLORS.border,
    position: "relative",
    backgroundColor: COLORS.surface,
    ...SHADOW.md,
  },
  mapContainerExpanded: {
    height: 300,
  },
  map: {
    flex: 1,
  },
  expandMapBtn: {
    position: "absolute",
    top: 10,
    left: 10,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.68)",
    borderRadius: RADIUS.full,
    paddingHorizontal: 12,
    paddingVertical: 7,
    zIndex: 12,
  },
  expandMapText: {
    marginLeft: 6,
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.white,
  },
  mapControls: {
    position: "absolute",
    right: 12,
    bottom: 12,
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.m,
    overflow: "hidden",
    zIndex: 12,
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
  centerRow: {
    backgroundColor: COLORS.background,
    paddingVertical: SPACING.m,
    paddingHorizontal: SPACING.s,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  centerRowSelected: {
    backgroundColor: COLORS.primaryLight,
  },
  centerRowMain: {
    flexDirection: "row",
    alignItems: "center",
  },
  centerInfoBlock: {
    flex: 1,
    marginRight: SPACING.s,
  },
  centerName: {
    flex: 1,
    fontSize: 17,
    fontWeight: "700",
    color: COLORS.text,
    marginBottom: 4,
  },
  centerAddress: {
    fontSize: 13,
    color: COLORS.textSecondary,
    lineHeight: 20,
    marginBottom: 6,
  },
  centerMeta: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
  },
  ratingBadge: {
    flexDirection: "row",
    alignItems: "center",
  },
  ratingText: {
    fontSize: 16,
    fontWeight: "600",
    color: COLORS.text,
    marginLeft: 4,
  },
  ratingCount: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginLeft: 6,
  },
  dotSeparator: {
    fontSize: 14,
    color: COLORS.textTertiary,
    marginHorizontal: 6,
  },
  distanceText: {
    fontSize: 13,
    color: COLORS.textSecondary,
    fontWeight: "500",
  },
  openChip: {
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  openChipBg: {
    backgroundColor: "#E9F8EE",
  },
  closedChipBg: {
    backgroundColor: "#FEEDEE",
  },
  openChipText: {
    fontSize: 13,
    fontWeight: "700",
  },
  openText: {
    color: "#4ADE80",
  },
  closedText: {
    color: "#F87171",
  },
  directionBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#EEF4FF",
    alignItems: "center",
    justifyContent: "center",
  },
  detailBackdrop: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 20,
  },
  detailCard: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 22,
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
  detailCardHeader: {
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 12,
    paddingBottom: 16,
    marginHorizontal: -SPACING.l,
    paddingHorizontal: SPACING.l,
  },
  detailHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.border,
    alignSelf: "center",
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
    marginBottom: SPACING.m,
  },
  detailActionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    borderRadius: RADIUS.m,
    backgroundColor: COLORS.primaryLight,
    marginRight: 6,
  },
  detailActionText: {
    fontSize: 12,
    fontWeight: "600",
    color: COLORS.primary,
    marginLeft: 6,
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 4,
  },
  detailRowText: {
    marginLeft: 6,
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
