const express = require("express");
const router = express.Router();
const fetch = require("node-fetch");

const MAPS_API_KEY = process.env.GOOGLE_MAPS_API_KEY;

// ─────────────────────────────────────────────────────────
// GET /api/places/nearby
// Query params:
//   query   — e.g. "Samsung service center"
//   lat     — user latitude
//   lng     — user longitude
//   radius  — search radius in meters (default 5000)
// Returns: array of { place_id, name, address, lat, lng, rating, open_now, icon }
// ─────────────────────────────────────────────────────────
router.get("/nearby", async (req, res) => {
  try {
    const { query, lat, lng, radius = 5000 } = req.query;

    if (!query || !lat || !lng) {
      return res.status(400).json({
        error: "Missing required params: query, lat, lng",
      });
    }

    if (!MAPS_API_KEY) {
      return res.status(500).json({ error: "Google Maps API key not configured" });
    }

    const url = new URL(
      "https://maps.googleapis.com/maps/api/place/textsearch/json"
    );
    url.searchParams.set("query", query);
    url.searchParams.set("location", `${lat},${lng}`);
    url.searchParams.set("radius", String(radius));
    url.searchParams.set("key", MAPS_API_KEY);

    const response = await fetch(url.toString());
    const data = await response.json();

    if (data.status !== "OK" && data.status !== "ZERO_RESULTS") {
      console.error("[Places] API error:", data.status, data.error_message);
      return res.status(502).json({
        error: `Google Places API error: ${data.status}`,
        detail: data.error_message,
      });
    }

    const results = (data.results || []).map((place) => ({
      place_id: place.place_id,
      name: place.name,
      address: place.formatted_address,
      lat: place.geometry?.location?.lat,
      lng: place.geometry?.location?.lng,
      rating: place.rating || null,
      user_ratings_total: place.user_ratings_total || 0,
      open_now: place.opening_hours?.open_now ?? null,
      icon: place.icon,
      types: place.types || [],
    }));

    return res.json({ results });
  } catch (err) {
    console.error("[Places] Error:", err);
    return res.status(500).json({ error: err.message || "Places lookup failed" });
  }
});

// ─────────────────────────────────────────────────────────
// GET /api/places/details/:placeId
// Returns detailed info for a single place (phone, website, hours)
// ─────────────────────────────────────────────────────────
router.get("/details/:placeId", async (req, res) => {
  try {
    const { placeId } = req.params;

    if (!MAPS_API_KEY) {
      return res.status(500).json({ error: "Google Maps API key not configured" });
    }

    const url = new URL(
      "https://maps.googleapis.com/maps/api/place/details/json"
    );
    url.searchParams.set("place_id", placeId);
    url.searchParams.set(
      "fields",
      "name,formatted_address,formatted_phone_number,website,rating,opening_hours,geometry,url"
    );
    url.searchParams.set("key", MAPS_API_KEY);

    const response = await fetch(url.toString());
    const data = await response.json();

    if (data.status !== "OK") {
      return res.status(502).json({
        error: `Google Places API error: ${data.status}`,
      });
    }

    const p = data.result;
    return res.json({
      name: p.name,
      address: p.formatted_address,
      phone: p.formatted_phone_number || null,
      website: p.website || null,
      rating: p.rating || null,
      lat: p.geometry?.location?.lat,
      lng: p.geometry?.location?.lng,
      maps_url: p.url || null,
      hours: p.opening_hours?.weekday_text || [],
    });
  } catch (err) {
    console.error("[Places Details] Error:", err);
    return res.status(500).json({ error: err.message || "Place details lookup failed" });
  }
});

module.exports = router;
