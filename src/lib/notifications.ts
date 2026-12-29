import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { router, type Href } from "expo-router";
import { Platform } from "react-native";

const EXPO_PUSH_ENDPOINT = "https://exp.host/--/api/v2/push/send";
export const DEFAULT_CHANNEL_ID = "default";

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

export type RemotePushTicketResult = {
  id: string | null;
  status: "ok";
  raw: unknown;
};

type ExpoPushTicket = {
  status?: string;
  id?: string;
  message?: string;
  details?: {
    error?: string;
  };
};

type ExpoPushApiResponse = {
  data?: ExpoPushTicket | ExpoPushTicket[];
  errors?: Array<{
    code?: string;
    message?: string;
  }>;
};

let androidChannelReady = false;
let cachedPermissionStatus: string | null = null;

export function isValidExpoPushToken(token: string): boolean {
  return /^(ExponentPushToken|ExpoPushToken)\[.+\]$/.test(token.trim());
}

export async function ensureAndroidNotificationChannel(): Promise<void> {
  if (Platform.OS !== "android" || androidChannelReady) return;

  await Notifications.setNotificationChannelAsync(DEFAULT_CHANNEL_ID, {
    name: "Notifikasi Utama",
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: "#18181B",
  });
  androidChannelReady = true;
}

export async function ensureNotificationPermission(): Promise<string> {
  if (Platform.OS === "web") {
    return "unsupported";
  }

  if (cachedPermissionStatus === "granted" && androidChannelReady) {
    return cachedPermissionStatus;
  }

  await ensureAndroidNotificationChannel();

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  if (existingStatus === "granted") {
    cachedPermissionStatus = existingStatus;
    return existingStatus;
  }

  const { status } = await Notifications.requestPermissionsAsync();
  cachedPermissionStatus = status;
  return status; //NUA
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

  if (!projectId) {
    return {
      token: null,
      permissionStatus,
      error:
        "extra.eas.projectId belum dikonfigurasi di app.json. Jalankan `eas init` atau tambahkan projectId EAS, dan gunakan development build (bukan Expo Go Android) untuk remote push.",
    };
  }

  try {
    const tokenResponse = await Notifications.getExpoPushTokenAsync({
      projectId,
    });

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
      error: `${message} (Pastikan kredensial push FCM/APNs sudah dikonfigurasi dan aplikasi berjalan di development build.)`,
    };
  }
} // ICA

export async function sendImmediateLocalNotification(
  payload: NotificationPayload,
): Promise<string> {
  if (Platform.OS === "web") {
    throw new Error("Notifikasi lokal tidak didukung pada platform Web.");
  }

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
    trigger: Platform.OS === "android" ? { channelId: DEFAULT_CHANNEL_ID } : null,
  });
}

export async function scheduleLocalNotification(
  payload: NotificationPayload,
  seconds: number,
): Promise<string> {
  if (Platform.OS === "web") {
    throw new Error("Notifikasi terjadwal tidak didukung pada platform Web.");
  }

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
      ...(Platform.OS === "android" ? { channelId: DEFAULT_CHANNEL_ID } : {}),
    },
  });
}

export async function getScheduledNotificationsAsync(): Promise<
  Notifications.NotificationRequest[]
> {
  if (Platform.OS === "web") return [];
  return Notifications.getAllScheduledNotificationsAsync();
}

export async function cancelAllScheduledNotifications(): Promise<void> {
  if (Platform.OS === "web") return;
  await Notifications.cancelAllScheduledNotificationsAsync();
}

export const DAILY_ID = "daily-reminder";

export async function toggleDailyReminder(enable: boolean) {
  await Notifications.cancelScheduledNotificationAsync(DAILY_ID);
  if (!enable) return;
  await ensureNotificationPermission();

  await Notifications.scheduleNotificationAsync({
    identifier: DAILY_ID,
    content: {
      title: "Pengingat Sewa Alat",
      body: "Cek Sewa Alat Hari ini.",
      data: { route: "/" },
      sound: true,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 5,
      repeats: false,
      ...(Platform.OS === "android" ? { channelId: DEFAULT_CHANNEL_ID } : {}),
    },
  });
}// TOLU

