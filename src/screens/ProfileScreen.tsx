import { View, Text, StyleSheet, Alert } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { COLORS, SPACING } from "../constants/theme";
import { User as UserIcon, Bell } from "lucide-react-native";
import { Button } from "../components/ui/Button";
import { notificationService } from "../services/notificationService";

export const ProfileScreen = ({ navigation }: any) => {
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

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <View style={styles.header}>
          <View style={styles.avatar}>
            <UserIcon size={40} color={COLORS.primary} />
          </View>
          <Text style={styles.email}>Guest User</Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>About</Text>
          <Text style={styles.info}>Version 1.0.0</Text>
          <Text style={styles.info}>Warranty Reminder App</Text>
          <Text style={styles.info}>Authentication: Disabled</Text>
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
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    flex: 1,
    padding: SPACING.m,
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
