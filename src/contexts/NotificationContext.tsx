import Ionicons from "@expo/vector-icons/Ionicons";
import * as Notifications from "expo-notifications";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import { AppState, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@/contexts/AuthContexts";
import { readFastCache, writeFastCache } from "@/lib/fastCache";
import {
  ensureNotificationPermission,
  isValidExpoPushToken,
  registerForPushNotificationsAsync,
  resolveNotificationRoute,
  sendImmediateLocalNotification,
  sendRemotePushNotificationsBatch,
} from "@/lib/notifications";
import { supabase } from "@/lib/supabase";

const INBOX_STORAGE_PREFIX = "app_notifications_v1_";
const REMINDER_PREFS_PREFIX = "reminder_prefs_v1_";
const WATCHED_STOCK_PREFIX = "watched_stock_v1_";
const MAX_INBOX_ITEMS = 40;

export type ReminderPreferences = {
  dueDateReminder: boolean;
  stockReadyReminder: boolean;
  pendingApprovalReminder: boolean;
  newProductReminder: boolean;
  dailyReminder: boolean;
};

const DEFAULT_REMINDER_PREFERENCES: ReminderPreferences = {
  dueDateReminder: true,
  stockReadyReminder: true,
  pendingApprovalReminder: true,
  newProductReminder: true,
  dailyReminder: false,
};

export type AppNotificationType = "like" | "rent" | "system";

export type AppNotificationItem = {
  id: string;
  type: AppNotificationType;
  title: string;
  body: string;
  route?: string;
  params?: Record<string, string>;
  createdAt: string;
  read: boolean;
};

export type PushInAppNotificationInput = {
  type: AppNotificationType;
  title: string;
  body: string;
  route?: string;
  params?: Record<string, string>;
  sendLocalPush?: boolean;
  persistRemote?: boolean;
};

export type RemoteTargetNotificationInput = {
  targetRole?: "admin" | "user";
  targetUserId?: string | null;
  targetEmail?: string | null;
  type: AppNotificationType;
  title: string;
  body: string;
  route?: string;
  params?: Record<string, string>;
};

export type BroadcastAnnouncementInput = {
  title: string;
  body: string;
  route?: string;
  params?: Record<string, string>;
};

export type BroadcastAnnouncementResult = {
  totalUsers: number;
  inboxDelivered: number;
  pushedDevices: number;
  pushError: string | null;
};

export type BroadcastTargetSummary = {
  totalUsers: number;
  activeTokenCount: number;
  error: string | null;
};

type RemoteNotificationRow = {
  id: string;
  type: AppNotificationType;
  title: string;
  body: string;
  route: string | null;
  params: Record<string, string> | null;
  is_read: boolean;
  created_at: string;
};

type NotificationContextValue = {
  expoPushToken: string | null;
  permissionStatus: string | null;
  isRegistering: boolean;
  tokenError: string | null;
  lastNotification: Notifications.Notification | null;
  lastResponseData: Record<string, unknown> | null;
  inbox: AppNotificationItem[];
  unreadCount: number;
  reminderPrefs: ReminderPreferences;
  watchedStockIds: number[];
  isStockWatched: (alatId: number) => boolean;
  toggleWatchStock: (alatId: number, alatNama?: string) => Promise<boolean>;
  removeWatchedStock: (alatId: number) => void;
  updateReminderPref: <K extends keyof ReminderPreferences>(
    key: K,
    value: ReminderPreferences[K],
  ) => void;
  registerPushToken: () => Promise<void>;
  pushInAppNotification: (input: PushInAppNotificationInput) => Promise<void>;
  sendRemoteNotificationToTarget: (
    input: RemoteTargetNotificationInput,
  ) => Promise<void>;
  getBroadcastTargetSummary: () => Promise<BroadcastTargetSummary>;
  sendBroadcastAnnouncement: (
    input: BroadcastAnnouncementInput,
  ) => Promise<BroadcastAnnouncementResult>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  clearInbox: () => Promise<void>;
};

const NotificationContext = createContext<NotificationContextValue | null>(
  null,
);

function sanitizeStorageKey(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9._-]/g, "_");
}

function formatInboxTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function mapRemoteRowToItem(row: RemoteNotificationRow): AppNotificationItem {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body,
    route: row.route ?? undefined,
    params: row.params ?? undefined,
    createdAt: formatInboxTime(row.created_at),
    read: Boolean(row.is_read),
  };
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}

