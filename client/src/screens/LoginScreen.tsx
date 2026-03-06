import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TouchableOpacity,
  Image,
} from "react-native";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { auth } from "../services/firebase";
import { signInWithEmailAndPassword, signOut, sendEmailVerification } from "firebase/auth";
import { COLORS, SPACING, RADIUS, SHADOW, WEB_MAX_WIDTH } from "../constants/theme";
import { ShieldCheck } from "lucide-react-native";
import { GoogleLogin } from "../components/GoogleLogin";

export const LoginScreen = ({ navigation }: any) => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");

  const validate = () => {
    let valid = true;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email.trim()) {
      setEmailError("Email is required"); valid = false;
    } else if (!emailRegex.test(email.trim())) {
      setEmailError("Invalid email address"); valid = false;
    } else setEmailError("");
    if (!password) {
      setPasswordError("Password is required"); valid = false;
    } else setPasswordError("");
    return valid;
  };

  const handleLogin = async () => {
    if (!validate()) return;
    setLoading(true);
    try {
      const userCredential = await signInWithEmailAndPassword(auth, email.trim(), password);

      if (!userCredential.user.emailVerified) {
        // Block unverified users
        await signOut(auth);

        Alert.alert(
          "Email Not Verified",
          "Please check your inbox and verify your email address to log in.",
          [
            { text: "Cancel", style: "cancel" },
            {
              text: "Resend Email",
              onPress: async () => {
                try {
                  await sendEmailVerification(userCredential.user);
                  Alert.alert("Sent", "A new verification email has been sent.");
                } catch (e: any) {
                  Alert.alert("Error", e.message);
                }
              }
            }
          ]
        );
        return; // Prevent further execution/navigation
      }

    } catch (error: any) {
      Alert.alert("Login Failed", error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.inner}>
          <View style={styles.brand}>
            <View style={styles.logoheader}>
              <Image source={require("../../assets/icon.png")}
                style={styles.logo}
                resizeMode="contain"
              />
              <Text style={styles.appName}>Xpire</Text>
            </View>
            <Text style={styles.tagline}>Your warranties, organized.</Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.heading}>Welcome back</Text>
            <Text style={styles.subheading}>Sign in to continue</Text>

            <Input
              label="Email"
              value={email}
              onChangeText={(t) => { setEmail(t); setEmailError(""); }}
              placeholder="you@example.com"
              autoCapitalize="none"
              keyboardType="email-address"
              error={emailError}
            />
            <Input
              label="Password"
              value={password}
              onChangeText={(t) => { setPassword(t); setPasswordError(""); }}
              placeholder="Enter your password"
              secureTextEntry
              error={passwordError}
            />

            <TouchableOpacity
              style={styles.forgotLink}
              onPress={() => navigation.navigate("ForgotPassword")}
            >
              <Text style={styles.forgotText}>Forgot password?</Text>
            </TouchableOpacity>

            <Button title="Sign In" onPress={handleLogin} loading={loading} size="large" />

            <GoogleLogin loading={loading} />
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>Don't have an account? </Text>
            <TouchableOpacity onPress={() => navigation.navigate("AuthRegister")}>
              <Text style={styles.footerLink}>Create account</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  logoheader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: SPACING.xl,
  },
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scroll: {
    flexGrow: 1,
    justifyContent: "center",
    padding: SPACING.l,
  },
  inner: {
    width: "100%",
    maxWidth: WEB_MAX_WIDTH ? 440 : undefined,
    alignSelf: "center",
  },
  brand: {
    alignItems: "center",
    marginBottom: SPACING.m,
    marginTop: -SPACING.xxl,
  },
  logo: {
    width: 60,
    height: 60,
  },
  appName: {
    fontSize: 36,
    fontWeight: "800",
    color: COLORS.text,
    letterSpacing: -0.5,
  },
  tagline: {
    fontSize: 18,
    color: COLORS.textSecondary,
    alignSelf: "center",
    marginBottom: SPACING.m,
  },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.xl,
    padding: SPACING.l,
    // ...SHADOW.md,
    borderWidth: 1,
  },
  heading: {
    fontSize: 28,
    fontWeight: "700",
    color: COLORS.text,
    marginBottom: 2,
  },
  subheading: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginBottom: SPACING.l,
  },
  forgotLink: {
    alignSelf: "flex-end",
    marginBottom: SPACING.m,
    marginTop: -SPACING.xs,
  },
  forgotText: {
    fontSize: 13,
    color: COLORS.primary,
    fontWeight: "600",
  },
  footer: {
    flexDirection: "row",
    justifyContent: "center",
    marginTop: SPACING.l,
  },
  footerText: {
    fontSize: 14,
    color: COLORS.textSecondary,
  },
  footerLink: {
    fontSize: 14,
    fontWeight: "600",
    color: COLORS.primary,
  },
});
