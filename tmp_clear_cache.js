require("dotenv").config({ path: __dirname + "/server/.env" });
const admin = require("firebase-admin");

if (!admin.apps.length) {
    admin.initializeApp({
        credential: admin.credential.applicationDefault()
    });
}
const db = admin.firestore();

async function clearCache() {
    const brand = "logitech";

    console.log(`Clearing cache for brand: ${brand}`);

    try {
        const supportRef = db.collection("brand_support_cache").doc(brand);
        await supportRef.delete();
        console.log(`- Deleted brand support cache for ${brand}`);
    } catch (e) { console.error("- Error deleting support cache:", e.message) }

    try {
        const querySnapshot = await db.collection("brand_service_centers").where("brand", "==", brand).get();
        let count = 0;
        for (const doc of querySnapshot.docs) {
            await doc.ref.delete();
            count++;
        }
        console.log(`- Deleted ${count} service center caches for ${brand}`);
    } catch (e) { console.error("- Error deleting service centers:", e.message) }

    console.log("Done.");
    process.exit(0);
}

clearCache();
