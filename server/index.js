const express = require("express");
const cors = require("cors");
const path = require("path");

// Load local .env if it exists (for local development)
const dotenv = require("dotenv");
const fs = require("fs");
const envPath = path.join(__dirname, ".env");
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
}
const { authenticateToken } = require("./middleware/auth");
const { scheduleWarrantyChecks, runWarrantyChecks } = require("./cron");
const ocrRoutes = require("./routes/ocr");
const placesRoutes = require("./routes/places");
const geminiRoutes = require("./routes/gemini");
const familyRoutes = require("./routes/family");
const brandSupportRoutes = require("./routes/brand-support");
const authRoutes = require("./routes/auth");

const app = express();

// ─── Middleware ──────────────────────────────────────────
app.use(cors());
app.use(express.json({ limit: "20mb" }));

// Request logging middleware
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// ─── Cron Jobs (Skip for Vercel, which uses its own cron scheduler) ─────
if (process.env.VERCEL !== "1") {
  scheduleWarrantyChecks();
}

// ─── Health check ───────────────────────────────────────
app.get("/health", (_req, res) => res.json({ status: "ok" }));

// ─── Cron Endpoints (For Vercel or manual triggers) ─────
app.get("/api/cron/check", async (req, res) => {
  console.log("Triggering manual warranty check via endpoint...");
  try {
    await runWarrantyChecks();
    res.json({ message: "Cron check completed" });
  } catch (error) {
    console.error("Manual cron check failed:", error);
    res.status(500).json({ error: error.message });
  }
});

const { checkSingleProduct } = require("./cron");
app.get("/api/cron/check-single/:productId", async (req, res) => {
  try {
    const result = await checkSingleProduct(req.params.productId);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ─── Auth routes (no authentication required) ───────────
app.use("/auth/google", authRoutes);

// ─── Routes (all require Firebase auth) ─────────────────
app.use("/api/ocr", authenticateToken, ocrRoutes);
app.use("/api/places", authenticateToken, placesRoutes);
app.use("/api/gemini", authenticateToken, geminiRoutes);
app.use("/api/family", authenticateToken, familyRoutes);
app.use("/api/brand-support", authenticateToken, brandSupportRoutes);

// ─── Start ──────────────────────────────────────────────
const PORT = process.env.PORT || 3000;

// Export the app for Vercel
module.exports = app;

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`🚀 Backend running on http://localhost:${PORT}`);
    console.log(`[System] Services initialized and ready.`);
  });
}
