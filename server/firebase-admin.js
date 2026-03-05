const admin = require("firebase-admin");
const path = require("path");
const fs = require("fs");

if (!admin.apps.length) {
  let serviceAccount;

  // 1. Try dedicated Firebase JSON env var first
  if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    try {
      serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
      console.log("[Firebase] Initializing using FIREBASE_SERVICE_ACCOUNT_JSON.");
    } catch (err) {
      console.error("[Firebase] Error parsing FIREBASE_SERVICE_ACCOUNT_JSON:", err.message);
    }
  }

  // 2. Fallback to local files
  if (!serviceAccount) {
    const serviceAccountPath =
      process.env.FIREBASE_SERVICE_ACCOUNT_PATH ||
      path.join(__dirname, "firebase-service-account.json"); // Priority local file

    const serviceAccountPathAbsolute = path.isAbsolute(serviceAccountPath)
      ? serviceAccountPath
      : path.join(__dirname, serviceAccountPath);

    if (fs.existsSync(serviceAccountPathAbsolute)) {
      try {
        serviceAccount = require(serviceAccountPathAbsolute);
        console.log(`[Firebase] Initializing using local file: ${serviceAccountPath}`);
      } catch (err) {
        console.error(`[Firebase] Error loading service account file: ${err.message}`);
      }
    }
  }

  // 3. Last fallback: Global GCP key
  if (!serviceAccount && process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    try {
      console.log("[Firebase] Checking GOOGLE_APPLICATION_CREDENTIALS fallback...");
      const gcpPath = path.isAbsolute(process.env.GOOGLE_APPLICATION_CREDENTIALS)
        ? process.env.GOOGLE_APPLICATION_CREDENTIALS
        : path.join(__dirname, process.env.GOOGLE_APPLICATION_CREDENTIALS);
      if (fs.existsSync(gcpPath)) {
        serviceAccount = require(gcpPath);
      }
    } catch (e) { }
  }

  const fbProjectId = process.env.FIREBASE_PROJECT_ID || (serviceAccount && serviceAccount.project_id);

  if (serviceAccount) {
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
      projectId: fbProjectId,
    });
  } else {
    admin.initializeApp({ projectId: fbProjectId });
  }

  console.log(`[Firebase] Initialized with project ID: ${fbProjectId}`);
}

const db = admin.firestore();

module.exports = { db, admin };
