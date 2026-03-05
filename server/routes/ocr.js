const express = require("express");
const router = express.Router();
const { DocumentProcessorServiceClient } = require("@google-cloud/documentai").v1;
const { GoogleGenerativeAI } = require("@google/generative-ai");
const fetch = require("node-fetch");

// ─── Document AI client (supports file or JSON env var) ───────────
const PROJECT_ID = process.env.GCP_PROJECT_ID || process.env.FIREBASE_PROJECT_ID;
const LOCATION = process.env.GCP_LOCATION || "us";
const PROCESSOR_ID = process.env.GCP_PROCESSOR_ID;

let clientConfig = {
  apiEndpoint: `${LOCATION}-documentai.googleapis.com`,
};

// Support for Vercel/Cloud environments without service account files
const serviceAccountJson = process.env.GCP_SERVICE_ACCOUNT_JSON || process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
if (serviceAccountJson) {
  try {
    clientConfig.credentials = JSON.parse(serviceAccountJson);
    console.log("[OCR] Initializing Document AI with JSON credentials from environment.");
  } catch (err) {
    console.error("[OCR] Failed to parse service account JSON:", err.message);
  }
}

const client = new DocumentProcessorServiceClient(clientConfig);

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const generativeModel = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

const processorName = `projects/${PROJECT_ID}/locations/${LOCATION}/processors/${PROCESSOR_ID}`;

// ─────────────────────────────────────────────────────────
// POST /api/ocr
// Accepts EITHER:
//   { imageUrl }        ← Cloudinary URL (preferred flow)
//   { imageBase64, mimeType }  ← raw base64 fallback
// Returns cleaned warranty / invoice fields.
// ─────────────────────────────────────────────────────────
router.post("/", async (req, res) => {
  console.log(`[OCR] Received request at ${new Date().toISOString()}`);
  try {
    const { imageUrl, imageBase64, mimeType: reqMime } = req.body;
    console.log(`[OCR] Payload:`, imageUrl ? { imageUrl } : { imageBase64: "Content hidden", mimeType: reqMime });

    let base64Content;
    let mimeType = reqMime || "image/jpeg";

    if (imageUrl) {
      // ── Download from Cloudinary URL ────────────────────
      const response = await fetch(imageUrl);
      if (!response.ok) throw new Error(`Failed to fetch image from URL (${response.status})`);

      const buffer = await response.buffer();
      base64Content = buffer.toString("base64");

      // Infer mime from URL extension
      const lower = imageUrl.toLowerCase();
      if (lower.includes(".png")) mimeType = "image/png";
      else if (lower.includes(".pdf")) mimeType = "application/pdf";
      else if (lower.includes(".webp")) mimeType = "image/webp";
      else mimeType = "image/jpeg";
    } else if (imageBase64) {
      // ── Use provided base64 directly ────────────────────
      base64Content = imageBase64;
    } else {
      return res.status(400).json({ error: "Provide imageUrl or imageBase64" });
    }

    // ── Call Google Document AI ────────────────────────────
    // SDK expects content as a Buffer (bytes), not a base64 string
    const contentBuffer = Buffer.from(base64Content, "base64");
    const request = {
      name: processorName,
      rawDocument: {
        content: contentBuffer,
        mimeType,
      },
    };

    const [result] = await client.processDocument(request);
    const { document } = result;

    if (!document) {
      return res.status(500).json({ error: "Document AI returned no document" });
    }

    // ── Extract structured fields (Stage 1: Document AI Entities) ──
    const rawExtracted = extractFields(document);

    // ── Refine with Gemini (Stage 2: Smart LLM Analysis) ──
    try {
      console.log("[OCR] Refining with Gemini...");
      const refined = await refineWithGemini(document.text, rawExtracted);
      return res.json(refined);
    } catch (geminiErr) {
      console.error("[OCR] Gemini refinement failed, returning raw extracted:", geminiErr);
      return res.json(rawExtracted);
    }
  } catch (err) {
    console.error("[OCR] Processing error:", err);
    return res.status(500).json({ error: err.message || "OCR processing failed" });
  }
});

