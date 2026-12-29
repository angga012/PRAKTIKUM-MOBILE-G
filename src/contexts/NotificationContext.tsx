import Ionicons from "@expo/vector-icons/Ionicons";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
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
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@/contexts/AuthContexts";
import {
  registerForPushNotificationsAsync,
  resolveNotificationRoute,
  sendImmediateLocalNotification,
} from "@/lib/notifications";

const INBOX_STORAGE_PREFIX = "app_notifications_v1_";
const MAX_INBOX_ITEMS = 40;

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
  registerPushToken: () => Promise<void>;
  pushInAppNotification: (input: PushInAppNotificationInput) => Promise<void>;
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

async function readStoredInbox(
  storageKey: string,
): Promise<AppNotificationItem[]> {
  try {
    const raw =
      Platform.OS === "web"
        ? typeof localStorage !== "undefined"
          ? localStorage.getItem(storageKey)
          : null
        : await SecureStore.getItemAsync(storageKey);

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

async function saveStoredInbox(
  storageKey: string,
  items: AppNotificationItem[],
): Promise<void> {
  try {
    const serialized = JSON.stringify(items);
    if (Platform.OS === "web") {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(storageKey, serialized);
      }
      return;
    }
    await SecureStore.setItemAsync(storageKey, serialized);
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
  const { isLoading, session } = useAuth();
  const isAuthenticated = session !== null;
  const userKey = session?.user.id || session?.user.email || "guest";
  const storageKey = `${INBOX_STORAGE_PREFIX}${sanitizeStorageKey(userKey)}`;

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
  const inboxRef = useRef<AppNotificationItem[]>([]);
  const [activeToast, setActiveToast] = useState<AppNotificationItem | null>(
    null,
  );
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let isMounted = true;
    void readStoredInbox(storageKey).then((stored) => {
      if (isMounted) {
        inboxRef.current = stored;
        setInbox(stored);
      }
    });
    return () => {
      isMounted = false;
    };
  }, [storageKey]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const persistInbox = useCallback(
    async (next: AppNotificationItem[]) => {
      inboxRef.current = next;
      setInbox(next);
      await saveStoredInbox(storageKey, next);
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

  const showToastBanner = useCallback((item: AppNotificationItem) => {
    setActiveToast(item);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setActiveToast(null);
    }, 3600);
  }, []);

  const pushInAppNotification = useCallback(
    async (input: PushInAppNotificationInput) => {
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
      await persistInbox(nextInbox);

      let sentOsNotification = false;
      if (input.sendLocalPush !== false && Platform.OS !== "web") {
        try {
          await sendImmediateLocalNotification({
            title: input.title,
            body: input.body,
            data: {
              ...(input.route ? { route: input.route } : {}),
              ...(input.params ?? {}),
            },
          });
          sentOsNotification = true;
        } catch {
          // Fallback ke toast dalam aplikasi jika izin notifikasi OS belum diberikan
        }
      }

      if (!sentOsNotification) {
        showToastBanner(newItem);
      }
    },
    [persistInbox, showToastBanner],
  );

  const markAsRead = useCallback(
    async (id: string) => {
      const next = inboxRef.current.map((item) =>
        item.id === id ? { ...item, read: true } : item,
      );
      await persistInbox(next);
    },
    [persistInbox],
  );

  const markAllAsRead = useCallback(async () => {
    const next = inboxRef.current.map((item) => ({ ...item, read: true }));
    await persistInbox(next);
  }, [persistInbox]);

  const clearInbox = useCallback(async () => {
    await persistInbox([]);
  }, [persistInbox]);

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
        registerPushToken,
        pushInAppNotification,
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