function isMissingColumnError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const record = error as { code?: unknown; message?: unknown };
  const code = typeof record.code === "string" ? record.code : "";
  const message = typeof record.message === "string" ? record.message : "";
  return (
    code === "42703" ||
    code === "PGRST204" ||
    message.includes("schema cache") ||
    (message.includes("column") && message.includes("does not exist"))
  );
}

async function readStoredInbox(
  storageKey: string,
): Promise<AppNotificationItem[]> {
  try {
    const raw = await readFastCache(storageKey);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is AppNotificationItem =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as AppNotificationItem).id === "string" &&
        typeof (item as AppNotificationItem).title === "string",
    );
  } catch {
    return [];
  }
}

async function readStoredReminderPrefs(
  storageKey: string,
): Promise<ReminderPreferences> {
  try {
    const raw = await readFastCache(storageKey);
    if (!raw) return DEFAULT_REMINDER_PREFERENCES;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") {
      return DEFAULT_REMINDER_PREFERENCES;
    }
    const obj = parsed as Partial<ReminderPreferences>;
    return {
      dueDateReminder:
        typeof obj.dueDateReminder === "boolean"
          ? obj.dueDateReminder
          : DEFAULT_REMINDER_PREFERENCES.dueDateReminder,
      stockReadyReminder:
        typeof obj.stockReadyReminder === "boolean"
          ? obj.stockReadyReminder
          : DEFAULT_REMINDER_PREFERENCES.stockReadyReminder,
      pendingApprovalReminder:
        typeof obj.pendingApprovalReminder === "boolean"
          ? obj.pendingApprovalReminder
          : DEFAULT_REMINDER_PREFERENCES.pendingApprovalReminder,
      newProductReminder:
        typeof obj.newProductReminder === "boolean"
          ? obj.newProductReminder
          : DEFAULT_REMINDER_PREFERENCES.newProductReminder,
      dailyReminder:
        typeof obj.dailyReminder === "boolean"
          ? obj.dailyReminder
          : DEFAULT_REMINDER_PREFERENCES.dailyReminder,
    };
  } catch {
    return DEFAULT_REMINDER_PREFERENCES;
  }
}

async function readStoredWatchedStockIds(
  storageKey: string,
): Promise<number[]> {
  try {
    const raw = await readFastCache(storageKey);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is number => typeof id === "number");
  } catch {
    return [];
  }
}

function saveStoredInbox(
  storageKey: string,
  items: AppNotificationItem[],
): void {
  try {
    writeFastCache(storageKey, JSON.stringify(items));
  } catch {
    // Abaikan kegagalan storage agar notifikasi tetap berjalan
  }
}

function extractResponseData(
  response: Notifications.NotificationResponse,
): Record<string, unknown> {
  const rawData = response.notification.request.content.data;
  return rawData && typeof rawData === "object"
    ? (rawData as Record<string, unknown>)
    : {};
}

function clearLastResponseSafely(): void {
  if (typeof Notifications.clearLastNotificationResponse === "function") {
    Notifications.clearLastNotificationResponse();
  }
}

function NativeNotificationObserver({
  isAuthenticated,
  isLoading,
  onNotificationReceived,
  onResponseData,
}: {
  isAuthenticated: boolean;
  isLoading: boolean;
  onNotificationReceived: (notification: Notifications.Notification) => void;
  onResponseData: (data: Record<string, unknown>) => void;
}) {
  const pendingDataRef = useRef<Record<string, unknown> | null>(null);
  const handledResponseIdRef = useRef<string | null>(null);
  const isAuthenticatedRef = useRef(isAuthenticated);
  const isLoadingRef = useRef(isLoading);
  const lastNotificationResponse = Notifications.useLastNotificationResponse();

  useEffect(() => {
    isAuthenticatedRef.current = isAuthenticated;
    isLoadingRef.current = isLoading;
  }, [isAuthenticated, isLoading]);

  const handleNotificationResponse = useCallback(
    (response: Notifications.NotificationResponse) => {
      if (
        response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER
      ) {
        return;
      }

      const responseId = response.notification.request.identifier;
      if (handledResponseIdRef.current === responseId) {
        return;
      }
      handledResponseIdRef.current = responseId;

      const data = extractResponseData(response);
      onResponseData(data);

      if (!isLoadingRef.current && isAuthenticatedRef.current) {
        resolveNotificationRoute(data);
        clearLastResponseSafely();
      } else {
        pendingDataRef.current = data;
      }
    },
    [onResponseData],
  );

  useEffect(() => {
    const notificationListener = Notifications.addNotificationReceivedListener(
      (notification) => {
        onNotificationReceived(notification);
      },
    );

    const responseListener =
      Notifications.addNotificationResponseReceivedListener(
        handleNotificationResponse,
      );

    return () => {
      notificationListener.remove();
      responseListener.remove();
    };
  }, [handleNotificationResponse, onNotificationReceived]);

  useEffect(() => {
    if (!lastNotificationResponse) return;
    handleNotificationResponse(lastNotificationResponse);
  }, [handleNotificationResponse, lastNotificationResponse]);

  useEffect(() => {
    if (!isLoading && isAuthenticated && pendingDataRef.current) {
      const pending = pendingDataRef.current;
      pendingDataRef.current = null;
      resolveNotificationRoute(pending);
      clearLastResponseSafely();
    }
  }, [isAuthenticated, isLoading]);

  return null;
}