// ─────────────────────────────────────────────────────────
// Smart field extraction — entity-first with regex fallback
// ─────────────────────────────────────────────────────────
function extractFields(document) {
  const fullText = document.text || "";
  const entities = document.entities || [];

  // Stage 1: Map Document AI entity types
  const entityMap = {};
  for (const entity of entities) {
    const key = (entity.type || "").toLowerCase().replace(/[\s-]/g, "_");
    const value = entity.mentionText || "";
    if (value) entityMap[key] = value;
  }

  // Stage 2: Regex fallback helpers
  const dateRegex = /(\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4})/g;
  const amountRegex = /(?:total|amount|grand total|net)[:\s]*[\$₹€£]?\s*([\d,]+\.?\d*)/i;
  const invoiceNumRegex = /(?:invoice|receipt|bill)\s*(?:no|number|#)?[:\s]*([A-Z0-9\-]+)/i;

  // Stage 3: Build result — only the 6 fields the client needs
  const result = {
    productName:
      entityMap.product_name ||
      entityMap.item_description ||
      entityMap.line_item ||
      guessProductName(fullText) ||
      "",

    brand:
      entityMap.brand ||
      entityMap.supplier_name ||
      entityMap.vendor_name ||
      guessBrand(fullText) ||
      "",

    purchaseDate:
      entityMap.invoice_date ||
      entityMap.purchase_date ||
      entityMap.receipt_date ||
      entityMap.date ||
      extractFirst(fullText, dateRegex) ||
      "",

    sellerName:
      entityMap.supplier_name ||
      entityMap.vendor_name ||
      entityMap.receiver_name ||
      "",

    totalAmount:
      entityMap.total_amount ||
      entityMap.net_amount ||
      entityMap.amount_due ||
      extractFirst(fullText, amountRegex) ||
      "",

    invoiceNumber:
      entityMap.invoice_id ||
      entityMap.invoice_number ||
      entityMap.receipt_number ||
      extractFirst(fullText, invoiceNumRegex) ||
      "",
  };

  return result;
}

// ── Helpers ──────────────────────────────────────────────

function extractFirst(text, regex, group = 0) {
  const match = text.match(regex);
  return match ? match[group] : null;
}

function guessProductName(text) {
  // Take the first non-trivial line that isn't a date / number-only
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    if (line.length > 3 && line.length < 80 && !/^\d+[\/\-\.]/.test(line)) {
      return line;
    }
  }
  return null;
}

function guessBrand(text) {
  const knownBrands = [
    "Samsung", "Apple", "LG", "Sony", "Bosch", "Whirlpool", "Dell", "HP",
    "Lenovo", "Asus", "Acer", "Microsoft", "Google", "OnePlus", "Xiaomi",
    "Philips", "Panasonic", "Toshiba", "Haier", "Godrej", "Voltas",
    "Daikin", "Carrier", "Blue Star", "IFB", "Dyson", "Bose", "JBL",
  ];
  const upper = text.toUpperCase();
  for (const brand of knownBrands) {
    if (upper.includes(brand.toUpperCase())) return brand;
  }
  return null;
}

async function refineWithGemini(fullText, initialData) {
  const prompt = `
    You are an expert receipt and invoice analyzer. 
    Below is the raw text extracted from a receipt via OCR, and some initial fields already detected.
    
    RAW TEXT:
    """
    ${fullText}
    """
    
    INITIAL DATA DETECTED:
    ${JSON.stringify(initialData, null, 2)}
    
    You are an expert receipt and invoice analyzer. 
Below is the raw text extracted from a receipt via OCR, and some initial fields already detected.

RAW TEXT:
"""
${fullText}
"""

INITIAL DATA DETECTED:
${JSON.stringify(initialData, null, 2)}

TASK:
1. Clean up and verify the 6 fields below.
2. Respond ONLY with a valid JSON object containing these 6 keys.
3. Do NOT include markdown formatting or extra text.
4. For productName, return ONLY the core product model name (Brand + Model). Remove ALL marketing words, features, specifications, promotional phrases, guarantees, colors, storage sizes, SIM information, battery details, and descriptive text.
5. The result must be the shortest identifiable product name. Example:  
   "Nokia All-New 105 Single Sim Keypad Phone with Built-in UPI Payments, Long-Lasting Battery, Wireless FM Radio | 1 Year Replacement Guarantee | Charcoal"  
   → "Nokia 105"

FIELDS TO EXTRACT:
- productName: The main item purchased (if multiple, pick the most significant one or the first line item).
- brand: The manufacturer (e.g., Apple, Samsung, Dmart).
- purchaseDate: The date of purchase strictly in YYYY-MM-DD format.
- sellerName: The shop or company name.
- totalAmount: The final amount paid (numeric string).
- invoiceNumber: The bill no, receipt #, or invoice ID.

Example response:
{
  "productName": "iPhone 15",
  "brand": "Apple",
  "purchaseDate": "2023-12-01",
  "sellerName": "Apple Store",
  "totalAmount": "79900",
  "invoiceNumber": "INV-12345"
}
  `;

  const result = await generativeModel.generateContent(prompt);
  const response = result.response;
  const text = response.text();

  if (!text) throw new Error("Gemini returned no content");

  // Remove markdown code blocks if the model included them
  const jsonStr = text.replace(/```json|```/g, "").trim();
  return JSON.parse(jsonStr);
}

module.exports = router;
