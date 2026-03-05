const express = require("express");
const router = express.Router();

const GOOGLE_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID || "826100961178-o44hl9aqtssqhk72m644ra12ir8ept67.apps.googleusercontent.com";
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;

/**
 * GET /auth/google/callback
 *
 * Google redirects here with ?code=xxx&state=xxx after user picks their account.
 * We exchange the code for tokens server-side, then redirect to the Expo app
 * via deep link (exp://) with the id_token.
 */
router.get("/callback", async (req, res) => {
  const { code, state } = req.query;

  if (!code) {
    return res.status(400).send("Missing authorization code.");
  }

  // Build the redirect_uri from the actual incoming request so it matches
  // what the client originally sent to Google (e.g. our secure tunnel URL).
  // This is required by Google OAuth.
  const protocol = req.headers["x-forwarded-proto"] || req.protocol;
  const host = req.headers["x-forwarded-host"] || req.get("host"); // includes port
  const REDIRECT_URI = `${protocol}://${host}${req.baseUrl}/callback`;
  console.log("[Auth] Using redirect_uri:", REDIRECT_URI);

  try {
    // Exchange authorization code for tokens
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code: code,
        client_id: GOOGLE_CLIENT_ID,
        client_secret: GOOGLE_CLIENT_SECRET,
        redirect_uri: REDIRECT_URI,
        grant_type: "authorization_code",
      }).toString(),
    });

    const tokens = await tokenResponse.json();

    if (tokens.error) {
      console.error("[Auth] Token exchange error:", tokens);
      return res.status(400).send(`Token exchange failed: ${tokens.error_description || tokens.error}`);
    }

    const idToken = tokens.id_token;
    const returnUrl = state ? decodeURIComponent(state) : null;

    if (idToken && returnUrl) {
      // Redirect back to the Expo app with the id_token via deep link
      const appUrl = `${returnUrl}?id_token=${encodeURIComponent(idToken)}`;
      console.log("[Auth] Redirecting to app:", returnUrl.split("?")[0]);
      return res.redirect(appUrl);
    } else {
      return res.status(400).send("Token exchange succeeded but missing id_token or return URL.");
    }
  } catch (error) {
    console.error("[Auth] Callback error:", error);
    return res.status(500).send("Internal server error during authentication.");
  }
});

module.exports = router;
