import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Alert,
  ActivityIndicator,
  ScrollView,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { COLORS, SPACING } from "../constants/theme";
import { User as UserIcon, Bell, LogOut, Users } from "lucide-react-native";
import { Button } from "../components/ui/Button";
import { notificationService } from "../services/notificationService";
import { supabase } from "../services/supabase";

export const ProfileScreen = ({ navigation }: any) => {
  const [email, setEmail] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) {
        setEmail(user.email ?? null);
      }
    });
  }, []);

  const handleTestNotification = async () => {
    try {
      await notificationService.sendTestNotification();
      Alert.alert(
        "Notification Scheduled",
        "A test notification will arrive in 5 seconds. You can close the app or lock your screen to see it.",
      );
    } catch (error) {
      Alert.alert("Error", "Failed to schedule test notification.");
      console.error(error);
    }
  };

  const handleLogout = async () => {
    Alert.alert("Log Out", "Are you sure you want to log out?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Log Out",
        style: "destructive",
        onPress: async () => {
          setLoading(true);
          try {
            await supabase.auth.signOut();
            // AppNavigator will automatically handle the redirect to Login based on session state
          } catch (error: any) {
            Alert.alert("Error", error.message || "Failed to log out");
            setLoading(false);
          }
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View style={styles.avatar}>
            <UserIcon size={40} color={COLORS.primary} />
          </View>
          <Text style={styles.email}>{email || "Loading..."}</Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Family</Text>
          <Button
            title="Family Sharing"
            icon={<Users size={20} color={COLORS.white} />}
            onPress={() => navigation.navigate("FamilyDashboard")}
            style={styles.testButton}
          />
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Tools & Testing</Text>
          <Button
            title="Send Basic Test Notification"
            onPress={handleTestNotification}
            variant="outline"
            style={styles.testButton}
          />
          <Button
            title="Test 30-Day Reminder"
            onPress={async () => {
              await notificationService.send30DayTestNotification();
              Alert.alert("Success", "30-day reminder scheduled (2s delay)");
            }}
            variant="outline"
            style={styles.testButton}
          />
          <Button
            title="Test 7-Day Reminder"
            onPress={async () => {
              await notificationService.send7DayTestNotification();
              Alert.alert("Success", "7-day reminder scheduled (2s delay)");
            }}
            variant="outline"
            style={styles.testButton}
          />
          <Text style={styles.helperText}>
            Test if your phone's notification permissions and warning messages
            are setup correctly.
          </Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Account</Text>
          <Button
            title="Log Out"
            onPress={handleLogout}
            variant="danger"
            loading={loading}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    flexGrow: 1, // Use flexGrow instead of flex for ScrollView content
    padding: SPACING.m,
    paddingBottom: SPACING.xl * 2, // Add extra padding at the bottom
  },
  header: {
    alignItems: "center",
    marginBottom: SPACING.xl,
    marginTop: SPACING.xl,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: COLORS.white,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: SPACING.m,
    borderWidth: 1,
    borderColor: COLORS.primary,
  },
  email: {
    fontSize: 18,
    fontWeight: "bold",
    color: COLORS.text,
  },
  section: {
    marginBottom: SPACING.xl,
    backgroundColor: COLORS.card,
    padding: SPACING.m,
    borderRadius: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: COLORS.textSecondary,
    marginBottom: SPACING.m,
  },
  info: {
    fontSize: 14,
    color: COLORS.text,
    marginBottom: 8,
  },
  helperText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 8,
    fontStyle: "italic",
  },
  testButton: {
    marginBottom: SPACING.s,
  },
});
