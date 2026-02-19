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
import { View, ActivityIndicator } from "react-native";
import { COLORS } from "../constants/theme";

const Stack = createNativeStackNavigator();

export const AppNavigator = () => {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      setLoading(false);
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
        {true ? (
          <>
            <Stack.Screen name="MainApp" component={TabNavigator} />
            <Stack.Screen
              name="ProductDetail"
              component={ProductDetailScreen}
              options={{ headerShown: true, title: "Product Details" }}
              getId={({ params }) => params.productId}
            />
            <Stack.Screen
              name="EditProduct"
              component={EditProductScreen}
              options={{ headerShown: true, title: "Edit Product" }}
            />
          </>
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
