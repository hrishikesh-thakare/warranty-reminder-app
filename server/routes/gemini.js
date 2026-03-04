const express = require("express");
const router = express.Router();
const { GoogleGenerativeAI } = require("@google/generative-ai");
const { db } = require("../firebase-admin");
const { authenticateToken } = require("../middleware/auth");

// ─── Gemini via AI Studio (uses API Key) ──
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

const generateEmail = async (product, issue, userProfile) => {
  const userName = userProfile?.full_name || "Customer";
  const userPhone = userProfile?.phone_number || "Not provided";

  const prompt = `
    Write a formal warranty claim email for the following product:
 
    Product details:
    - Name: ${product.name}
    - Brand: ${product.brand}
    - Purchase Date: ${product.purchase_date}
    - Warranty Expires: ${product.expiry_date}
    - Issue: ${issue || "stopped working unexpectedly"}
    
    IMPORTANT: DO NOT use any markdown formatting. No bolding, no stars (**), no hashes (#). 
    The output should be clean plain text only.

    The email should not contain the initial prompt stating that "This is a formal warranty claim" 
    Write this letter as a person not as an AI.

    The email should:
    1. Include a clear subject line at the very top.
    2. Be professional and concise.
    3. State from the beginning that ${userName} is requesting a warranty claim for the ${product.brand} ${product.name}.
    4. Sign off with the name: ${userName} and phone number: ${userPhone}.
  `;

  const result = await model.generateContent(prompt);
  const response = result.response;
  const text = response.text();

  if (!text) {
    throw new Error("Gemini returned no content");
  }

  return text;
};

// ─────────────────────────────────────────────────────────
// POST /api/gemini/claim-email
// Body: { product: {...}, issue: "string" }
// ─────────────────────────────────────────────────────────
router.post("/claim-email", authenticateToken, async (req, res) => {
  try {
    const { product, issue } = req.body;
    const uid = req.user.uid;

    if (!product) return res.status(400).json({ error: "Product data required" });

    // Fetch user profile from Firestore to get name and phone
    const userDoc = await db.collection("users").doc(uid).get();
    const userProfile = userDoc.exists ? userDoc.data() : null;

    const emailDraft = await generateEmail(product, issue, userProfile);
    res.json({ email: emailDraft });
  } catch (error) {
    console.error("[Gemini] Error:", error);
    res.status(500).json({ error: error.message || "Failed to generate email" });
  }
});

module.exports = router;
