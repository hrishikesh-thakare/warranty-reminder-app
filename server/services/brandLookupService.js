/**
 * Brand Support Lookup Service
 * 
 * Uses Gemini AI to find official brand support info (phone, website, email).
 * Results are cached in Firestore `brand_support_cache` collection.
 * Cache auto-refreshes after 180 days.
 */

const { db } = require("../firebase-admin");
const { GoogleGenerativeAI } = require("@google/generative-ai");

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

const CACHE_COLLECTION = "brand_support_cache";
const CACHE_TTL_DAYS = 180;

/**
 * Normalize brand name for cache key (lowercase, trimmed).
 */
function normalizeBrand(brand) {
    return brand.trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Check if a cached record is still fresh.
 */
function isCacheFresh(doc) {
    if (!doc.exists) return false;
    const data = doc.data();
    if (!data.last_updated) return false;

    const lastUpdated = data.last_updated.toDate
        ? data.last_updated.toDate()
        : new Date(data.last_updated);

    const ageInDays = (Date.now() - lastUpdated.getTime()) / (1000 * 60 * 60 * 24);
    return ageInDays < CACHE_TTL_DAYS;
}

/**
 * Use Gemini to extract structured brand support info.
 */
async function fetchFromGemini(brand) {
    const prompt = `
You are a data extraction assistant. I need the official customer support contact information for the brand "${brand}".

Provide the following details:
1. "support_phone": Official customer care / support phone number for India. YOU MUST NOT return null. 
   - Note: many global brands use "000 800" (International Toll-Free) for India. If you find such a number, format it clearly with spaces (e.g. "000 800 440 2440"). 
   - Otherwise, prefer a standard 10-digit Indian number or 1800/1860 toll-free.
2. "support_email": Official support/customer care/contact email address. YOU MUST NOT return null. If no official public email is found, provide their corporate, regional, or grievance contact email (e.g., support@${brand.toLowerCase()}.com or contactus.in@${brand.toLowerCase()}.com).
3. "support_website": Official support/contact website URL. YOU MUST NOT return null.

Return ONLY a valid JSON object with these exact keys: "support_phone", "support_email", "support_website". 
CRITICAL: DO NOT return null for any field. Always provide the best possible official-looking contact information found.
  `.trim();

    try {
        // Enforce native JSON output from Gemini
        const result = await model.generateContent({
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: {
                responseMimeType: "application/json",
            }
        });

        const text = result.response.text();
        console.log(`[BrandLookup] Gemini Raw JSON for "${brand}":`, text);

        // Since responseMimeType is application/json, we can parse it directly
        const parsed = JSON.parse(text);

        return {
            support_phone: parsed.support_phone || null,
            support_email: parsed.support_email || null,
            support_website: parsed.support_website || null,
        };
    } catch (err) {
        console.error("[BrandLookup] Gemini extraction failed:", err.message);
        return null;
    }
}

/**
 * Main lookup function.
 * 1. Check Firestore cache
 * 2. If fresh → return cached data
 * 3. If stale/missing → call Gemini → save to cache → return
 */
async function lookup(brand) {
    const normalizedBrand = normalizeBrand(brand);

    if (!normalizedBrand) {
        return { support_phone: null, support_email: null, support_website: null };
    }

    try {
        // Step 1: Check cache
        const cacheRef = db.collection(CACHE_COLLECTION).doc(normalizedBrand);
        const cacheDoc = await cacheRef.get();

        if (isCacheFresh(cacheDoc)) {
            console.log(`[BrandLookup] Cache HIT for "${normalizedBrand}"`);
            const data = cacheDoc.data();
            return {
                support_phone: data.support_phone || null,
                support_email: data.support_email || null,
                support_website: data.support_website || null,
                cached: true,
            };
        }

        console.log(`[BrandLookup] Cache MISS for "${normalizedBrand}" — querying Gemini...`);

        // Step 2: Fetch from Gemini
        const geminiResult = await fetchFromGemini(brand);

        if (!geminiResult) {
            return {
                support_phone: null,
                support_email: null,
                support_website: null,
                cached: false,
                error: "Could not fetch brand support info",
            };
        }

        // Step 3: Save to cache
        await cacheRef.set({
            brand: normalizedBrand,
            support_phone: geminiResult.support_phone,
            support_email: geminiResult.support_email,
            support_website: geminiResult.support_website,
            last_updated: new Date(),
        });

        console.log(`[BrandLookup] Cached support info for "${normalizedBrand}"`);

        return {
            ...geminiResult,
            cached: false,
        };
    } catch (err) {
        console.error("[BrandLookup] Lookup failed:", err);
        return {
            support_phone: null,
            support_email: null,
            support_website: null,
            cached: false,
            error: err.message,
        };
    }
}

module.exports = { lookup, normalizeBrand };
