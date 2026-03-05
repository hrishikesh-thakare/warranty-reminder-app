require("dotenv").config({ path: __dirname + "/server/.env" });
const admin = require("firebase-admin");

if (!admin.apps.length) {
    admin.initializeApp({
        credential: admin.credential.applicationDefault()
    });
}
const db = admin.firestore();

async function clearLogitech() {
    try {
        const docRef = db.collection("brand_support_cache").doc("logitech");
        const doc = await docRef.get();
        if (doc.exists) {
            console.log("Logitech cache exists. Deleting...");
            await docRef.delete();
            console.log("Deleted.");
        } else {
            console.log("Logitech cache does not exist.");
        }
    } catch (e) {
        console.error("Error:", e.message);
    }
    process.exit(0);
}

clearLogitech();
