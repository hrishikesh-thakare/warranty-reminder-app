const admin = require("firebase-admin");
const path = require("path");

if (!admin.apps.length) {
  // Use the service-account.json in the server root directory
  const serviceAccountPath =
    process.env.GOOGLE_APPLICATION_CREDENTIALS ||
    path.join(__dirname, "service-account.json");

  const serviceAccount = require(serviceAccountPath);

  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    projectId: process.env.GCP_PROJECT_ID || serviceAccount.project_id,
  });
}

const db = admin.firestore();

module.exports = { db, admin };
