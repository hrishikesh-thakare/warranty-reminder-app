import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import {
  differenceInDays,
  differenceInSeconds,
  parseISO,
  subDays,
} from "date-fns";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export const notificationService = {
  registerForPushNotificationsAsync: async () => {
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "default",
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: "#FF231F7C",
      });
    }

    try {
      const { status: existingStatus } =
        await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;

      if (existingStatus !== "granted") {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }

      if (finalStatus !== "granted") {
        console.log("Notification permission not granted");
        return null;
      }

      // Get the token (remote push) if possible
      // This will fail in Expo Go, so we catch it
      try {
        const tokenData = await Notifications.getExpoPushTokenAsync({
          projectId: process.env.EXPO_PUBLIC_PROJECT_ID, // Ensure this is set in .env
        });
        return tokenData.data;
      } catch (tokenError) {
        console.warn("Failed to get push token (likely running in Expo Go):", tokenError);
        return "local-notifications-only";
      }

    } catch (e) {

      console.warn(
        "Notification permissions error (expected in Expo Go SDK 53+):",
        e,
      );
    }

    // We don't need the push token for local notifications,
    // and calling getExpoPushTokenAsync throws an error in Expo Go SDK 53+
    // so we return a dummy token or null.
    return "local-notifications-only";
  },

  scheduleWarrantyNotifications: async (
    productName: string,
    expiryDateString: string,
    productId: string,
  ) => {
    // 1. Cancel existing notifications for this product
    const allScheduled =
      await Notifications.getAllScheduledNotificationsAsync();
    const existing = allScheduled.filter(
      (n) => n.content.data?.productId === productId,
    );
    for (const notification of existing) {
      await Notifications.cancelScheduledNotificationAsync(
        notification.identifier,
      );
    }

    // 2. Schedule new notifications
    const expiryDate = parseISO(expiryDateString);
    const now = new Date();

    // Schedule for 30 days before
    const date30DaysBefore = subDays(expiryDate, 30);
    const seconds30 = differenceInSeconds(date30DaysBefore, now);

    if (seconds30 > 0) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: "Warranty Expiring Soon",
          body: `Your warranty for ${productName} expires in 30 days.`,
          data: { productId },
        },
        trigger: {
          type: "timeInterval" as any,
          seconds: seconds30,
          repeats: false,
        },
      });
    }

    // Schedule for 7 days before
    const date7DaysBefore = subDays(expiryDate, 7);
    const seconds7 = differenceInSeconds(date7DaysBefore, now);

    if (seconds7 > 0) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: "Warranty Expiring Next Week",
          body: `Your warranty for ${productName} expires in 7 days!`,
          data: { productId },
        },
        trigger: {
          type: "timeInterval" as any,
          seconds: seconds7,
          repeats: false,
        },
      });
    }

    // Schedule for day-of expiry
    const secondsExpiry = differenceInSeconds(expiryDate, now);

    if (secondsExpiry > 0) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: "Warranty Expired Today",
          body: `Your warranty for ${productName} has expired today.`,
          data: { productId },
        },
        trigger: {
          type: "timeInterval" as any,
          seconds: secondsExpiry,
          repeats: false,
        },
      });
    }
  },

  cancelAllNotifications: async () => {
    await Notifications.cancelAllScheduledNotificationsAsync();
  },

  cancelProductNotifications: async (productId: string) => {
    const allScheduled =
      await Notifications.getAllScheduledNotificationsAsync();
    const existing = allScheduled.filter(
      (n) => n.content.data?.productId === productId,
    );
    for (const notification of existing) {
      await Notifications.cancelScheduledNotificationAsync(
        notification.identifier,
      );
    }
  },

  sendTestNotification: async () => {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: "🔔 Test Notification",
        body: "Success! Your reminder system is working correctly.",
        data: { type: "test" },
      },
      trigger: {
        type: "timeInterval" as any,
        seconds: 2,
        repeats: false,
      },
    });
  },

  send30DayTestNotification: async () => {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: "Warranty Expiring Soon",
        body: "Your warranty for Test Product expires in 30 days.",
        data: { type: "test_30" },
      },
      trigger: {
        type: "timeInterval" as any,
        seconds: 2,
        repeats: false,
      },
    });
  },

  send7DayTestNotification: async () => {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: "Warranty Expiring Next Week",
        body: "Your warranty for Test Product expires in 7 days!",
        data: { type: "test_7" },
      },
      trigger: {
        type: "timeInterval" as any,
        seconds: 2,
        repeats: false,
      },
    });
  },
};
