const admin = require("firebase-admin");
const path = require("path");

if (!admin.apps.length) {
  // Use a dedicated Firebase service account if provided, else fallback to the GCP one
  const serviceAccountPath =
    process.env.FIREBASE_SERVICE_ACCOUNT_PATH ||
    process.env.GOOGLE_APPLICATION_CREDENTIALS ||
    path.join(__dirname, "service-account.json");

  const serviceAccountPathAbsolute = path.isAbsolute(serviceAccountPath)
    ? serviceAccountPath
    : path.join(__dirname, serviceAccountPath);

  const serviceAccount = require(serviceAccountPathAbsolute);

  const fbProjectId = process.env.FIREBASE_PROJECT_ID || serviceAccount.project_id;

  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    projectId: fbProjectId,
  });

  console.log(`[Firebase] Initialized with project ID: ${fbProjectId}`);
}

const db = admin.firestore();

module.exports = { db, admin };
