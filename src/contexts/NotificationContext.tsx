import * as Notifications from "expo-notifications";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import { Platform } from "react-native";

import { useAuth } from "@/contexts/AuthContexts";
import {
  registerForPushNotificationsAsync,
  resolveNotificationRoute,
} from "@/lib/notifications";

type NotificationContextValue = {
  expoPushToken: string | null;
  permissionStatus: string | null;
  isRegistering: boolean;
  tokenError: string | null;
  lastNotification: Notifications.Notification | null;
  lastResponseData: Record<string, unknown> | null;
  registerPushToken: () => Promise<void>;
};

const NotificationContext = createContext<NotificationContextValue | null>(
  null,
);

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
  const lastNotificationResponse = Notifications.useLastNotificationResponse();

  useEffect(() => {
    const notificationListener = Notifications.addNotificationReceivedListener(
      (notification) => {
        onNotificationReceived(notification);
      },
    );

    const responseListener =
      Notifications.addNotificationResponseReceivedListener((response) => {
        const rawData = response.notification.request.content.data;
        const data =
          rawData && typeof rawData === "object"
            ? (rawData as Record<string, unknown>)
            : {};

        onResponseData(data);

        if (!isLoading && isAuthenticated) {
          resolveNotificationRoute(data);
        } else {
          pendingDataRef.current = data;
        }
      });

    return () => {
      notificationListener.remove();
      responseListener.remove();
    };
  }, [isAuthenticated, isLoading, onNotificationReceived, onResponseData]);

  useEffect(() => {
    if (!lastNotificationResponse) return;

    const rawData = lastNotificationResponse.notification.request.content.data;
    const data =
      rawData && typeof rawData === "object"
        ? (rawData as Record<string, unknown>)
        : {};

    onResponseData(data);

    if (!isLoading && isAuthenticated) {
      resolveNotificationRoute(data);
      void Notifications.clearLastNotificationResponseAsync();
    } else {
      pendingDataRef.current = data;
    }
  }, [isAuthenticated, isLoading, lastNotificationResponse, onResponseData]);

  useEffect(() => {
    if (!isLoading && isAuthenticated && pendingDataRef.current) {
      const pending = pendingDataRef.current;
      pendingDataRef.current = null;
      resolveNotificationRoute(pending);
      void Notifications.clearLastNotificationResponseAsync();
    }
  }, [isAuthenticated, isLoading]);

  return null;
}

export function NotificationProvider({ children }: PropsWithChildren) {
  const { isLoading, session } = useAuth();
  const isAuthenticated = session !== null;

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

  return (
    <NotificationContext.Provider
      value={{
        expoPushToken,
        permissionStatus,
        isRegistering,
        tokenError,
        lastNotification,
        lastResponseData,
        registerPushToken,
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
