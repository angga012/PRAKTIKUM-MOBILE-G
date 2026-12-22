import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { router, type Href } from "expo-router";
import { Platform } from "react-native";

const EXPO_PUSH_ENDPOINT = "https://exp.host/--/api/v2/push/send";

if (Platform.OS !== "web") {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

export type PushRegistrationResult = {
  token: string | null;
  permissionStatus: string;
  error: string | null;
};

export type NotificationPayload = {
  title: string;
  body: string;
  data?: Record<string, unknown>;
};

export async function ensureAndroidNotificationChannel(): Promise<void> {
  if (Platform.OS !== "android") return;

  await Notifications.setNotificationChannelAsync("default", {
    name: "Notifikasi Utama",
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: "#2563EB",
  });
}

export async function ensureNotificationPermission(): Promise<string> {
  if (Platform.OS === "web") {
    return "unsupported";
  }

  await ensureAndroidNotificationChannel();

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  if (existingStatus === "granted") {
    return existingStatus;
  }

  const { status } = await Notifications.requestPermissionsAsync();
  return status;
}

export async function registerForPushNotificationsAsync(): Promise<PushRegistrationResult> {
  if (Platform.OS === "web") {
    return {
      token: null,
      permissionStatus: "unsupported",
      error: "Push notification tidak didukung pada platform Web.",
    };
  }

  const permissionStatus = await ensureNotificationPermission();
  if (permissionStatus !== "granted") {
    return {
      token: null,
      permissionStatus,
      error: "Izin notifikasi tidak diberikan oleh pengguna.",
    };
  }

  if (!Device.isDevice) {
    return {
      token: null,
      permissionStatus,
      error:
        "Push token memerlukan perangkat fisik (bukan emulator/simulator). Notifikasi lokal tetap dapat diuji.",
    };
  }

  const projectId =
    Constants?.expoConfig?.extra?.eas?.projectId ??
    Constants?.easConfig?.projectId;

  try {
    const tokenResponse = projectId
      ? await Notifications.getExpoPushTokenAsync({ projectId })
      : await Notifications.getExpoPushTokenAsync();

    return {
      token: tokenResponse.data,
      permissionStatus,
      error: null,
    };
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Gagal mendapatkan push token.";
    return {
      token: null,
      permissionStatus,
      error: projectId
        ? message
        : `${message} (Pastikan extra.eas.projectId sudah dikonfigurasi di app.json atau login EAS).`,
    };
  }
}

export async function sendImmediateLocalNotification(
  payload: NotificationPayload,
): Promise<string> {
  const status = await ensureNotificationPermission();
  if (status !== "granted") {
    throw new Error("Izin notifikasi belum diberikan.");
  }

  return Notifications.scheduleNotificationAsync({
    content: {
      title: payload.title,
      body: payload.body,
      data: payload.data ?? {},
      sound: true,
    },
    trigger: null,
  });
}

export async function scheduleLocalNotification(
  payload: NotificationPayload,
  seconds: number,
): Promise<string> {
  const status = await ensureNotificationPermission();
  if (status !== "granted") {
    throw new Error("Izin notifikasi belum diberikan.");
  }

  return Notifications.scheduleNotificationAsync({
    content: {
      title: payload.title,
      body: payload.body,
      data: payload.data ?? {},
      sound: true,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: Math.max(1, Math.round(seconds)),
      repeats: false,
    },
  });
}

export async function cancelAllScheduledNotifications(): Promise<void> {
  if (Platform.OS === "web") return;
  await Notifications.cancelAllScheduledNotificationsAsync();
}

export async function sendRemotePushTestNotification(params: {
  expoPushToken: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}): Promise<unknown> {
  const response = await fetch(EXPO_PUSH_ENDPOINT, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Accept-Encoding": "gzip, deflate",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      to: params.expoPushToken,
      sound: "default",
      title: params.title,
      body: params.body,
      data: params.data ?? {},
    }),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} saat mengirim push notification.`);
  }

  return response.json();
}

export function resolveNotificationRoute(
  data: Record<string, unknown> | undefined,
): boolean {
  if (!data) return false;

  const route = typeof data.route === "string" ? data.route : null;
  if (!route) return false;

  if (route === "/detail") {
    const id = data.id !== undefined ? String(data.id) : "1";
    router.push({
      pathname: "/detail",
      params: { id },
    });
    return true;
  }

  if (
    route === "/" ||
    route === "/profil" ||
    route === "/document" ||
    route === "/notifications" ||
    route === "/explore"
  ) {
    router.push(route as Href);
    return true;
  }

  return false;
}
