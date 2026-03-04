const nodemailer = require("nodemailer");

// ─── Email Service ──────────────────────────────────────
// Gmail: use port 465 + secure:true, or port 587 + secure:false
// SMTP_PASS must be a Gmail "App Password" (16 chars):
//   https://myaccount.google.com/apppasswords

const smtpPort = parseInt(process.env.SMTP_PORT || "465");

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || "smtp.gmail.com",
  port: smtpPort,
  secure: smtpPort === 465, // true for 465, false for 587
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

const sendEmail = async (to, subject, text, html) => {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
    console.log(`[Mock Email] To: ${to}, Subject: ${subject}`);
    console.log(`[Mock Email] Body: ${text}`);
    console.log("[Mock Email] Set SMTP_USER and SMTP_PASS in .env to send real emails.");
    return;
  }

  try {
    const info = await transporter.sendMail({
      from: process.env.SMTP_FROM || `"Warranty Reminder" <${process.env.SMTP_USER}>`,
      to,
      subject,
      text,
      html,
    });
    console.log("Email sent: %s", info.messageId);
    return info;
  } catch (error) {
    console.error("Error sending email:", error.message || error);
    throw error;
  }
};

module.exports = {
  sendEmail,
};
