const express = require("express");
const router = express.Router();
const { DocumentProcessorServiceClient } = require("@google-cloud/documentai").v1;
const fetch = require("node-fetch");

// ─── Document AI client (uses GOOGLE_APPLICATION_CREDENTIALS env) ──
const client = new DocumentProcessorServiceClient();

const PROJECT_ID = process.env.GCP_PROJECT_ID;
const LOCATION = process.env.GCP_LOCATION || "us";
const PROCESSOR_ID = process.env.GCP_PROCESSOR_ID;

const processorName = `projects/${PROJECT_ID}/locations/${LOCATION}/processors/${PROCESSOR_ID}`;

// ─────────────────────────────────────────────────────────
// POST /api/ocr
// Accepts EITHER:
//   { imageUrl }        ← Cloudinary URL (preferred flow)
//   { imageBase64, mimeType }  ← raw base64 fallback
// Returns cleaned warranty / invoice fields.
// ─────────────────────────────────────────────────────────
router.post("/", async (req, res) => {
  try {
    const { imageUrl, imageBase64, mimeType: reqMime } = req.body;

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

    // ── Extract structured fields ─────────────────────────
    const extracted = extractFields(document);

    return res.json(extracted);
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

module.exports = router;
