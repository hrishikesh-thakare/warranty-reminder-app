import React, { useState } from "react";
import { StyleSheet, View, Text, TouchableOpacity, Alert } from "react-native";
import * as WebBrowser from "expo-web-browser";
import * as Crypto from "expo-crypto";
import * as Linking from "expo-linking";
import { auth, db, GoogleAuthProvider, signInWithCredential } from "../services/firebase";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { COLORS, SPACING, RADIUS, SHADOW } from "../constants/theme";
import { Chrome } from "lucide-react-native";

WebBrowser.maybeCompleteAuthSession();

const GOOGLE_CLIENT_ID = "826100961178-o44hl9aqtssqhk72m644ra12ir8ept67.apps.googleusercontent.com";
const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL || "http://localhost:3000";
// Use our own Express backend as the OAuth callback (bypasses broken Expo proxy)
// We use the dynamic BACKEND_URL (e.g. from localtunnel) for physical devices
const REDIRECT_URI = `${BACKEND_URL}/auth/google/callback`;

export const GoogleLogin = ({ loading: parentLoading }: { loading?: boolean }) => {
    const [isLoading, setIsLoading] = useState(false);

    const handleGoogleLogin = async () => {
        try {
            setIsLoading(true);
            console.log("[Google Auth] Starting OAuth flow via backend callback...");

            // Generate a nonce for security (required for id_token response type)
            const nonce = await Crypto.digestStringAsync(
                Crypto.CryptoDigestAlgorithm.SHA256,
                String(Date.now()) + Math.random().toString()
            );

            // This is the URL Expo Go will listen for to intercept the deep link
            const returnUrl = Linking.createURL("auth-callback");
            console.log("[Google Auth] App return URL:", returnUrl);

            // Build Google OAuth URL — authorization code flow
            const params = new URLSearchParams({
                client_id: GOOGLE_CLIENT_ID,
                redirect_uri: REDIRECT_URI,
                response_type: "code",
                scope: "openid email profile",
                access_type: "offline",
                prompt: "select_account",
                // Pass the app's deep link URL via state — our server uses it
                // to redirect back to the app after exchanging the code for tokens
                state: encodeURIComponent(returnUrl),
            });

            const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
            console.log("[Google Auth] Opening browser...");

            // Open Chrome Custom Tab. When the callback page redirects to exp://...,
            // Android intercepts it and openAuthSessionAsync captures the URL.
            const result = await WebBrowser.openAuthSessionAsync(authUrl, returnUrl);
            console.log("[Google Auth] Browser result:", result.type);

            if (result.type === "success" && result.url) {
                // Extract id_token from the deep link URL
                const match = result.url.match(/id_token=([^&]+)/);
                if (match) {
                    const idToken = decodeURIComponent(match[1]);
                    console.log("[Google Auth] Token received, signing into Firebase...");
                    await handleFirebaseAuth(idToken);
                } else {
                    console.warn("[Google Auth] No id_token in callback URL:", result.url);
                    Alert.alert("Login Failed", "Could not retrieve token. Please try again.");
                }
            } else if (result.type === "cancel" || result.type === "dismiss") {
                console.log("[Google Auth] User cancelled/dismissed the login flow.");
            } else {
                console.log("[Google Auth] Unexpected result:", result.type);
            }
        } catch (error: any) {
            console.error("[Google Auth] Error:", error);
            Alert.alert("Login Error", error.message || "An unexpected error occurred.");
        } finally {
            setIsLoading(false);
        }
    };

    const handleFirebaseAuth = async (idToken: string) => {
        try {
            const credential = GoogleAuthProvider.credential(idToken);
            const userCredential = await signInWithCredential(auth, credential);
            const user = userCredential.user;
            console.log("[Google Auth] Firebase sign-in successful for:", user.email);

            // Create user record in Firestore if it doesn't exist
            const userDoc = await getDoc(doc(db, "users", user.uid));
            if (!userDoc.exists()) {
                await setDoc(doc(db, "users", user.uid), {
                    full_name: user.displayName || "Google User",
                    email: user.email,
                    photo_url: user.photoURL,
                    created_at: new Date().toISOString(),
                    phone_number: "",
                }, { merge: true });
                console.log("[Google Auth] New user record created in Firestore.");
            }
            console.log("[Google Auth] Login complete!");
        } catch (error: any) {
            console.error("[Google Auth] Firebase/Firestore Error:", error);
            Alert.alert("Authentication Error", error.message || "Failed to sign in with Google.");
        }
    };

    return (
        <View style={styles.container}>
            <View style={styles.dividerContainer}>
                <View style={styles.line} />
                <Text style={styles.orText}>OR</Text>
                <View style={styles.line} />
            </View>

            <TouchableOpacity
                style={[styles.button, (parentLoading || isLoading) && styles.disabled]}
                onPress={handleGoogleLogin}
                disabled={parentLoading || isLoading}
                activeOpacity={0.8}
            >
                <View style={styles.googleIcon}>
                    <Chrome size={20} color={COLORS.text} />
                </View>
                <Text style={styles.buttonText}>
                    {isLoading ? "Signing in..." : "Continue with Google"}
                </Text>
            </TouchableOpacity>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        marginTop: SPACING.l,
        width: "100%",
    },
    dividerContainer: {
        flexDirection: "row",
        alignItems: "center",
        marginBottom: SPACING.l,
    },
    line: {
        flex: 1,
        height: 1,
        backgroundColor: COLORS.border,
    },
    orText: {
        marginHorizontal: SPACING.m,
        color: COLORS.textTertiary,
        fontSize: 12,
        fontWeight: "600",
    },
    button: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: COLORS.white,
        paddingVertical: 12,
        borderRadius: RADIUS.m,
        borderWidth: 1,
        borderColor: COLORS.border,
        ...SHADOW.sm,
    },
    disabled: {
        opacity: 0.6,
    },
    googleIcon: {
        marginRight: 12,
    },
    buttonText: {
        fontSize: 15,
        fontWeight: "600",
        color: COLORS.text,
    },
});
