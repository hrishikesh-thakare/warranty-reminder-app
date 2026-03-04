const admin = require("firebase-admin");
const path = require("path");

if (!admin.apps.length) {
  // Use the service-account.json in the server root directory
  const serviceAccountPath =
    process.env.GOOGLE_APPLICATION_CREDENTIALS ||
    path.join(__dirname, "service-account.json");

  const serviceAccount = require(serviceAccountPath);

  const fbProjectId = process.env.FIREBASE_PROJECT_ID || serviceAccount.project_id;

  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    projectId: fbProjectId,
  });

  console.log(`[Firebase] Initialized with project ID: ${fbProjectId}`);
}

const db = admin.firestore();

module.exports = { db, admin };
