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
  const userAddress = userProfile?.address || "";

  const prompt = `
    Write a formal warranty claim email for the following product:
 
    Product details:
    - Name: ${product.name}
    - Brand: ${product.brand}
    - Purchase Date: ${product.purchase_date}
    - Warranty Expires: ${product.expiry_date}
    - Issue: ${issue || "stopped working unexpectedly"}
    
    This user details should be used at the end only.
    User details:
    - Name: ${userName}
    - Phone: ${userPhone}
    - Address: ${userAddress}

    IMPORTANT: 
    1. DO NOT use any markdown formatting (no **, #, etc.). 
    2. Write as a human customer, not an AI.
    3. Include a clear subject line at the top.
    4. Sign off with the user's name and phone number.
    5. ONLY include the user's address in the sign-off or body IF the issue description suggests a need for pickup, shipping, home service, or replacement delivery. Otherwise, omit the address.
    6.No Space after sincerely.

    Structure the email professionally and state that ${userName} is requesting a warranty claim for the ${product.brand} ${product.name}.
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
