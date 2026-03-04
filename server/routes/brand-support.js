/**
 * Brand Support API Route
 *
 * POST /api/brand-support/lookup
 * Body: { brand: string, city?: string, lat?: number, lng?: number }
 * Returns: { support_phone, support_email, support_website, service_centers: [] }
 */

const express = require("express");
const router = express.Router();
const brandLookupService = require("../services/brandLookupService");
const serviceCenterCacheService = require("../services/serviceCenterCacheService");

// ─────────────────────────────────────────────────────────
// POST /api/brand-support/lookup
// ─────────────────────────────────────────────────────────
router.post("/lookup", async (req, res) => {
    try {
        const { brand, city, lat, lng } = req.body;

        if (!brand || !brand.trim()) {
            return res.status(400).json({ error: "Brand name is required" });
        }

        console.log(`[BrandSupport] Lookup request: brand="${brand}", city="${city || "N/A"}", lat=${lat || "N/A"}, lng=${lng || "N/A"}`);

        // Step 1: Fetch brand support info (cached or fresh via Gemini)
        const supportInfo = await brandLookupService.lookup(brand);

        // Step 2: Fetch nearby service centers (cached or fresh via Google Places)
        let serviceCenters = [];
        if (city || (lat && lng)) {
            serviceCenters = await serviceCenterCacheService.lookup(brand, city, lat, lng);
        }

        // Step 3: Return combined result
        return res.json({
            brand: brand.trim(),
            support_phone: supportInfo.support_phone || null,
            support_email: supportInfo.support_email || null,
            support_website: supportInfo.support_website || null,
            service_centers: serviceCenters,
            support_cached: supportInfo.cached || false,
        });
    } catch (err) {
        console.error("[BrandSupport] Error:", err);
        return res.status(500).json({
            error: "Service information not available yet",
            detail: err.message,
        });
    }
});

module.exports = router;
