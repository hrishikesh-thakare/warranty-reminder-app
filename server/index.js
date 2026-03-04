const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });

// Ensure GOOGLE_APPLICATION_CREDENTIALS is an absolute path
if (process.env.GOOGLE_APPLICATION_CREDENTIALS && !path.isAbsolute(process.env.GOOGLE_APPLICATION_CREDENTIALS)) {
  process.env.GOOGLE_APPLICATION_CREDENTIALS = path.join(__dirname, process.env.GOOGLE_APPLICATION_CREDENTIALS);
}

const express = require("express");
const cors = require("cors");
const { authenticateToken } = require("./middleware/auth");
const { scheduleWarrantyChecks } = require("./cron");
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

// ─── Cron Jobs ──────────────────────────────────────────
scheduleWarrantyChecks();

// ─── Health check ───────────────────────────────────────
app.get("/health", (_req, res) => res.json({ status: "ok" }));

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
app.listen(PORT, () => {
  console.log(`🚀 Backend running on http://localhost:${PORT}`);
  console.log(`[System] Services initialized and ready.`);
});
