/**
 * Brand Support Service
 *
 * Calls the backend to fetch official brand support info
 * (phone, email, website) and nearby service centers.
 * The backend caches results per-brand in Firestore.
 */

import { auth } from "./firebase";

const BACKEND_URL =
    process.env.EXPO_PUBLIC_BACKEND_URL || "http://localhost:3000";

export interface BrandSupportInfo {
    brand: string;
    support_phone: string | null;
    support_email: string | null;
    support_website: string | null;
    service_centers: BrandServiceCenter[];
    support_cached: boolean;
}

export interface BrandServiceCenter {
    name: string;
    address: string;
    phone: string | null;
    place_id: string;
    latitude: number | null;
    longitude: number | null;
    rating: number | null;
}

export const brandSupportService = {
    /**
     * Lookup brand support info + nearby service centers.
     */
    lookup: async (
        brand: string,
        city?: string,
        lat?: number,
        lng?: number
    ): Promise<BrandSupportInfo> => {
        const user = auth.currentUser;
        if (!user) throw new Error("Not authenticated");

        const idToken = await user.getIdToken();

        const body: Record<string, any> = { brand };
        if (city) body.city = city;
        if (lat !== undefined) body.lat = lat;
        if (lng !== undefined) body.lng = lng;

        const response = await fetch(`${BACKEND_URL}/api/brand-support/lookup`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify(body),
        });

        if (!response.ok) {
            const errText = await response.text();
            console.warn("[BrandSupport] Lookup failed:", response.status, errText);
            // Return empty fallback instead of crashing
            return {
                brand,
                support_phone: null,
                support_email: null,
                support_website: null,
                service_centers: [],
                support_cached: false,
            };
        }

        return (await response.json()) as BrandSupportInfo;
    },
};