function IncomingNotificationToast({
  item,
  onPress,
  onDismiss,
}: {
  item: AppNotificationItem | null;
  onPress: (item: AppNotificationItem) => void;
  onDismiss: () => void;
}) {
  const insets = useSafeAreaInsets();

  if (!item) return null;

  const topOffset =
    Platform.OS === "web" ? 16 : Math.max(insets.top + 8, 16);
  const iconName: keyof typeof Ionicons.glyphMap =
    item.type === "like"
      ? "heart"
      : item.type === "rent"
        ? "checkmark-circle"
        : "notifications";
  const iconBg =
    item.type === "like"
      ? "#F4F4F5"
      : item.type === "rent"
        ? "#ECFDF5"
        : "#F4F4F5";
  const iconColor =
    item.type === "like"
      ? "#18181B"
      : item.type === "rent"
        ? "#16A34A"
        : "#18181B";

  return (
    <View
      pointerEvents="box-none"
      style={[toastStyles.wrapper, { top: topOffset }]}
    >
      <Pressable
        accessibilityRole="button"
        onPress={() => onPress(item)}
        style={({ pressed }) => [
          toastStyles.card,
          pressed && toastStyles.cardPressed,
        ]}
      >
        <View style={[toastStyles.iconCircle, { backgroundColor: iconBg }]}>
          <Ionicons name={iconName} size={18} color={iconColor} />
        </View>

        <View style={toastStyles.textWrap}>
          <Text numberOfLines={1} style={toastStyles.title}>
            {item.title}
          </Text>
          <Text numberOfLines={2} style={toastStyles.body}>
            {item.body}
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Tutup notifikasi"
          hitSlop={8}
          onPress={onDismiss}
          style={toastStyles.closeBtn}
        >
          <Ionicons name="close" size={16} color="#71717A" />
        </Pressable>
      </Pressable>
    </View>
  );
}

