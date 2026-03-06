import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ScrollView,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { auth } from "../services/firebase";
import { signOut } from "firebase/auth";
import { useFocusEffect } from "@react-navigation/native";
import { userService } from "../services/userService";
import { UserProfile } from "../types";
import { COLORS, SPACING, RADIUS, SHADOW, WEB_MAX_WIDTH } from "../constants/theme";
import { notificationService } from "../services/notificationService";
import {
  User,
  LogOut,
  Bell,
  Users,
  ChevronRight,
  Mail,
  Edit,
} from "lucide-react-native";

export const ProfileScreen = ({ navigation }: any) => {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const user = auth.currentUser;

  const loadProfile = async () => {
    if (!user) return;
    try {
      const data = await userService.getUserProfile(user.uid);
      setProfile(data);
    } catch (error) {
      console.error("Failed to load profile", error);
    }
  };

  useFocusEffect(
    React.useCallback(() => {
      loadProfile();
    }, [user])
  );

  const handleLogout = () => {
    Alert.alert("Logout", "Are you sure you want to sign out?", [
      { text: "Cancel", style: "cancel" },
      { text: "Sign Out", style: "destructive", onPress: () => signOut(auth) },
    ]);
  };

  const handleTestNotification = async () => {
    try {
      await notificationService.sendTestNotification();
      Alert.alert("Sent!", "You should see a local notification in about 2 seconds.");
    } catch (error: any) {
      Alert.alert("Error", error.message || "Failed to send test notification.");
    }
  };

  const handleTest30Day = async () => {
    try {
      await notificationService.send30DayTestNotification();
      Alert.alert("Sent!", "Simulating 30-day warning in 2 seconds...");
    } catch (error: any) {
      Alert.alert("Error", error.message);
    }
  };

  const handleTest7Day = async () => {
    try {
      await notificationService.send7DayTestNotification();
      Alert.alert("Sent!", "Simulating 7-day warning in 2 seconds...");
    } catch (error: any) {
      Alert.alert("Error", error.message);
    }
  };

  const MenuItem = ({
    icon: Icon,
    label,
    sublabel,
    onPress,
    danger,
  }: {
    icon: any;
    label: string;
    sublabel?: string;
    onPress: () => void;
    danger?: boolean;
  }) => (
    <TouchableOpacity style={styles.menuItem} onPress={onPress} activeOpacity={0.7}>
      <View style={[styles.menuIcon, danger && { backgroundColor: COLORS.dangerLight }]}>
        <Icon size={18} color={danger ? COLORS.danger : COLORS.primary} />
      </View>
      <View style={styles.menuContent}>
        <Text style={[styles.menuLabel, danger && { color: COLORS.danger }]}>{label}</Text>
        {sublabel && <Text style={styles.menuSublabel}>{sublabel}</Text>}
      </View>
      <ChevronRight size={18} color={COLORS.textTertiary} />
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Profile</Text>
      </View>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* Profile Card */}
        <View style={styles.profileCard}>
          <View style={styles.avatarContainer}>
            <View style={styles.avatar}>
              <User size={28} color={COLORS.primary} />
            </View>
          </View>
          <Text style={styles.userName}>{profile?.full_name || user?.displayName || "Anonymous User"}</Text>
          <Text style={styles.email}>{profile?.email || user?.email || "user@example.com"}</Text>
          <View style={styles.emailBadge}>
            <Mail size={12} color={COLORS.textSecondary} />
            <Text style={styles.emailBadgeText}>
              {user?.emailVerified ? "Verified" : "Not verified"}
            </Text>
          </View>

          <TouchableOpacity
            style={styles.editButton}
            onPress={() => navigation.navigate("EditProfile")}
          >
            <Edit size={14} color={COLORS.primary} />
            <Text style={styles.editButtonText}>Edit Profile</Text>
          </TouchableOpacity>
        </View>

        {/* Menu Group */}
        <View style={styles.menuGroup}>
          <MenuItem
            icon={Users}
            label="Family Sharing"
            sublabel="Manage shared warranties"
            onPress={() => navigation.navigate("FamilyDashboard")}
          />
        </View>

        {/* Testing Section */}
        <View style={styles.menuGroup}>
          <Text style={styles.groupTitle}>Testing</Text>
          <MenuItem
            icon={Bell}
            label="Simple Test Ping"
            sublabel="Send a basic local notification"
            onPress={handleTestNotification}
          />
          <MenuItem
            icon={Bell}
            label="Mock 30-Day Alert"
            sublabel="Simulate 30 days remaining"
            onPress={handleTest30Day}
          />
          <MenuItem
            icon={Bell}
            label="Mock 7-Day Alert"
            sublabel="Simulate 7 days remaining"
            onPress={handleTest7Day}
          />
        </View>

        {/* Account */}
        <View style={styles.menuGroup}>
          <MenuItem
            icon={LogOut}
            label="Sign Out"
            onPress={handleLogout}
            danger
          />
        </View>

        <Text style={styles.version}>
          WarrantyVault v1.0.0
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    paddingHorizontal: SPACING.l,
    paddingVertical: SPACING.m,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: COLORS.background,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: "700",
    color: COLORS.text,
  },
  scroll: {
    padding: SPACING.l,
    maxWidth: WEB_MAX_WIDTH,
    width: "100%",
    alignSelf: "center",
  },
  profileCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.xl,
    padding: SPACING.l,
    alignItems: "center",
    marginBottom: SPACING.l,
    ...SHADOW.md,
  },
  avatarContainer: {
    marginBottom: SPACING.m,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: COLORS.primaryLight,
    justifyContent: "center",
    alignItems: "center",
  },
  userName: {
    fontSize: 20,
    fontWeight: "700",
    color: COLORS.text,
    marginBottom: 2,
  },
  email: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginBottom: SPACING.m,
  },
  emailBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  emailBadgeText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    fontWeight: "500",
  },
  editButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.surface,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: RADIUS.m,
    marginTop: SPACING.m,
    gap: 6,
    borderWidth: 1,
    borderColor: COLORS.primaryLight,
  },
  editButtonText: {
    fontSize: 14,
    fontWeight: "600",
    color: COLORS.primary,
  },
  menuGroup: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.l,
    ...SHADOW.sm,
    marginBottom: SPACING.m,
    overflow: "hidden",
  },
  groupTitle: {
    fontSize: 13,
    fontWeight: "600",
    color: COLORS.textSecondary,
    padding: SPACING.m,
    paddingBottom: 0,
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: SPACING.m,
  },
  menuIcon: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.m,
    backgroundColor: COLORS.primaryLight,
    justifyContent: "center",
    alignItems: "center",
    marginRight: SPACING.m,
  },
  menuContent: {
    flex: 1,
  },
  menuLabel: {
    fontSize: 15,
    fontWeight: "600",
    color: COLORS.text,
  },
  menuSublabel: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  version: {
    textAlign: "center",
    fontSize: 12,
    color: COLORS.textTertiary,
    marginTop: SPACING.l,
  },
});
