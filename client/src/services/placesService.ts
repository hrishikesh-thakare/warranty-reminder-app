import { auth } from "./firebase";

// -------------------------------------------------------------------
// Places Service — calls backend which proxies Google Places API
// -------------------------------------------------------------------

const BACKEND_URL =
  process.env.EXPO_PUBLIC_BACKEND_URL || "http://localhost:3000";

// ─── Types ──────────────────────────────────────────────

export interface ServiceCenter {
  place_id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  rating: number | null;
  user_ratings_total: number;
  open_now: boolean | null;
  icon: string;
  types: string[];
  distance?: number; // Distance in kilometers from the user
}

export interface PlaceDetails {
  name: string;
  address: string;
  phone: string | null;
  website: string | null;
  rating: number | null;
  lat: number;
  lng: number;
  maps_url: string | null;
  hours: string[];
}

// ─── Service ────────────────────────────────────────────

export const placesService = {
  /**
   * Search for nearby service centers based on brand / product.
   */
  findNearby: async (
    brand: string,
    product: string,
    lat: number,
    lng: number,
    radius = 5000
  ): Promise<ServiceCenter[]> => {
    const user = auth.currentUser;
    if (!user) throw new Error("Not authenticated");

    const searchQuery = `${brand} ${product} service center`.trim();
    const idToken = await user.getIdToken();

    const params = new URLSearchParams({
      query: searchQuery,
      lat: String(lat),
      lng: String(lng),
      radius: String(radius),
    });

    const response = await fetch(`${BACKEND_URL}/api/places/nearby?${params}`, {
      headers: { Authorization: `Bearer ${idToken}` },
    });

    if (!response.ok) {
      const errBody = await response.text();
      console.error("[Places] Error:", response.status, errBody);
      throw new Error(`Service center lookup failed (${response.status})`);
    }

    const data = await response.json();
    return data.results as ServiceCenter[];
  },

  /**
   * Get detailed info for a specific place.
   */
  getDetails: async (placeId: string): Promise<PlaceDetails> => {
    const user = auth.currentUser;
    if (!user) throw new Error("Not authenticated");

    const idToken = await user.getIdToken();

    const response = await fetch(`${BACKEND_URL}/api/places/details/${placeId}`, {
      headers: { Authorization: `Bearer ${idToken}` },
    });

    if (!response.ok) {
      throw new Error(`Place details failed (${response.status})`);
    }

    return (await response.json()) as PlaceDetails;
  },
};
