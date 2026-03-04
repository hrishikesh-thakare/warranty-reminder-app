const express = require("express");
const router = express.Router();
const { VertexAI } = require("@google-cloud/vertexai");

// ─── Gemini via Vertex AI (uses service-account credentials) ──
const vertexAI = new VertexAI({
  project: process.env.GCP_PROJECT_ID,
  location: process.env.GCP_LOCATION || "asia-south1",
});

const model = vertexAI.getGenerativeModel({ model: "gemini-2.0-flash" });

const generateEmail = async (product, issue) => {
  const prompt = `
    Write a formal warranty claim email for the following product:
    Product: ${product.name}
    Brand: ${product.brand}
    Purchase Date: ${product.purchase_date}
    Warranty Expires: ${product.expiry_date}
    Issue Description: ${issue || "stopped working unexpectedly"}
    
    The email should be professional, concise, and request a repair or replacement under warranty.
    Include a subject line at the top.
  `;

  const result = await model.generateContent(prompt);
  const response = result.response;
  const text = response.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!text) {
    throw new Error("Gemini returned no content");
  }

  return text;
};

// ─────────────────────────────────────────────────────────
// POST /api/openai/claim-email
// Body: { product: {...}, issue: "string" }
// ─────────────────────────────────────────────────────────
router.post("/claim-email", async (req, res) => {
  try {
    const { product, issue } = req.body;
    if (!product) return res.status(400).json({ error: "Product data required" });

    const emailDraft = await generateEmail(product, issue);
    res.json({ email: emailDraft });
  } catch (error) {
    console.error("[OpenAI] Error:", error);
    res.status(500).json({ error: error.message || "Failed to generate email" });
  }
});

module.exports = router;