export function NotificationProvider({ children }: PropsWithChildren) {
  const { isAdmin, isLoading, session } = useAuth();
  const isAuthenticated = session !== null;
  const userKey = session?.user.id || session?.user.email || "guest";
  const storageKey = `${INBOX_STORAGE_PREFIX}${sanitizeStorageKey(userKey)}`;
  const prefsStorageKey = `${REMINDER_PREFS_PREFIX}${sanitizeStorageKey(userKey)}`;
  const watchedStorageKey = `${WATCHED_STOCK_PREFIX}${sanitizeStorageKey(userKey)}`;

  const [expoPushToken, setExpoPushToken] = useState<string | null>(null);
  const [permissionStatus, setPermissionStatus] = useState<string | null>(null);
  const [isRegistering, setIsRegistering] = useState(false);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [lastNotification, setLastNotification] =
    useState<Notifications.Notification | null>(null);
  const [lastResponseData, setLastResponseData] = useState<Record<
    string,
    unknown
  > | null>(null);
  const [inbox, setInbox] = useState<AppNotificationItem[]>([]);
  const [reminderPrefs, setReminderPrefs] = useState<ReminderPreferences>(
    DEFAULT_REMINDER_PREFERENCES,
  );
  const [watchedStockIds, setWatchedStockIds] = useState<number[]>([]);
  const inboxRef = useRef<AppNotificationItem[]>([]);
  const reminderPrefsRef = useRef<ReminderPreferences>(
    DEFAULT_REMINDER_PREFERENCES,
  );
  const watchedStockIdsRef = useRef<number[]>([]);
  const seenRemoteIdsRef = useRef<Set<string>>(new Set());
  const hasLoadedRemoteInboxRef = useRef(false);
  const recentNotificationKeysRef = useRef<Map<string, number>>(new Map());
  const [activeToast, setActiveToast] = useState<AppNotificationItem | null>(
    null,
  );
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let isMounted = true;
    void Promise.all([
      readStoredInbox(storageKey),
      readStoredReminderPrefs(prefsStorageKey),
      readStoredWatchedStockIds(watchedStorageKey),
    ]).then(([storedInbox, storedPrefs, storedWatched]) => {
      if (isMounted) {
        inboxRef.current = storedInbox;
        setInbox(storedInbox);
        reminderPrefsRef.current = storedPrefs;
        setReminderPrefs(storedPrefs);
        watchedStockIdsRef.current = storedWatched;
        setWatchedStockIds(storedWatched);
      }
    });
    return () => {
      isMounted = false;
    };
  }, [prefsStorageKey, storageKey, watchedStorageKey]);

  const updateReminderPref = useCallback(
    <K extends keyof ReminderPreferences>(
      key: K,
      value: ReminderPreferences[K],
    ) => {
      const next = {
        ...reminderPrefsRef.current,
        [key]: value,
      };
      reminderPrefsRef.current = next;
      setReminderPrefs(next);
      writeFastCache(prefsStorageKey, JSON.stringify(next));
    },
    [prefsStorageKey],
  );

  const persistWatchedStockIds = useCallback(
    (next: number[]) => {
      watchedStockIdsRef.current = next;
      setWatchedStockIds(next);
      writeFastCache(watchedStorageKey, JSON.stringify(next));
    },
    [watchedStorageKey],
  );

  const isStockWatched = useCallback(
    (alatId: number) => watchedStockIds.includes(alatId),
    [watchedStockIds],
  );

  const removeWatchedStock = useCallback(
    (alatId: number) => {
      if (!watchedStockIdsRef.current.includes(alatId)) return;
      persistWatchedStockIds(
        watchedStockIdsRef.current.filter((id) => id !== alatId),
      );
    },
    [persistWatchedStockIds],
  );

  const toggleWatchStock = useCallback(
    async (alatId: number, _alatNama?: string): Promise<boolean> => {
      const currentlyWatched = watchedStockIdsRef.current.includes(alatId);
      if (currentlyWatched) {
        persistWatchedStockIds(
          watchedStockIdsRef.current.filter((id) => id !== alatId),
        );
        return false;
      }

      if (Platform.OS !== "web") {
        void ensureNotificationPermission().catch(() => undefined);
      }
      if (!reminderPrefsRef.current.stockReadyReminder) {
        updateReminderPref("stockReadyReminder", true);
      }
      persistWatchedStockIds([
        alatId,
        ...watchedStockIdsRef.current.filter((id) => id !== alatId),
      ]);
      return true;
    },
    [persistWatchedStockIds, updateReminderPref],
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const persistInbox = useCallback(
    (next: AppNotificationItem[]) => {
      inboxRef.current = next;
      setInbox(next);
      saveStoredInbox(storageKey, next);
    },
    [storageKey],
  );

  const registerPushToken = useCallback(async () => {
    setIsRegistering(true);
    setTokenError(null);

    try {
      const result = await registerForPushNotificationsAsync();
      setExpoPushToken(result.token);
      setPermissionStatus(result.permissionStatus);
      setTokenError(result.error);
    } catch (error: unknown) {
      setTokenError(
        error instanceof Error
          ? error.message
          : "Terjadi kesalahan saat mendaftarkan push token.",
      );
    } finally {
      setIsRegistering(false);
    }
  }, []);

  useEffect(() => {
    void registerPushToken();
  }, [registerPushToken]);

  // Sinkronkan Expo Push Token ke tabel profiles agar HP lain dapat mengirim push ke perangkat ini
  useEffect(() => {
    if (!session?.user.id || !expoPushToken) return;
    void supabase
      .from("profiles")
      .update({ expo_push_token: expoPushToken })
      .eq("id", session.user.id)
      .then(() => undefined, () => undefined);
  }, [expoPushToken, session?.user.id]);

  const isDuplicateRecentNotification = useCallback(
    (title: string, body: string): boolean => {
      const key = `${title}::${body}`;
      const now = Date.now();
      const prev = recentNotificationKeysRef.current.get(key);
      if (prev && now - prev < 8000) {
        return true;
      }
      recentNotificationKeysRef.current.set(key, now);
      if (recentNotificationKeysRef.current.size > 40) {
        for (const [k, ts] of recentNotificationKeysRef.current.entries()) {
          if (now - ts >= 8000) {
            recentNotificationKeysRef.current.delete(k);
          }
        }
      }
      return false;
    },
    [],
  );

  const showToastBanner = useCallback((item: AppNotificationItem) => {
    setActiveToast(item);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setActiveToast(null);
    }, 3600);
  }, []);

  const triggerLocalPushSafely = useCallback((input: {
    title: string;
    body: string;
    route?: string;
    params?: Record<string, string>;
  }) => {
    if (Platform.OS === "web") return;
    void sendImmediateLocalNotification({
      title: input.title,
      body: input.body,
      data: {
        ...(input.route ? { route: input.route } : {}),
        ...(input.params ?? {}),
      },
    }).catch(() => undefined);
  }, []);

  const pushInAppNotification = useCallback(
    async (input: PushInAppNotificationInput) => {
      if (isDuplicateRecentNotification(input.title, input.body)) {
        return;
      }

      const newItem: AppNotificationItem = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        type: input.type,
        title: input.title,
        body: input.body,
        route: input.route,
        params: input.params,
        createdAt: new Date().toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
        }),
        read: false,
      };

      const nextInbox = [newItem, ...inboxRef.current].slice(0, MAX_INBOX_ITEMS);
      // Tampilkan toast & simpan ke state langsung tanpa menunggu penulisan disk
      persistInbox(nextInbox);
      showToastBanner(newItem);

      if (input.sendLocalPush !== false) {
        triggerLocalPushSafely(input);
      }

      if (input.persistRemote && session?.user.id) {
        void supabase
          .from("notifikasi")
          .insert({
            user_id: session.user.id,
            type: input.type,
            title: input.title,
            body: input.body,
            route: input.route ?? null,
            params: input.params ?? null,
          })
          .then(() => undefined, () => undefined);
      }
    },
    [
      isDuplicateRecentNotification,
      persistInbox,
      session?.user.id,
      showToastBanner,
      triggerLocalPushSafely,
    ],
  );

  // Sinkronisasi inbox notifikasi antar device lewat tabel public.notifikasi + Realtime
  useEffect(() => {
    seenRemoteIdsRef.current = new Set();
    hasLoadedRemoteInboxRef.current = false;
    if (!session?.user.id) return;

    const userId = session.user.id;
    let isCancelled = false;

    const syncRemoteInbox = async () => {
      try {
        const { data, error } = await supabase
          .from("notifikasi")
          .select("id, type, title, body, route, params, is_read, created_at")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(MAX_INBOX_ITEMS);

        if (isCancelled || error || !Array.isArray(data)) return;

        const remoteItems = (data as RemoteNotificationRow[]).map(
          mapRemoteRowToItem,
        );
        const remoteIdSet = new Set(remoteItems.map((item) => item.id));

        if (hasLoadedRemoteInboxRef.current) {
          for (const item of remoteItems) {
            if (
              !seenRemoteIdsRef.current.has(item.id) &&
              !item.read &&
              !isDuplicateRecentNotification(item.title, item.body)
            ) {
              showToastBanner(item);
              triggerLocalPushSafely(item);
            }
          }
        }

        for (const id of remoteIdSet) {
          seenRemoteIdsRef.current.add(id);
        }
        hasLoadedRemoteInboxRef.current = true;

        const localOnly = inboxRef.current.filter(
          (item) => !isUuid(item.id) && !remoteIdSet.has(item.id),
        );
        const merged = [...remoteItems, ...localOnly].slice(0, MAX_INBOX_ITEMS);
        persistInbox(merged);
      } catch {
        // Abaikan jika tabel notifikasi belum siap
      }
    };

    void syncRemoteInbox();

    const channel = supabase
      .channel(`notifikasi-realtime-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifikasi",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const row = payload.new as Partial<RemoteNotificationRow>;
          if (!row || typeof row.id !== "string") return;
          if (seenRemoteIdsRef.current.has(row.id)) return;
          seenRemoteIdsRef.current.add(row.id);

          const mapped = mapRemoteRowToItem(row as RemoteNotificationRow);
          const next = [
            mapped,
            ...inboxRef.current.filter((item) => item.id !== mapped.id),
          ].slice(0, MAX_INBOX_ITEMS);
          persistInbox(next);
          if (!isDuplicateRecentNotification(mapped.title, mapped.body)) {
            showToastBanner(mapped);
            triggerLocalPushSafely(mapped);
          }
        },
      )
      .subscribe();

    const appStateSub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        void syncRemoteInbox();
      }
    });

    return () => {
      isCancelled = true;
      void supabase.removeChannel(channel);
      appStateSub.remove();
    };
  }, [
    isDuplicateRecentNotification,
    persistInbox,
    session?.user.id,
    showToastBanner,
    triggerLocalPushSafely,
  ]);

  const sendRemoteNotificationToTarget = useCallback(
    async (input: RemoteTargetNotificationInput) => {
      if (!session?.user.id) return;

      const targetRole = input.targetRole ?? (isAdmin ? "user" : "admin");
      const targetUserId = input.targetUserId ?? null;
      const targetEmail = input.targetEmail?.trim().toLowerCase() ?? null;

      try {
        const { data, error } = await supabase.rpc(
          "create_notification_for_target",
          {
            p_target_role: targetRole,
            p_target_user_id: targetUserId,
            p_target_email: targetEmail,
            p_type: input.type,
            p_title: input.title,
            p_body: input.body,
            p_route: input.route ?? null,
            p_params: input.params ?? null,
          },
        );

        let tokens: string[] = [];
        if (!error && Array.isArray(data)) {
          tokens = data
            .map((row: { expo_push_token?: string | null }) =>
              typeof row?.expo_push_token === "string"
                ? row.expo_push_token
                : "",
            )
            .filter(Boolean);
        } else {
          // Fallback jika RPC belum terpasang di Supabase: lookup token dari profiles
          let query = supabase
            .from("profiles")
            .select("id, expo_push_token")
            .neq("id", session.user.id);

          if (targetRole === "admin") {
            query = query.or("role.eq.admin,email.ilike.admin@sewaalat.com");
          } else if (targetUserId) {
            query = query.eq("id", targetUserId);
          } else if (targetEmail) {
            query = query.ilike("email", targetEmail);
          }

          const fallbackRes = await query;
          if (!fallbackRes.error && Array.isArray(fallbackRes.data)) {
            tokens = fallbackRes.data
              .map((row: { expo_push_token?: string | null }) =>
                typeof row?.expo_push_token === "string"
                  ? row.expo_push_token
                  : "",
              )
              .filter(Boolean);
          }
        }

        if (tokens.length > 0) {
          await sendRemotePushNotificationsBatch({
            tokens,
            title: input.title,
            body: input.body,
            data: {
              ...(input.route ? { route: input.route } : {}),
              ...(input.params ?? {}),
            },
          });
        }
      } catch {
        // Abaikan error push remote agar alur chat/sewa tidak terganggu
      }
    },
    [isAdmin, session?.user.id],
  );

  const getBroadcastTargetSummary =
    useCallback(async (): Promise<BroadcastTargetSummary> => {
      if (!isAdmin || !session?.user.id) {
        return { totalUsers: 0, activeTokenCount: 0, error: null };
      }

      type ProfileTargetRow = {
        id: string;
        email?: string | null;
        role?: string | null;
        expo_push_token?: string | null;
      };

      let rows: ProfileTargetRow[] | null = null;
      const res = await supabase
        .from("profiles")
        .select("id, email, role, expo_push_token")
        .neq("id", session.user.id);

      if (res.error && isMissingColumnError(res.error)) {
        const legacyRes = await supabase
          .from("profiles")
          .select("id, email, role")
          .neq("id", session.user.id);
        if (legacyRes.error) {
          return {
            totalUsers: 0,
            activeTokenCount: 0,
            error: legacyRes.error.message,
          };
        }
        rows = (legacyRes.data ?? []) as ProfileTargetRow[];
      } else if (res.error) {
        return {
          totalUsers: 0,
          activeTokenCount: 0,
          error: res.error.message,
        };
      } else {
        rows = (res.data ?? []) as ProfileTargetRow[];
      }

      const userRows = rows.filter((row) => {
        const email =
          typeof row.email === "string" ? row.email.trim().toLowerCase() : "";
        return row.role !== "admin" && email !== "admin@sewaalat.com";
      });

      const uniqueTokens = new Set(
        userRows
          .map((row) =>
            typeof row.expo_push_token === "string"
              ? row.expo_push_token.trim()
              : "",
          )
          .filter((token) => isValidExpoPushToken(token)),
      );

      return {
        totalUsers: userRows.length,
        activeTokenCount: uniqueTokens.size,
        error: null,
      };
    }, [isAdmin, session?.user.id]);

  const sendBroadcastAnnouncement = useCallback(
    async (
      input: BroadcastAnnouncementInput,
    ): Promise<BroadcastAnnouncementResult> => {
      if (!isAdmin || !session?.user.id) {
        throw new Error("Hanya Admin yang dapat mengirim pengumuman.");
      }

      const cleanTitle = input.title.trim();
      const cleanBody = input.body.trim();
      if (!cleanTitle || !cleanBody) {
        throw new Error("Judul dan isi pengumuman wajib diisi.");
      }

      type ProfileTargetRow = {
        id: string;
        email?: string | null;
        role?: string | null;
        expo_push_token?: string | null;
      };

      let profileRows: ProfileTargetRow[] | null = null;
      const profileRes = await supabase
        .from("profiles")
        .select("id, email, role, expo_push_token")
        .neq("id", session.user.id);

      if (profileRes.error && isMissingColumnError(profileRes.error)) {
        const legacyRes = await supabase
          .from("profiles")
          .select("id, email, role")
          .neq("id", session.user.id);
        if (legacyRes.error) {
          throw new Error(
            `Gagal mengambil daftar user: ${legacyRes.error.message}`,
          );
        }
        profileRows = (legacyRes.data ?? []) as ProfileTargetRow[];
      } else if (profileRes.error) {
        throw new Error(
          `Gagal mengambil daftar user: ${profileRes.error.message}`,
        );
      } else {
        profileRows = (profileRes.data ?? []) as ProfileTargetRow[];
      }

      const userTargets = profileRows.filter((row) => {
        const email =
          typeof row.email === "string" ? row.email.trim().toLowerCase() : "";
        return row.role !== "admin" && email !== "admin@sewaalat.com";
      });

      const allTokens = Array.from(
        new Set(
          userTargets
            .map((row) =>
              typeof row.expo_push_token === "string"
                ? row.expo_push_token.trim()
                : "",
            )
            .filter((token) => isValidExpoPushToken(token)),
        ),
      );

      if (userTargets.length === 0) {
        return {
          totalUsers: 0,
          inboxDelivered: 0,
          pushedDevices: 0,
          pushError: null,
        };
      }

      let inboxDelivered = 0;
      const rpcRes = await supabase.rpc("create_notification_for_target", {
        p_target_role: "all_users",
        p_target_user_id: null,
        p_target_email: null,
        p_type: "system",
        p_title: cleanTitle,
        p_body: cleanBody,
        p_route: input.route ?? null,
        p_params: input.params ?? null,
      });

      // Fallback jika schema.sql versi lama belum mendukung p_target_role = 'all_users'
      if (
        rpcRes.error ||
        (Array.isArray(rpcRes.data) && rpcRes.data.length === 0)
      ) {
        const fallbackResults = await Promise.all(
          userTargets.map((target) =>
            supabase.rpc("create_notification_for_target", {
              p_target_role: "user",
              p_target_user_id: target.id,
              p_target_email: target.email ?? null,
              p_type: "system",
              p_title: cleanTitle,
              p_body: cleanBody,
              p_route: input.route ?? null,
              p_params: input.params ?? null,
            }),
          ),
        );

        let firstRpcError: string | null = rpcRes.error?.message ?? null;
        for (const itemRes of fallbackResults) {
          if (itemRes.error) {
            if (!firstRpcError) firstRpcError = itemRes.error.message;
            continue;
          }
          inboxDelivered += 1;
          if (Array.isArray(itemRes.data)) {
            for (const row of itemRes.data as Array<{
              expo_push_token?: string | null;
            }>) {
              const token =
                typeof row?.expo_push_token === "string"
                  ? row.expo_push_token.trim()
                  : "";
              if (isValidExpoPushToken(token) && !allTokens.includes(token)) {
                allTokens.push(token);
              }
            }
          }
        }

        if (inboxDelivered === 0 && firstRpcError) {
          throw new Error(
            `Gagal menyimpan pengumuman ke kotak masuk user: ${firstRpcError}`,
          );
        }
      } else if (Array.isArray(rpcRes.data)) {
        inboxDelivered = rpcRes.data.length;
        for (const row of rpcRes.data as Array<{
          expo_push_token?: string | null;
        }>) {
          const token =
            typeof row?.expo_push_token === "string"
              ? row.expo_push_token.trim()
              : "";
          if (isValidExpoPushToken(token) && !allTokens.includes(token)) {
            allTokens.push(token);
          }
        }
      }

      let pushedDevices = 0;
      let pushError: string | null = null;
      if (allTokens.length > 0) {
        const pushRes = await sendRemotePushNotificationsBatch({
          tokens: allTokens,
          title: cleanTitle,
          body: cleanBody,
          data: {
            ...(input.route ? { route: input.route } : {}),
            ...(input.params ?? {}),
          },
        });
        pushedDevices = pushRes.sentCount;
        pushError = pushRes.error;
      }

      return {
        totalUsers: userTargets.length,
        inboxDelivered: inboxDelivered || userTargets.length,
        pushedDevices,
        pushError,
      };
    },
    [isAdmin, session?.user.id],
  );

  const markAsRead = useCallback(
    async (id: string) => {
      const next = inboxRef.current.map((item) =>
        item.id === id ? { ...item, read: true } : item,
      );
      persistInbox(next);
      if (session?.user.id && isUuid(id)) {
        void supabase
          .from("notifikasi")
          .update({ is_read: true })
          .eq("id", id)
          .eq("user_id", session.user.id)
          .then(() => undefined, () => undefined);
      }
    },
    [persistInbox, session?.user.id],
  );

  const markAllAsRead = useCallback(async () => {
    const next = inboxRef.current.map((item) => ({ ...item, read: true }));
    persistInbox(next);
    if (session?.user.id) {
      void supabase
        .from("notifikasi")
        .update({ is_read: true })
        .eq("user_id", session.user.id)
        .eq("is_read", false)
        .then(() => undefined, () => undefined);
    }
  }, [persistInbox, session?.user.id]);

  const clearInbox = useCallback(async () => {
    persistInbox([]);
    if (session?.user.id) {
      void supabase
        .from("notifikasi")
        .delete()
        .eq("user_id", session.user.id)
        .then(() => undefined, () => undefined);
    }
  }, [persistInbox, session?.user.id]);

  const handleToastPress = useCallback(
    (item: AppNotificationItem) => {
      setActiveToast(null);
      void markAsRead(item.id);
      if (item.route) {
        resolveNotificationRoute({
          route: item.route,
          ...(item.params ?? {}),
        });
      }
    },
    [markAsRead],
  );

  const unreadCount = useMemo(
    () => inbox.filter((item) => !item.read).length,
    [inbox],
  );

  return (
    <NotificationContext.Provider
      value={{
        expoPushToken,
        permissionStatus,
        isRegistering,
        tokenError,
        lastNotification,
        lastResponseData,
        inbox,
        unreadCount,
        reminderPrefs,
        watchedStockIds,
        isStockWatched,
        toggleWatchStock,
        removeWatchedStock,
        updateReminderPref,
        registerPushToken,
        pushInAppNotification,
        sendRemoteNotificationToTarget,
        getBroadcastTargetSummary,
        sendBroadcastAnnouncement,
        markAsRead,
        markAllAsRead,
        clearInbox,
      }}
    >
      {Platform.OS !== "web" && (
        <NativeNotificationObserver
          isAuthenticated={isAuthenticated}
          isLoading={isLoading}
          onNotificationReceived={setLastNotification}
          onResponseData={setLastResponseData}
        />
      )}
      {children}
      {isAuthenticated && (
        <IncomingNotificationToast
          item={activeToast}
          onPress={handleToastPress}
          onDismiss={() => setActiveToast(null)}
        />
      )}
    </NotificationContext.Provider>
  );
}

export function useNotifications(): NotificationContextValue {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error(
      "useNotifications harus digunakan di dalam NotificationProvider.",
    );
  }
  return context;
}

const toastStyles = StyleSheet.create({
  wrapper: {
    position: "absolute",
    left: 16,
    right: 16,
    alignItems: "center",
    zIndex: 100,
  },
  card: {
    width: "100%",
    maxWidth: 460,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.08)",
    boxShadow: "0px 14px 32px rgba(24, 24, 27, 0.16)",
    elevation: 12,
  },
  cardPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.985 }],
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  textWrap: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 13.5,
    fontWeight: "800",
    color: "#18181B",
  },
  body: {
    fontSize: 12,
    color: "#52525B",
    marginTop: 2,
    lineHeight: 16,
  },
  closeBtn: {
    width: 28,
    height: 28,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
});
