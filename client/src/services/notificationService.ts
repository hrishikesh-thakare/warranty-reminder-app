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

    const diffDays = differenceInDays(expiryDate, now);

    // --- Immediate Alerts (Catch-up) ---
    // If we are already in the warning zone, show notifications NOW
    if (diffDays <= 30 && diffDays >= 0) {
      let title = "";
      let body = "";

      if (diffDays === 0) {
        title = "Warranty Expired Today";
        body = `Your warranty for ${productName} has expired today.`;
      } else if (diffDays === 1) {
        title = "Warranty Expiring Tomorrow";
        body = `Heads up! Your warranty for ${productName} expires tomorrow.`;
      } else if (diffDays <= 7) {
        title = "Warranty Expiring This Week";
        body = `Heads up! Your warranty for ${productName} expires in ${diffDays} days.`;
      } else {
        title = "Warranty Expiring Soon";
        body = `Heads up! Your warranty for ${productName} expires in ${diffDays} days.`;
      }

      await Notifications.scheduleNotificationAsync({
        content: {
          title,
          body,
          data: { productId },
          sound: true,
        },
        trigger: {
          type: "timeInterval" as any,
          seconds: 1, // Trigger almost immediately
          repeats: false,
          channelId: "default",
        },
      });
    }

    // --- Future Scheduled Alerts ---
    // Helper to safely schedule future notifications
    const scheduleFutureNotification = async (daysBefore: number, title: string, body: string) => {
      const targetDate = subDays(expiryDate, daysBefore);
      const secondsUntil = differenceInSeconds(targetDate, now);

      if (secondsUntil > 0) {
        await Notifications.scheduleNotificationAsync({
          content: { title, body, data: { productId }, sound: true },
          trigger: { type: "timeInterval" as any, seconds: secondsUntil, repeats: false, channelId: "default" },
        });
      }
    };

    // Schedule for 30 days before
    await scheduleFutureNotification(30, "Warranty Expiring Soon", `Your warranty for ${productName} expires in 30 days.`);

    // Schedule for 7 days before
    await scheduleFutureNotification(7, "Warranty Expiring Next Week", `Your warranty for ${productName} expires in 7 days!`);

    // Schedule for 1 day before
    await scheduleFutureNotification(1, "Warranty Expiring Tomorrow", `Your warranty for ${productName} expires tomorrow!`);

    // Schedule for day-of expiry
    await scheduleFutureNotification(0, "Warranty Expired Today", `Your warranty for ${productName} has expired today.`);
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
        sound: true,
      },
      trigger: {
        type: "timeInterval" as any,
        seconds: 2,
        repeats: false,
        channelId: "default",
      },
    });
  },

  send30DayTestNotification: async () => {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: "Warranty Expiring Soon",
        body: "Your warranty for Test Product expires in 30 days.",
        data: { type: "test_30" },
        sound: true,
      },
      trigger: {
        type: "timeInterval" as any,
        seconds: 2,
        repeats: false,
        channelId: "default",
      },
    });
  },

  send7DayTestNotification: async () => {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: "Warranty Expiring Next Week",
        body: "Your warranty for Test Product expires in 7 days!",
        data: { type: "test_7" },
        sound: true,
      },
      trigger: {
        type: "timeInterval" as any,
        seconds: 2,
        repeats: false,
        channelId: "default",
      },
    });
  },
};
