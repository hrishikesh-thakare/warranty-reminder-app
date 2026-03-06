const express = require("express");
const router = express.Router();
const { sendEmail } = require("../services/emailService");
const admin = require("firebase-admin");

// ─────────────────────────────────────────────────────────
// POST /api/family/invite
// Body: { familyName, invitedEmail, inviterName }
// ─────────────────────────────────────────────────────────
router.post("/invite", async (req, res) => {
  try {
    const { familyName, invitedEmail, inviterName } = req.body;
    console.log(req.body);
    if (!invitedEmail || !familyName) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    const subject = `You're invited to ${familyName} by ${inviterName || "a family member"}`;
    const text = `Hi! ${inviterName || "A family member"} has invited you to join "${familyName}" on the Xpire app. 
Login with this email using Google Sign In to accept the invitation.`;

    const html = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <meta http-equiv="X-UA-Compatible" content="ie=edge">
      <style>
        * {
          margin: 0;
          padding: 0;
          box-sizing: border-box;
        }
        body {
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', sans-serif;
          line-height: 1.6;
          color: #111827;
          background-color: #f9fafb;
        }
        .email-wrapper {
          width: 100%;
          background-color: #f9fafb;
        }
        .email-container {
          width: 100%;
          max-width: 600px;
          margin: 0 auto;
          background-color: #ffffff;
        }
        .header {
          background: linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%);
          color: white;
          padding: 50px 30px;
          text-align: center;
          width: 100%;
        }
        .header h1 {
          font-size: 36px;
          margin: 0;
          font-weight: 700;
          letter-spacing: -0.5px;
        }
        .content {
          padding: 40px 30px;
        }
        .main-card {
          background-color: #f3f4f6;
          border-left: 4px solid #2563EB;
          padding: 30px;
          margin-bottom: 30px;
          border-radius: 8px;
        }
        .main-card .invitation-text {
          font-size: 16px;
          font-weight: 600;
          color: #111827;
          margin-bottom: 20px;
          line-height: 1.5;
        }
        .main-card .invitation-text strong {
          color: #2563EB;
        }
        .benefits {
          margin-bottom: 24px;
        }
        .benefits p {
          font-size: 14px;
          color: #6B7280;
          margin-bottom: 12px;
          font-weight: 500;
        }
        .benefits ul {
          list-style: none;
          padding: 0;
          margin: 0;
        }
        .benefits li {
          font-size: 14px;
          color: #6B7280;
          margin-bottom: 10px;
          padding-left: 24px;
          position: relative;
        }
        .benefits li:before {
          content: "";
          position: absolute;
          left: 0;
          top: 2px;
          width: 6px;
          height: 6px;
          background-color: #2563EB;
          border-radius: 50%;
        }
        .steps-container {
          margin-top: 28px;
        }
        .steps-container h3 {
          font-size: 15px;
          font-weight: 600;
          color: #111827;
          margin-bottom: 16px;
        }
        .steps-container ol {
          margin: 0;
          padding-left: 20px;
          list-style: decimal;
        }
        .steps-container li {
          font-size: 14px;
          color: #6B7280;
          margin-bottom: 12px;
          line-height: 1.6;
        }
        .steps-container strong {
          color: #2563EB;
          font-weight: 600;
        }
        .footer {
          background-color: #f9fafb;
          padding: 24px 30px;
          text-align: center;
          border-top: 1px solid #e5e7eb;
          font-size: 13px;
          color: #9CA3AF;
        }
        .footer a {
          color: #2563EB;
          text-decoration: none;
          font-weight: 500;
        }
        .divider {
          height: 1px;
          background-color: #e5e7eb;
          margin: 0;
        }
        @media (max-width: 600px) {
          .email-container {
            border-radius: 0;
            width: 100%;
}
          .header {
            padding: 36px 20px;
          }
          .header h1 {
            font-size: 28px;
          }
          .content {
            padding: 28px 20px;
          }
          .main-card {
            padding: 24px 20px;
            margin-bottom: 24px;
          }
          .main-card .invitation-text {
            font-size: 15px;
          }
          .benefits p {
            font-size: 13px;
          }
          .benefits li {
            font-size: 13px;
            padding-left: 22px;
          }
          .steps-container h3 {
            font-size: 14px;
          }
          .steps-container li {
            font-size: 13px;
          }
          .footer {
            padding: 20px;
            font-size: 12px;
          }
        }
      </style>
    </head>
    <body>
      <div class="email-wrapper">
        <div class="email-container">
          <div class="header">
            <h1>You're Invited</h1>
          </div>

          <div class="content">
            <div class="main-card">
              <p class="invitation-text">
                <strong>${inviterName || "Someone"}</strong> invited you to join the <strong>${familyName}</strong> family on Xpire
              </p>

              <div class="benefits">
                <p>Once you join, you'll be able to:</p>
                <ul>
                  <li>See shared products and warranties</li>
                  <li>Track device receipts together</li>
                  <li>Get reminder notifications for the whole family</li>
                </ul>
              </div>

              <div class="divider"></div>

              <div class="steps-container">
                <h3>How to accept:</h3>
                <ol>
                  <li>Open the <strong>Xpire</strong> app</li>
                  <li>Sign in with <strong>${invitedEmail}</strong></li>
                  <li>Go to the <strong>Family</strong> tab</li>
                  <li>Tap <strong>Accept</strong> to join</li>
                </ol>
              </div>
            </div>
          </div>

          <div class="footer">
            <p>Don't have Xpire yet? <a href="#">Download from Play Store</a> or <a href="#">App Store</a></p>
            <p style="margin-top: 12px;">This is an automated message. Please don't reply to this email.</p>
          </div>
        </div>
      </div>
    </body>
    </html>
    `;

    await sendEmail(invitedEmail, subject, text, html);

    res.json({ success: true, message: "Invitation email sent" });
  } catch (error) {
    console.error("[Family Invite] Error:", error);
    res.status(500).json({ error: "Failed to send invitation email" });
  }
});

module.exports = router;
