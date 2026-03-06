const { db } = require("./firebase-admin");
const { addDays, subDays } = require("date-fns");

const userSeeds = [
    {
        email: "hrishikeshthakare0809@gmail.com",
        name: "Hrishikesh",
        products: [
            { name: "Smart Watch", brand: "Samsung", category: "Wearables", daysUntilExpiry: 30, durationYears: 1 },
            { name: "Refrigerator", brand: "LG", category: "Appliances", daysUntilExpiry: 7, durationYears: 2 },
            { name: "Ergonomic Chair", brand: "Herman Miller", category: "Furniture", daysUntilExpiry: 1, durationYears: 5 },
            { name: "Dashboard Camera", brand: "Garmin", category: "Automotive", daysUntilExpiry: 0, durationYears: 3 },
            { name: "Air Purifier", brand: "Dyson", category: "Appliances", daysUntilExpiry: 150, durationYears: 2 },
            { name: "Electric Kettle", brand: "Havells", category: "Appliances", daysUntilExpiry: -10, durationYears: 1 }
        ]
    },
    {
        email: "neeraj667589a@gmail.com",
        name: "Neeraj",
        products: [
            { name: "DSLR Camera", brand: "Sony", category: "Electronics", daysUntilExpiry: 30, durationYears: 2 },
            { name: "Gaming Laptop", brand: "Lenovo", category: "Computers", daysUntilExpiry: 7, durationYears: 1 },
            { name: "Blender", brand: "Philips", category: "Appliances", daysUntilExpiry: 1, durationYears: 3 },
            { name: "Soundbar System", brand: "Bose", category: "Audio", daysUntilExpiry: 0, durationYears: 5 },
            { name: "OLED TV", brand: "Sony", category: "Electronics", daysUntilExpiry: 300, durationYears: 3 },
            { name: "Microwave", brand: "Samsung", category: "Appliances", daysUntilExpiry: -5, durationYears: 2 }
        ]
    },
    {
        email: "cpanda1230@gmail.com",
        name: "Chandan",
        products: [
            { name: "Gaming Console", brand: "Microsoft", category: "Electronics", daysUntilExpiry: 30, durationYears: 1 },
            { name: "Wireless Earbuds", brand: "Apple", category: "Accessories", daysUntilExpiry: 7, durationYears: 2 },
            { name: "E-Reader", brand: "Amazon", category: "Other", daysUntilExpiry: 1, durationYears: 1 },
            { name: "Coffee Maker", brand: "Nespresso", category: "Appliances", daysUntilExpiry: 0, durationYears: 2 },
            { name: "Projector", brand: "Epson", category: "Electronics", daysUntilExpiry: 400, durationYears: 2 },
            { name: "Toaster", brand: "Morphy Richards", category: "Appliances", daysUntilExpiry: -20, durationYears: 1 }
        ]
    }
];

async function seed() {
    const now = new Date();

    console.log("Cleaning up old dummy products...");
    const oldDocs = await db.collection("products")
        .where("added_by_email", "in", userSeeds.map(u => u.email))
        .get();

    const batch = db.batch();
    oldDocs.forEach(doc => batch.delete(doc.ref));
    await batch.commit();
    console.log(`Deleted ${oldDocs.size} old products.`);

    for (const userSeed of userSeeds) {
        console.log(`\nProcessing ${userSeed.email}...`);

        const userSnapshot = await db.collection("users")
            .where("email", "==", userSeed.email)
            .limit(1)
            .get();

        if (userSnapshot.empty) {
            console.warn(`!!! User ${userSeed.email} not found. Skipping...`);
            continue;
        }

        const userData = userSnapshot.docs[0].data();
        const userId = userSnapshot.docs[0].id;
        const familyId = userData.family_id || null;
        const userName = userData.full_name || userSeed.name;

        console.log(`User ID: ${userId}, Family ID: ${familyId}, Name: ${userName}`);

        for (const prod of userSeed.products) {
            const expiryDate = addDays(now, prod.daysUntilExpiry);
            const purchaseDate = subDays(expiryDate, Math.floor(prod.durationYears * 365));

            const productData = {
                name: prod.name,
                brand: prod.brand,
                category: prod.category,
                added_by_email: userSeed.email,
                added_by_name: userName,
                user_id: userId,
                family_id: familyId,
                created_at: now.toISOString(),
                purchase_date: purchaseDate.toISOString(),
                warranty_duration: prod.durationYears * 12,
                warranty_unit: "months",
                expiry_date: expiryDate.toISOString(),
                claim_filed: false
            };

            const docRef = await db.collection("products").add(productData);
            console.log(`Added: ${prod.name} (ID: ${docRef.id})`);

            await db.collection("service_contacts").add({
                product_id: docRef.id,
                manufacturer: prod.brand,
                phone: "1800-123-4567",
                email: `support@${prod.brand.toLowerCase().replace(/\s/g, '')}.com`,
                website: `https://www.google.com/search?q=${prod.brand.replace(/\s/g, '+')}+support`,
                auto_fetched: true
            });
        }
    }

    console.log("\nSeeding complete! Names are now attached to products.");
    process.exit(0);
}

seed().catch(err => {
    console.error(err);
    process.exit(1);
});
