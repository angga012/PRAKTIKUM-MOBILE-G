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
let androidChannelPromise: Promise<void> | null = null;
let cachedPermissionStatus: string | null = null;

export function isValidExpoPushToken(token: string): boolean {
  return /^(ExponentPushToken|ExpoPushToken)\[.+\]$/.test(token.trim());
}

export async function ensureAndroidNotificationChannel(): Promise<void> {
  if (Platform.OS !== "android" || androidChannelReady) return;

  if (!androidChannelPromise) {
    androidChannelPromise = (async () => {
      try {
        await Notifications.setNotificationChannelAsync(DEFAULT_CHANNEL_ID, {
          name: "Notifikasi Utama",
          importance: Notifications.AndroidImportance.MAX,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: "#18181B",
        });
        androidChannelReady = true;
      } catch (error: unknown) {
        const message =
          error instanceof Error ? error.message : String(error);
        console.warn(
          `[notifications] Gagal menyiapkan channel notifikasi Android "${DEFAULT_CHANNEL_ID}": ${message}. Cek log native dengan: adb logcat -s AndroidRuntime:E ExpoModulesCore:E ReactNativeJS:E`,
        );
      } finally {
        androidChannelPromise = null;
      }
    })();
  }

  await androidChannelPromise;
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
export const RENT_H1_PREFIX = "rent-h1-";
export const RENT_DUE_PREFIX = "rent-due-";
export const PENDING_APPROVAL_REMINDER_ID = "pending-approval-reminder";

export type ActiveRentalReminderTarget = {
  id: number;
  alatNama: string;
  jumlah: number;
  hari: number;
  createdAt: string;
  createdAtIso?: string;
};

export function computeOrderDueDateMs(order: {
  createdAtIso?: string;
  hari: number;
}): number | null {
  if (!order.createdAtIso) return null;
  const startMs = Date.parse(order.createdAtIso);
  if (!Number.isFinite(startMs)) return null;
  const days = Math.max(1, Number(order.hari) || 1);
  return startMs + days * 24 * 60 * 60 * 1000;
}

export function formatDueCountdownLabel(
  dueMs: number,
  nowMs = Date.now(),
): { label: string; isOverdue: boolean; isDueSoon: boolean } {
  const diffMs = dueMs - nowMs;
  if (diffMs <= 0) {
    const overdueHours = Math.max(1, Math.floor(Math.abs(diffMs) / 3600000));
    if (overdueHours >= 24) {
      return {
        label: `Terlambat ${Math.floor(overdueHours / 24)} hari`,
        isOverdue: true,
        isDueSoon: true,
      };
    }
    return {
      label: `Terlambat ${overdueHours} jam`,
      isOverdue: true,
      isDueSoon: true,
    };
  }

  const totalHours = Math.ceil(diffMs / 3600000);
  if (totalHours <= 24) {
    return {
      label:
        totalHours <= 1
          ? "Jatuh tempo < 1 jam lagi"
          : `Jatuh tempo ${totalHours} jam lagi`,
      isOverdue: false,
      isDueSoon: true,
    };
  }

  const daysLeft = Math.ceil(diffMs / (24 * 60 * 60 * 1000));
  return {
    label: `Jatuh tempo ${daysLeft} hari lagi`,
    isOverdue: false,
    isDueSoon: false,
  };
}

export async function cancelScheduledNotificationsByPrefix(
  prefix: string,
): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      scheduled
        .filter((item) => item.identifier.startsWith(prefix))
        .map((item) =>
          Notifications.cancelScheduledNotificationAsync(item.identifier),
        ),
    );
  } catch {
    // Abaikan jika gagal membaca/membatalkan jadwal
  }
}

export async function toggleDailyReminder(
  enable: boolean,
  isAdmin = false,
): Promise<void> {
  if (Platform.OS === "web") return;
  await Notifications.cancelScheduledNotificationAsync(DAILY_ID);
  if (!enable) return;
  const status = await ensureNotificationPermission();
  if (status !== "granted") {
    throw new Error("Izin notifikasi belum diberikan.");
  }

  await Notifications.scheduleNotificationAsync({
    identifier: DAILY_ID,
    content: {
      title: isAdmin
        ? "Pengingat Harian Admin"
        : "Pengingat Sewa Alat Harian",
      body: isAdmin
        ? "Cek pesanan sewa yang menunggu persetujuan dan pesan user hari ini."
        : "Cek status sewa dan jadwal pengembalian alat Anda hari ini.",
      data: { route: isAdmin ? "/admin?tab=pesanan" : "/pesanan" },
      sound: true,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: 9,
      minute: 0,
      ...(Platform.OS === "android" ? { channelId: DEFAULT_CHANNEL_ID } : {}),
    },
  });
}

