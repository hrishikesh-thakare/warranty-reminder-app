import React from "react";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { DashboardScreen } from "../screens/DashboardScreen";
import { AddProductScreen } from "../screens/AddProductScreen";
import { ServiceDirectoryScreen } from "../screens/ServiceDirectoryScreen";
import { DigiLockerScreen } from "../screens/DigiLockerScreen";
import { ProfileScreen } from "../screens/ProfileScreen";
import { FamilyDashboardScreen } from "../screens/FamilyDashboardScreen";
import { Home, PlusCircle, User, Lock, Globe, Users } from "lucide-react-native";
import { COLORS } from "../constants/theme";

const Tab = createBottomTabNavigator();

export const TabNavigator = () => {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: COLORS.primary,
        tabBarInactiveTintColor: COLORS.textSecondary,
        tabBarStyle: {
          borderTopColor: COLORS.border,
          backgroundColor: COLORS.card,
        },
      }}
    >
      <Tab.Screen
        name="Dashboard"
        component={DashboardScreen}
        options={{
          tabBarIcon: ({ color, size }) => <Home color={color} size={size} />,
        }}
      />
      <Tab.Screen
        name="AddProduct"
        component={AddProductScreen}
        options={{
          tabBarLabel: "Add",
          tabBarIcon: ({ color, size }) => (
            <PlusCircle color={color} size={size} />
          ),
        }}
      />
      <Tab.Screen
        name="Locker"
        component={DigiLockerScreen}
        options={{
          tabBarLabel: "Locker",
          tabBarIcon: ({ color, size }) => <Lock color={color} size={size} />,
        }}
      />
      <Tab.Screen
        name="Support"
        component={ServiceDirectoryScreen}
        options={{
          tabBarLabel: "Support",
          tabBarIcon: ({ color, size }) => <Globe color={color} size={size} />,
        }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{
          tabBarIcon: ({ color, size }) => <User color={color} size={size} />,
        }}
      />
    </Tab.Navigator>
  );
};
