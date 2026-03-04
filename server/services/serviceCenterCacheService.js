/**
 * Service Center Cache Service
 *
 * Uses Google Places API to find brand service centers near a location.
 * Results are cached in Firestore `brand_service_centers` collection.
 * Cache auto-refreshes after 180 days.
 */

const { db } = require("../firebase-admin");
const fetch = require("node-fetch");

const CACHE_COLLECTION = "brand_service_centers";
const CACHE_TTL_DAYS = 180;
const MAPS_API_KEY = process.env.GOOGLE_MAPS_API_KEY;

/**
 * Normalize brand name (lowercase, trimmed).
 */
function normalizeBrand(brand) {
    return brand.trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Normalize city name (lowercase, trimmed).
 */
function normalizeCity(city) {
    return city.trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Check if cached records for this brand+city are still fresh.
 * Returns the cached data if fresh, or null if stale/missing.
 */
async function getCachedCenters(brand, city) {
    const normalizedBrand = normalizeBrand(brand);
    const normalizedCity = normalizeCity(city);

    const snapshot = await db
        .collection(CACHE_COLLECTION)
        .where("brand", "==", normalizedBrand)
        .where("city", "==", normalizedCity)
        .get();

    if (snapshot.empty) return null;

    // Check freshness of the first record
    const firstDoc = snapshot.docs[0].data();
    const lastUpdated = firstDoc.last_updated?.toDate
        ? firstDoc.last_updated.toDate()
        : new Date(firstDoc.last_updated || 0);

    const ageInDays = (Date.now() - lastUpdated.getTime()) / (1000 * 60 * 60 * 24);

    if (ageInDays >= CACHE_TTL_DAYS) return null;

    // All fresh — return cached results
    return snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
    }));
}

/**
 * Fetch service centers from Google Places Text Search API.
 */
async function fetchFromPlaces(brand, city, lat, lng) {
    if (!MAPS_API_KEY) {
        console.warn("[ServiceCenterCache] No GOOGLE_MAPS_API_KEY configured");
        return [];
    }

    const searchQuery = `${brand} authorized service center in ${city}`;

    const url = new URL(
        "https://maps.googleapis.com/maps/api/place/textsearch/json"
    );
    url.searchParams.set("query", searchQuery);
    if (lat && lng) {
        url.searchParams.set("location", `${lat},${lng}`);
        url.searchParams.set("radius", "15000"); // 15km radius
    }
    url.searchParams.set("key", MAPS_API_KEY);

    try {
        const response = await fetch(url.toString());
        const data = await response.json();

        if (data.status !== "OK" && data.status !== "ZERO_RESULTS") {
            console.error("[ServiceCenterCache] Places API error:", data.status, data.error_message);
            return [];
        }

        return (data.results || []).map((place) => ({
            place_id: place.place_id,
            name: place.name,
            address: place.formatted_address,
            latitude: place.geometry?.location?.lat || null,
            longitude: place.geometry?.location?.lng || null,
            rating: place.rating || null,
            user_ratings_total: place.user_ratings_total || 0,
            open_now: place.opening_hours?.open_now ?? null,
        }));
    } catch (err) {
        console.error("[ServiceCenterCache] Places fetch failed:", err.message);
        return [];
    }
}

/**
 * Save centers to Firestore cache.
 */
async function saveToCacheFirestore(brand, city, centers) {
    const normalizedBrand = normalizeBrand(brand);
    const normalizedCity = normalizeCity(city);
    const batch = db.batch();
    const now = new Date();

    for (const center of centers) {
        // Use place_id as part of the doc ID for dedup
        const docId = `${normalizedBrand}_${normalizedCity}_${center.place_id}`;
        const docRef = db.collection(CACHE_COLLECTION).doc(docId);

        batch.set(docRef, {
            brand: normalizedBrand,
            city: normalizedCity,
            name: center.name,
            address: center.address,
            phone: center.phone || null,
            place_id: center.place_id,
            latitude: center.latitude,
            longitude: center.longitude,
            rating: center.rating,
            last_updated: now,
        });
    }

    await batch.commit();
    console.log(`[ServiceCenterCache] Cached ${centers.length} centers for "${normalizedBrand}" in "${normalizedCity}"`);
}

/**
 * Main lookup function.
 * 1. Check Firestore cache for brand+city
 * 2. If fresh → return cached data
 * 3. If stale/missing → call Google Places → save to cache → return
 */
async function lookup(brand, city, lat, lng) {
    if (!city && !lat) {
        return [];
    }

    const effectiveCity = city || "nearby";

    try {
        // Step 1: Check cache
        const cached = await getCachedCenters(brand, effectiveCity);
        if (cached) {
            console.log(`[ServiceCenterCache] Cache HIT for "${brand}" in "${effectiveCity}" (${cached.length} centers)`);
            return cached.map((c) => ({
                name: c.name,
                address: c.address,
                phone: c.phone,
                place_id: c.place_id,
                latitude: c.latitude,
                longitude: c.longitude,
                rating: c.rating,
                cached: true,
            }));
        }

        console.log(`[ServiceCenterCache] Cache MISS for "${brand}" in "${effectiveCity}" — querying Google Places...`);

        // Step 2: Fetch from Google Places
        const centers = await fetchFromPlaces(brand, effectiveCity, lat, lng);

        if (centers.length === 0) {
            return [];
        }

        // Step 3: Cache results
        await saveToCacheFirestore(brand, effectiveCity, centers);

        return centers.map((c) => ({
            ...c,
            cached: false,
        }));
    } catch (err) {
        console.error("[ServiceCenterCache] Lookup failed:", err);
        return [];
    }
}

module.exports = { lookup };
