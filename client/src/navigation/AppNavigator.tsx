import React, { useEffect, useState } from "react";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { User, onAuthStateChanged, signOut } from "firebase/auth";
import { auth } from "../services/firebase";
import { LoginScreen } from "../screens/LoginScreen";
import { RegisterScreen } from "../screens/RegisterScreen";
import { ForgotPasswordScreen } from "../screens/ForgotPasswordScreen";
import { TabNavigator } from "./TabNavigator";
import { ProductDetailScreen } from "../screens/ProductDetailScreen";
import { EditProductScreen } from "../screens/EditProductScreen";
import { JoinFamilyScreen } from "../screens/JoinFamilyScreen";
import { FamilyDashboardScreen } from "../screens/FamilyDashboardScreen";
import { OCRScannerScreen } from "../screens/OCRScannerScreen";
import { ServiceCenterMapScreen } from "../screens/ServiceCenterMapScreen";
import { EditProfileScreen } from "../screens/EditProfileScreen";
import { familyService, FamilyInvitation } from "../services/familyService";
import { notificationService } from "../services/notificationService";
import { View, ActivityIndicator } from "react-native";
import { COLORS } from "../constants/theme";

import { userService } from "../services/userService";
import AsyncStorage from "@react-native-async-storage/async-storage";

const Stack = createNativeStackNavigator();

export const AppNavigator = () => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [pendingInvitation, setPendingInvitation] = useState<FamilyInvitation | null>(null);

  const checkInvitations = async () => {
    try {
      const invites = await familyService.checkMyInvitations();
      if (invites && invites.length > 0) {
        setPendingInvitation(invites[0]);
      } else {
        setPendingInvitation(null);
      }
    } catch (error) {
      console.error("Error checking invitations:", error);
    }
  };

  const syncVaultPin = async (uid: string) => {
    try {
      const profile = await userService.getUserProfile(uid);
      if (profile?.vault_pin_hash) {
        await AsyncStorage.setItem("digilocker_pin_hash", profile.vault_pin_hash);
      }
    } catch (error) {
      console.error("Error syncing vault pin:", error);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user && !user.emailVerified) {
        await signOut(auth);
        setUser(null);
        setPendingInvitation(null);
      } else {
        setUser(user);
        if (user) {
          checkInvitations();
          syncVaultPin(user.uid);
          notificationService.registerForPushNotificationsAsync();
        } else {
          setPendingInvitation(null);
        }
      }
      setLoading(false);
    });

    return unsubscribe;
  }, []);

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: COLORS.background }}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {!!user && user.emailVerified ? (
          pendingInvitation ? (
            <Stack.Screen name="JoinFamily">
              {(props) => (
                <JoinFamilyScreen
                  {...props}
                  invitation={pendingInvitation}
                  onComplete={() => setPendingInvitation(null)}
                />
              )}
            </Stack.Screen>
          ) : (
            <>
              <Stack.Screen name="MainApp" component={TabNavigator} />
              <Stack.Screen
                name="ProductDetail"
                component={ProductDetailScreen}
                options={{ headerShown: false }}
                getId={({ params }) => (params as any)?.productId}
              />
              <Stack.Screen
                name="EditProduct"
                component={EditProductScreen}
                options={{ headerShown: false }}
              />
              <Stack.Screen
                name="FamilyDashboard"
                component={FamilyDashboardScreen}
                options={{ headerShown: false }}
              />
              <Stack.Screen
                name="OCRScanner"
                component={OCRScannerScreen}
                options={{ headerShown: false }}
              />
              <Stack.Screen
                name="ServiceCenterMap"
                component={ServiceCenterMapScreen}
                options={{ headerShown: false }}
              />
              <Stack.Screen
                name="EditProfile"
                component={EditProfileScreen}
                options={{ headerShown: false }}
              />
            </>
          )
        ) : (
          <>
            <Stack.Screen name="AuthLogin" component={LoginScreen} />
            <Stack.Screen name="AuthRegister" component={RegisterScreen} />
            <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
};