export async function sendRemotePushTestNotification(params: {
  expoPushToken: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}): Promise<RemotePushTicketResult> {
  const token = params.expoPushToken.trim();
  if (!isValidExpoPushToken(token)) {
    throw new Error(
      "Format Expo Push Token tidak valid (harus diawali ExponentPushToken[...] atau ExpoPushToken[...]).",
    );
  }

  const response = await fetch(EXPO_PUSH_ENDPOINT, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Accept-Encoding": "gzip, deflate",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      to: token,
      sound: "default",
      title: params.title,
      body: params.body,
      data: params.data ?? {},
      channelId: DEFAULT_CHANNEL_ID,
    }),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} saat mengirim push notification.`);
  }

  const result = (await response.json()) as ExpoPushApiResponse;

  if (Array.isArray(result.errors) && result.errors.length > 0) {
    const firstError = result.errors[0];
    throw new Error(
      firstError.message ??
      firstError.code ??
      "Expo Push API mengembalikan error.",
    );
  }

  const ticket = Array.isArray(result.data) ? result.data[0] : result.data;
  if (!ticket) {
    throw new Error("Respons Expo Push API tidak berisi ticket.");
  }

  if (ticket.status === "error") {
    const detail = ticket.details?.error ? ` (${ticket.details.error})` : "";
    throw new Error(
      `${ticket.message ?? "Pengiriman remote push ditolak."}${detail}`,
    );
  }

  return {
    id: ticket.id ?? null,
    status: "ok",
    raw: result,
  };
}

/**
 * Mengirim remote push notification ke daftar Expo Push Token penerima
 * secara fire-and-forget tanpa melempar error ke UI.
 */
export async function sendRemotePushNotificationsBatch(params: {
  tokens: string[];
  title: string;
  body: string;
  data?: Record<string, unknown>;
}): Promise<void> {
  const uniqueTokens = Array.from(
    new Set(
      params.tokens
        .map((t) => t.trim())
        .filter((t) => isValidExpoPushToken(t)),
    ),
  );
  if (uniqueTokens.length === 0) return;

  const messages = uniqueTokens.map((to) => ({
    to,
    sound: "default",
    priority: "high",
    title: params.title,
    body: params.body,
    data: params.data ?? {},
    channelId: DEFAULT_CHANNEL_ID,
  }));

  try {
    await fetch(EXPO_PUSH_ENDPOINT, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Accept-Encoding": "gzip, deflate",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(messages.length === 1 ? messages[0] : messages),
    });
  } catch {
    // Abaikan kegagalan jaringan saat mengirim push ke Expo API
  }
}

export function resolveNotificationRoute(
  data: Record<string, unknown> | undefined,
): boolean {
  if (!data) return false;

  const route = typeof data.route === "string" ? data.route : null;
  if (!route) return false;

  if (route === "/detail") {
    const rawId = data.id;
    const id =
      rawId !== undefined && rawId !== null && String(rawId).trim() !== ""
        ? String(rawId).trim()
        : "1";
    const params: Record<string, string> = { id };
    if (typeof data.source === "string" && data.source.trim()) {
      params.source = data.source.trim();
    }
    if (typeof data.tab === "string" && data.tab.trim()) {
      params.tab = data.tab.trim();
    }
    router.push({
      pathname: "/detail",
      params,
    });
    return true;
  }

  if (route === "/admin" || route.startsWith("/admin?")) {
    const tabFromQuery = route.includes("tab=pesanan")
      ? "pesanan"
      : route.includes("tab=posting")
        ? "posting"
        : route.includes("tab=katalog")
          ? "katalog"
          : typeof data.tab === "string"
            ? data.tab
            : undefined;
    router.push(
      tabFromQuery
        ? { pathname: "/admin", params: { tab: tabFromQuery } }
        : ("/admin" as Href),
    );
    return true;
  }

  if (
    route === "/" ||
    route === "/disukai" ||
    route === "/pesanan" ||
    route === "/profil" ||
    route === "/notifications" ||
    route === "/explore"
  ) {
    router.push(route as Href);
    return true;
  }

  return false;
}
