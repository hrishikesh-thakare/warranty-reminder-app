import React from "react";
import { Platform, StyleSheet } from "react-native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { DashboardScreen } from "../screens/DashboardScreen";
import { AddProductScreen } from "../screens/AddProductScreen";
import { ServiceDirectoryScreen } from "../screens/ServiceDirectoryScreen";
import { DigiLockerScreen } from "../screens/DigiLockerScreen";
import { ProfileScreen } from "../screens/ProfileScreen";
import { OCRScannerScreen } from "../screens/OCRScannerScreen";
import { Home, PlusCircle, User, Lock, Globe, ScanLine } from "lucide-react-native";
import { COLORS, SPACING, RADIUS } from "../constants/theme";

const Tab = createBottomTabNavigator();

export const TabNavigator = () => {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: COLORS.primary,
        tabBarInactiveTintColor: COLORS.textTertiary,
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "600",
          marginTop: -2,
        },
        tabBarStyle: {
          backgroundColor: COLORS.card,
          borderTopWidth: 0,
          paddingBottom: Platform.OS === "ios" ? 24 : 8,
          paddingTop: 8,
          height: Platform.OS === "ios" ? 88 : 64,
          elevation: 8,
          shadowColor: "#000",
          shadowOffset: { width: 0, height: -2 },
          shadowOpacity: 0.06,
          shadowRadius: 8,
          ...(Platform.OS === "web" ? {
            maxWidth: 720,
            alignSelf: "center" as const,
            width: "100%",
          } : {}),
        },
        tabBarItemStyle: {
          paddingVertical: 4,
        },
      }}
    >
      <Tab.Screen
        name="Dashboard"
        component={DashboardScreen}
        options={{
          tabBarLabel: "Home",
          tabBarIcon: ({ color, size }) => <Home color={color} size={size - 2} />,
        }}
      />
      <Tab.Screen
        name="AddProduct"
        component={AddProductScreen}
        options={{
          tabBarLabel: "Add",
          tabBarIcon: ({ color, size }) => <PlusCircle color={color} size={size - 2} />,
        }}
      />
      <Tab.Screen
        name="Scan"
        component={OCRScannerScreen}
        options={{
          tabBarLabel: "Scan",
          tabBarIcon: ({ color, size }) => <ScanLine color={color} size={size - 2} />,
        }}
      />
      <Tab.Screen
        name="Locker"
        component={DigiLockerScreen}
        options={{
          tabBarLabel: "Vault",
          tabBarIcon: ({ color, size }) => <Lock color={color} size={size - 2} />,
        }}
      />
      <Tab.Screen
        name="Support"
        component={ServiceDirectoryScreen}
        options={{
          tabBarLabel: "Support",
          tabBarIcon: ({ color, size }) => <Globe color={color} size={size - 2} />,
        }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{
          tabBarLabel: "Profile",
          tabBarIcon: ({ color, size }) => <User color={color} size={size - 2} />,
        }}
      />
    </Tab.Navigator>
  );
};
