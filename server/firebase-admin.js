const admin = require("firebase-admin");
const path = require("path");

if (!admin.apps.length) {
  let serviceAccount;

  if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    try {
      serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
      console.log("[Firebase] Initializing using FIREBASE_SERVICE_ACCOUNT_JSON from environment.");
    } catch (err) {
      console.error("[Firebase] Error parsing FIREBASE_SERVICE_ACCOUNT_JSON:", err.message);
    }
  }

  if (!serviceAccount) {
    // Use a dedicated Firebase service account if provided, else fallback to the GCP one
    const serviceAccountPath =
      process.env.FIREBASE_SERVICE_ACCOUNT_PATH ||
      process.env.GOOGLE_APPLICATION_CREDENTIALS ||
      path.join(__dirname, "service-account.json");

    try {
      const serviceAccountPathAbsolute = path.isAbsolute(serviceAccountPath)
        ? serviceAccountPath
        : path.join(__dirname, serviceAccountPath);

      serviceAccount = require(serviceAccountPathAbsolute);
      console.log(`[Firebase] Initializing using file: ${serviceAccountPath}`);
    } catch (err) {
      console.error(`[Firebase] Error loading service account file: ${err.message}`);
      // If we fail to load the file, we might still be able to init via ADC (Application Default Credentials)
      // but usually for Firebase Admin we want the cert.
    }
  }

  const fbProjectId = process.env.FIREBASE_PROJECT_ID || (serviceAccount && serviceAccount.project_id);

  if (serviceAccount) {
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
      projectId: fbProjectId,
    });
  } else {
    // Fallback to default credentials (works on GCP environments)
    admin.initializeApp({
      projectId: fbProjectId,
    });
  }

  console.log(`[Firebase] Initialized with project ID: ${fbProjectId}`);
}

const db = admin.firestore();

module.exports = { db, admin };
