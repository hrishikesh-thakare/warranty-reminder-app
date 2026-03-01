import React, { useEffect, useState } from "react";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Session } from "@supabase/supabase-js";
import { supabase } from "../services/supabase";
import { LoginScreen } from "../screens/LoginScreen";
import { RegisterScreen } from "../screens/RegisterScreen";
import { TabNavigator } from "./TabNavigator";
import { ProductDetailScreen } from "../screens/ProductDetailScreen";
import { EditProductScreen } from "../screens/EditProductScreen";
import { JoinFamilyScreen } from "../screens/JoinFamilyScreen";
import { FamilyDashboardScreen } from "../screens/FamilyDashboardScreen";
import { familyService, FamilyInvitation } from "../services/familyService";
import { View, ActivityIndicator } from "react-native";
import { COLORS } from "../constants/theme";

const Stack = createNativeStackNavigator();

export const AppNavigator = () => {
  const [session, setSession] = useState<Session | null>(null);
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

  useEffect(() => {
    const initSession = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      setSession(session);
      if (session) {
        await checkInvitations();
      }
      setLoading(false);
    };
    initSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, newSession) => {
      setSession(newSession);
      if (newSession) {
        setLoading(true);
        await checkInvitations();
        setLoading(false);
      } else {
        setPendingInvitation(null);
        setLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {!!session ? (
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
                options={{ headerShown: true, title: "Product Details" }}
                getId={({ params }) => (params as any)?.productId}
              />
              <Stack.Screen
                name="EditProduct"
                component={EditProductScreen}
                options={{ headerShown: true, title: "Edit Product" }}
              />
              <Stack.Screen
                name="FamilyDashboard"
                component={FamilyDashboardScreen}
                options={{ headerShown: true, title: "Family Sharing" }}
              />
            </>
          )
        ) : (
          <>
            <Stack.Screen name="AuthLogin" component={LoginScreen} />
            <Stack.Screen name="AuthRegister" component={RegisterScreen} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
};