export async function syncRentalDueReminders(
  enabled: boolean,
  activeOrders: ActiveRentalReminderTarget[],
): Promise<void> {
  if (Platform.OS === "web") return;
  await Promise.all([
    cancelScheduledNotificationsByPrefix(RENT_H1_PREFIX),
    cancelScheduledNotificationsByPrefix(RENT_DUE_PREFIX),
  ]);
  if (!enabled || activeOrders.length === 0) return;

  const status = await ensureNotificationPermission();
  if (status !== "granted") return;

  const now = Date.now();
  const channelExtra =
    Platform.OS === "android" ? { channelId: DEFAULT_CHANNEL_ID } : {};

  for (const order of activeOrders.slice(0, 15)) {
    const dueMs = computeOrderDueDateMs(order);
    if (!dueMs) continue;

    const leadMs =
      order.hari <= 1 ? 3 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
    const preDueMs = dueMs - leadMs;
    const dueDateText = new Date(dueMs).toLocaleString("id-ID", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });

    if (preDueMs > now + 5000) {
      await Notifications.scheduleNotificationAsync({
        identifier: `${RENT_H1_PREFIX}${order.id}`,
        content: {
          title: "Pengingat Jatuh Tempo Sewa",
          body: `Masa sewa ${order.alatNama} (${order.jumlah} unit) berakhir pada ${dueDateText}. Siapkan pengembalian alat.`,
          data: { route: "/pesanan" },
          sound: true,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: new Date(preDueMs),
          ...channelExtra,
        },
      });
    }

    if (dueMs > now + 5000) {
      await Notifications.scheduleNotificationAsync({
        identifier: `${RENT_DUE_PREFIX}${order.id}`,
        content: {
          title: "Waktunya Pengembalian Alat",
          body: `Masa sewa ${order.alatNama} (${order.jumlah} unit) telah jatuh tempo. Segera kembalikan alat.`,
          data: { route: "/pesanan" },
          sound: true,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: new Date(dueMs),
          ...channelExtra,
        },
      });
    }
  }
}

export async function syncPendingApprovalReminder(params: {
  enabled: boolean;
  isAdmin: boolean;
  pendingCount: number;
  firstToolName?: string;
}): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    await Notifications.cancelScheduledNotificationAsync(
      PENDING_APPROVAL_REMINDER_ID,
    );
  } catch {
    // Abaikan jika belum ada jadwal sebelumnya
  }

  if (!params.enabled || params.pendingCount <= 0) return;

  const status = await ensureNotificationPermission();
  if (status !== "granted") return;

  const title = params.isAdmin
    ? "Pengingat Persetujuan Pesanan"
    : "Pesanan Menunggu Persetujuan Admin";
  const body = params.isAdmin
    ? `Ada ${params.pendingCount} pengajuan sewa${params.firstToolName ? ` (${params.firstToolName})` : ""} yang belum disetujui.`
    : `Pengajuan sewa${params.firstToolName ? ` ${params.firstToolName}` : ""} masih menunggu verifikasi Admin.`;

  await Notifications.scheduleNotificationAsync({
    identifier: PENDING_APPROVAL_REMINDER_ID,
    content: {
      title,
      body,
      data: { route: params.isAdmin ? "/admin?tab=pesanan" : "/pesanan" },
      sound: true,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 1800,
      repeats: false,
      ...(Platform.OS === "android" ? { channelId: DEFAULT_CHANNEL_ID } : {}),
    },
  });
}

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

export type RemotePushBatchResult = {
  sentCount: number;
  error: string | null;
};

/**
 * Mengirim remote push notification ke daftar Expo Push Token penerima
 * dalam batch (maks. 100 token/request) tanpa melempar error ke UI.
 */
export async function sendRemotePushNotificationsBatch(params: {
  tokens: string[];
  title: string;
  body: string;
  data?: Record<string, unknown>;
}): Promise<RemotePushBatchResult> {
  const uniqueTokens = Array.from(
    new Set(
      params.tokens
        .map((t) => t.trim())
        .filter((t) => isValidExpoPushToken(t)),
    ),
  );
  if (uniqueTokens.length === 0) {
    return { sentCount: 0, error: null };
  }

  const CHUNK_SIZE = 100;
  let sentCount = 0;
  let lastError: string | null = null;

  for (let i = 0; i < uniqueTokens.length; i += CHUNK_SIZE) {
    const chunk = uniqueTokens.slice(i, i + CHUNK_SIZE);
    const messages = chunk.map((to) => ({
      to,
      sound: "default",
      priority: "high",
      title: params.title,
      body: params.body,
      data: params.data ?? {},
      channelId: DEFAULT_CHANNEL_ID,
    }));

    try {
      const response = await fetch(EXPO_PUSH_ENDPOINT, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Accept-Encoding": "gzip, deflate",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(messages.length === 1 ? messages[0] : messages),
      });

      if (!response.ok) {
        lastError = `HTTP ${response.status} dari layanan Expo Push.`;
        continue;
      }

      const result = (await response.json()) as ExpoPushApiResponse;
      if (Array.isArray(result.errors) && result.errors.length > 0) {
        lastError =
          result.errors[0].message ??
          result.errors[0].code ??
          "Expo Push API mengembalikan error.";
        continue;
      }

      const tickets = Array.isArray(result.data)
        ? result.data
        : result.data
          ? [result.data]
          : [];

      if (tickets.length === 0) {
        sentCount += chunk.length;
        continue;
      }

      for (const ticket of tickets) {
        if (ticket.status === "ok" || !ticket.status) {
          sentCount += 1;
        } else {
          const detail = ticket.details?.error
            ? ` (${ticket.details.error})`
            : "";
          lastError = `${ticket.message ?? "Push ditolak"}${detail}`;
        }
      }
    } catch (error: unknown) {
      lastError =
        error instanceof Error
          ? error.message
          : "Gagal menghubungi layanan Expo Push.";
    }
  }

  return {
    sentCount,
    error: sentCount > 0 ? null : lastError,
  };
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
