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

    if (!invitedEmail || !familyName) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    const subject = `You're invited to join ${familyName} on Xpire!`;
    const text = `Hi! ${inviterName || "A family member"} has invited you to join their family group "${familyName}" on the Xpire app. 
Login with this email using Google Sign In to accept the invitation.`;

    const html = `
      <div style="font-family: Arial, sans-serif; padding: 20px; color: #333;">
        <h2 style="color: #6c63ff;">You're Invited! 🎉</h2>
        <p><strong>${inviterName || "A family member"}</strong> has invited you to join their family group <strong>"${familyName}"</strong> on the Xpire app.</p>
        <p>By joining, you'll be able to see shared products, track warranties, and manage device receipts together.</p>
        <div style="margin-top: 30px; padding: 15px; background-color: #f5f5f5; border-radius: 8px;">
          <p>To accept, simply open the **Xpire** app on your phone and head to the **Family** tab.</p>
          <p style="font-size: 12px; color: #888;">Make sure to sign in with this email address (${invitedEmail}).</p>
        </div>
        <br />
        <p style="font-size: 12px; color: #666;">If you don't have the app yet, you can download it from the Play Store or App Store.</p>
      </div>
    `;

    await sendEmail(invitedEmail, subject, text, html);

    res.json({ success: true, message: "Invitation email sent" });
  } catch (error) {
    console.error("[Family Invite] Error:", error);
    res.status(500).json({ error: "Failed to send invitation email" });
  }
});

module.exports = router;
