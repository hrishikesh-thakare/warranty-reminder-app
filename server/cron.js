const cron = require("node-cron");
const { db } = require("./firebase-admin"); // Assumes you have a firebase-admin setup
const { sendEmail } = require("./services/emailService");
const { format, differenceInCalendarDays, parseISO, startOfDay } = require("date-fns");

// Cron job to check for expiring warranties every day at 9 AM
// 0 9 * * *
const runWarrantyChecks = async () => {
  console.log("Running daily warranty check...");
  try {
    const now = new Date();
    const productsRef = db.collection("products");

    // Ideally query specific ranges, but for MVP fetch all and filter or use compound queries
    const snapshot = await productsRef.get();

    if (snapshot.empty) {
      console.log("No products found.");
      return;
    }

    const products = [];
    snapshot.forEach(doc => {
      products.push({ id: doc.id, ...doc.data() });
    });

    for (const product of products) {
      if (!product.expiry_date) continue;

      const expiryDate = parseISO(product.expiry_date);
      const diffDays = differenceInCalendarDays(startOfDay(expiryDate), startOfDay(now));

      // Milestones: 30 days, 7 days, 0 days
      if ([30, 7, 0].includes(diffDays)) {
        // Fetch user email if not in product (product has added_by_email usually)
        const email = product.added_by_email;
        if (email) {
          const subject = `Warranty Alert: ${product.name}`;
          const text = `Your product "${product.name}" warranty expires in ${diffDays} days (on ${format(expiryDate, 'yyyy-MM-dd')}).`;

          await sendEmail(email, subject, text, `<p>${text}</p>`);
        }
      }
    }
  } catch (error) {
    console.error("Error in daily warranty check:", error);
  }
};

const scheduleWarrantyChecks = () => {
  console.log("Initializing Cron Jobs...");
  cron.schedule("0 9 * * *", runWarrantyChecks);
};

module.exports = { scheduleWarrantyChecks, runWarrantyChecks };
