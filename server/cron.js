const cron = require("node-cron");
const { db } = require("./firebase-admin"); // Assumes you have a firebase-admin setup
const { sendEmail } = require("./services/emailService");
const { format, differenceInCalendarDays, parseISO, startOfDay } = require("date-fns");

const getWarrantyEmailHtml = (productName, diffDays, expiryDateFormatted) => {
  const isToday = diffDays === 0;
  const isTomorrow = diffDays === 1;

  let heading = "Warranty Alert";
  let preheader = `Your warranty for ${productName} expires in ${diffDays} days.`;

  if (isToday) {
    heading = "Warranty Expired Today";
    preheader = `Your warranty for ${productName} has expired today.`;
  } else if (isTomorrow) {
    heading = "Warranty Expiring Tomorrow";
    preheader = `Your warranty for ${productName} expires tomorrow.`;
  } else if (diffDays <= 7) {
    heading = "Warranty Expiring Soon";
    preheader = `Your warranty for ${productName} expires in ${diffDays} days!`;
  }

  return `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <meta http-equiv="X-UA-Compatible" content="ie=edge">
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', sans-serif; line-height: 1.6; color: #111827; background-color: #f9fafb; }
        .email-wrapper { width: 100%; background-color: #f9fafb; padding: 20px 0; }
        .email-container { width: 100%; max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1); }
        .header { background: linear-gradient(135deg, #EF4444 0%, #B91C1C 100%); color: white; padding: 40px 30px; text-align: center; }
        .header h1 { font-size: 32px; margin: 0; font-weight: 700; letter-spacing: -0.5px; }
        .content { padding: 40px 30px; }
        .main-card { background-color: #f3f4f6; border-left: 4px solid #EF4444; padding: 30px; margin-bottom: 30px; border-radius: 8px; }
        .main-card .alert-text { font-size: 16px; font-weight: 600; color: #111827; margin-bottom: 20px; line-height: 1.5; }
        .main-card .alert-text strong { color: #EF4444; }
        .details { margin-top: 24px; border-top: 1px solid #e5e7eb; padding-top: 20px; }
        .details p { font-size: 14px; color: #4B5563; margin-bottom: 8px; }
        .footer { background-color: #f9fafb; padding: 24px 30px; text-align: center; border-top: 1px solid #e5e7eb; font-size: 13px; color: #9CA3AF; }
        .footer a { color: #2563EB; text-decoration: none; font-weight: 500; }
        @media (max-width: 600px) {
          .email-container { border-radius: 0; }
          .header { padding: 30px 20px; }
          .header h1 { font-size: 26px; }
          .content { padding: 24px 20px; }
          .main-card { padding: 20px; }
        }
      </style>
    </head>
    <body>
      <div class="email-wrapper">
        <div class="email-container">
          <div class="header">
            <h1>${heading}</h1>
          </div>
          <div class="content">
            <div class="main-card">
              <p class="alert-text">
                Heads up! Your product <strong>${productName}</strong> is nearing the end of its warranty.
              </p>
              <div class="details">
                <p><strong>Status:</strong> ${preheader}</p>
                <p><strong>Expiry Date:</strong> ${expiryDateFormatted}</p>
              </div>
            </div>
            <p style="font-size: 15px; color: #4B5563; text-align: center;">
              Make sure to file any claims before the deadline!
            </p>
          </div>
          <div class="footer">
            <p>Don't have Xpire yet? <a href="#">Download from Play Store</a> or <a href="#">App Store</a></p>
            <p style="margin-top: 12px;">This is an automated reminder. Please don't reply directly to this email.</p>
          </div>
        </div>
      </div>
    </body>
    </html>
  `;
};

// Cron job to check for expiring warranties every day at 9 AM
// 0 9 * * *
const runWarrantyChecksForProduct = async (product, now = new Date()) => {
  if (!product.expiry_date) return false;

  const expiryDate = parseISO(product.expiry_date);
  const diffDays = differenceInCalendarDays(startOfDay(expiryDate), startOfDay(now));

  // If milestone is exactly hit OR if milestone was passed recently (catch-up)
  // For catch-up: if we just added/updated a product, we check if it falls in the ranges
  const is30 = diffDays === 30;
  const is7 = diffDays === 7;
  const is1 = diffDays === 1;
  const is0 = diffDays === 0;

  if (is30 || is7 || is1 || is0) {
    const email = product.added_by_email;
    if (email) {
      const subject = `Warranty Alert: ${product.name}`;
      const expiryFormatted = format(expiryDate, 'MMMM d, yyyy');
      const text = `Your product "${product.name}" warranty expires in ${diffDays} days (on ${expiryFormatted}).`;
      const html = getWarrantyEmailHtml(product.name, diffDays, expiryFormatted);
      console.log(`[Cron] Sending HTML email to ${email} for milestone ${diffDays} days... (HTML length: ${html.length})`);
      await sendEmail(email, subject, text, html);
      return true;
    }
  }
  return false;
};

const runWarrantyChecks = async () => {
  console.log("Running daily warranty check...");
  try {
    const now = new Date();
    const productsRef = db.collection("products");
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
      await runWarrantyChecksForProduct(product, now);
    }
  } catch (error) {
    console.error("Error in daily warranty check:", error);
  }
};

const checkSingleProduct = async (productId) => {
  try {
    const productDoc = await db.collection("products").doc(productId).get();
    if (!productDoc.exists) return { success: false, message: "Product not found" };

    const product = { id: productDoc.id, ...productDoc.data() };
    const now = new Date();

    // Custom logic for "Immediate Catch-up"
    // If user adds it and it's already at < 30 days, send email NOW
    const expiryDate = parseISO(product.expiry_date);
    const diffDays = differenceInCalendarDays(startOfDay(expiryDate), startOfDay(now));

    let triggered = false;
    let milestone = "";

    // We send an email if it's in a warning zone (0, 1, 7, 30)
    // Actually, to make it "smart", if they ADD it when it's at 15 days, 
    // we should probably send the 30-day alert now as a "Welcome/Warning".
    if (diffDays <= 30 && diffDays > 7) milestone = "30";
    else if (diffDays <= 7 && diffDays > 1) milestone = "7";
    else if (diffDays === 1) milestone = "1";
    else if (diffDays === 0) milestone = "0";

    if (milestone) {
      const email = product.added_by_email;
      if (email) {
        const subject = diffDays === 0 ? `Immediate Alert: ${product.name} EXPIRED` : `Immediate Alert: ${product.name} Warranty`;
        const label = diffDays === 0 ? "EXPIRED TODAY" : `expires in ${diffDays} days`;
        const expiryFormatted = format(expiryDate, 'MMMM d, yyyy');
        const text = `You just added "${product.name}". Heads up: its warranty ${label} (on ${expiryFormatted}).`;
        const html = getWarrantyEmailHtml(product.name, diffDays, expiryFormatted);
        await sendEmail(email, subject, text, html);
        triggered = true;
      }
    }

    return { success: true, triggered, milestone, diffDays };
  } catch (error) {
    console.error("Error in single product check:", error);
    throw error;
  }
};

const scheduleWarrantyChecks = () => {
  console.log("Initializing Cron Jobs...");
  cron.schedule("0 9 * * *", runWarrantyChecks);
};

module.exports = { scheduleWarrantyChecks, runWarrantyChecks, checkSingleProduct };
