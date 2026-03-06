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
import { db, auth } from "../services/firebase";
import { createUserWithEmailAndPassword, updateProfile, sendEmailVerification, signOut } from "firebase/auth";
import { doc, setDoc } from "firebase/firestore";
import { COLORS, SPACING, RADIUS, SHADOW, WEB_MAX_WIDTH } from "../constants/theme";
import { ArrowLeft, User, Phone } from "lucide-react-native";
import { GoogleLogin } from "../components/GoogleLogin";

export const RegisterScreen = ({ navigation }: any) => {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [nameError, setNameError] = useState("");
  const [phoneError, setPhoneError] = useState("");
  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [confirmError, setConfirmError] = useState("");

  const validate = () => {
    let valid = true;
    if (!name.trim()) {
      setNameError("Full name is required"); valid = false;
    } else setNameError("");

    if (!phone.trim()) {
      setPhoneError("Phone number is required"); valid = false;
    } else setPhoneError("");

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email.trim()) {
      setEmailError("Email is required"); valid = false;
    } else if (!emailRegex.test(email.trim())) {
      setEmailError("Invalid email address"); valid = false;
    } else setEmailError("");

    if (!password) {
      setPasswordError("Password is required"); valid = false;
    } else if (password.length < 6) {
      setPasswordError("Password must be at least 6 characters"); valid = false;
    } else setPasswordError("");

    if (!confirmPassword) {
      setConfirmError("Please confirm your password"); valid = false;
    } else if (password !== confirmPassword) {
      setConfirmError("Passwords do not match"); valid = false;
    } else setConfirmError("");

    return valid;
  };

  const handleRegister = async () => {
    if (!validate()) return;
    setLoading(true);
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email.trim(), password);
      const user = userCredential.user;

      // Update Firebase Auth profile
      await updateProfile(user, { displayName: name.trim() });

      // Save user details to Firestore
      await setDoc(doc(db, "users", user.uid), {
        full_name: name.trim(),
        phone_number: phone.trim(),
        email: email.trim(),
        created_at: new Date().toISOString(),
      }, { merge: true });

      // Send verification email
      await sendEmailVerification(user);

      // Immediately sign them out so they are forced to log in AFTER verifying
      await signOut(auth);

      Alert.alert(
        "Check your email",
        "We've sent a verification link to your email address. Please verify your email before logging in.",
        [{ text: "OK", onPress: () => navigation.navigate("AuthLogin") }]
      );

    } catch (error: any) {
      Alert.alert("Registration Failed", error.message);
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
          <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
            <ArrowLeft size={20} color={COLORS.text} />
          </TouchableOpacity>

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
            <Input
              label="Full Name"
              value={name}
              onChangeText={(t) => { setName(t); setNameError(""); }}
              placeholder="Enter your name"
              error={nameError}
            />
            <Input
              label="Phone Number"
              value={phone}
              onChangeText={(t) => { setPhone(t); setPhoneError(""); }}
              placeholder="e.g. +1 234 567 890"
              keyboardType="phone-pad"
              error={phoneError}
            />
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
              placeholder="Min. 6 characters"
              secureTextEntry
              error={passwordError}
            />
            <Input
              label="Confirm Password"
              value={confirmPassword}
              onChangeText={(t) => { setConfirmPassword(t); setConfirmError(""); }}
              placeholder="Repeat your password"
              secureTextEntry
              error={confirmError}
            />
            <Button title="Create Account" onPress={handleRegister} loading={loading} size="large" />

            <GoogleLogin loading={loading} />
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>Already have an account? </Text>
            <TouchableOpacity onPress={() => navigation.goBack()}>
              <Text style={styles.footerLink}>Sign in</Text>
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
    padding: SPACING.l,
    paddingTop: SPACING.xxl,
  },
  inner: {
    width: "100%",
    maxWidth: WEB_MAX_WIDTH ? 440 : undefined,
    alignSelf: "center",
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.m,
    backgroundColor: COLORS.card,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: SPACING.xl,
    ...SHADOW.sm,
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
