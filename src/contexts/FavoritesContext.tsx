import * as SecureStore from "expo-secure-store";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";
import { Platform } from "react-native";

import { useAlat } from "@/contexts/AlatContext";
import { useAuth } from "@/contexts/AuthContexts";
import { useNotifications } from "@/contexts/NotificationContext";
import type { ApiTool } from "@/Types/api";

const FAVORITES_KEY_PREFIX = "user_favorites_v1_";

type StoredFavorites = {
  alatIds: number[];
  apiTools: ApiTool[];
};

type FavoritesContextValue = {
  likedAlatIds: number[];
  likedApiTools: ApiTool[];
  totalLikedCount: number;
  isAlatLiked: (id: number) => boolean;
  toggleAlatLike: (id: number, itemName?: string) => Promise<void>;
  isApiToolLiked: (id: number) => boolean;
  toggleApiToolLike: (tool: ApiTool) => Promise<void>;
  clearFavorites: () => Promise<void>;
};

const FavoritesContext = createContext<FavoritesContextValue | null>(null);

function sanitizeStorageKey(raw: string): string {
  // SecureStore only allows alphanumeric, ".", "-", and "_"
  return raw.replace(/[^a-zA-Z0-9._-]/g, "_");
}

async function readStoredFavorites(
  storageKey: string,
): Promise<StoredFavorites> {
  try {
    const raw =
      Platform.OS === "web"
        ? typeof localStorage !== "undefined"
          ? localStorage.getItem(storageKey)
          : null
        : await SecureStore.getItemAsync(storageKey);

    if (!raw) return { alatIds: [], apiTools: [] };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") {
      return { alatIds: [], apiTools: [] };
    }
    const obj = parsed as Partial<StoredFavorites>;
    return {
      alatIds: Array.isArray(obj.alatIds)
        ? obj.alatIds.filter((id): id is number => typeof id === "number")
        : [],
      apiTools: Array.isArray(obj.apiTools)
        ? obj.apiTools.filter(
            (item): item is ApiTool =>
              Boolean(item) &&
              typeof item === "object" &&
              typeof item.id === "number" &&
              typeof item.title === "string",
          )
        : [],
    };
  } catch {
    return { alatIds: [], apiTools: [] };
  }
}

async function saveStoredFavorites(
  storageKey: string,
  data: StoredFavorites,
): Promise<void> {
  try {
    const serialized = JSON.stringify(data);
    if (Platform.OS === "web") {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(storageKey, serialized);
      }
      return;
    }
    await SecureStore.setItemAsync(storageKey, serialized);
  } catch {
    // Abaikan kegagalan storage agar UI tetap responsif
  }
}

export function FavoritesProvider({ children }: PropsWithChildren) {
  const { session } = useAuth();
  const { alatList } = useAlat();
  const { pushInAppNotification } = useNotifications();
  const userKey = session?.user.id || session?.user.email || "guest";
  const storageKey = `${FAVORITES_KEY_PREFIX}${sanitizeStorageKey(userKey)}`;

  const [favorites, setFavorites] = useState<StoredFavorites>({
    alatIds: [],
    apiTools: [],
  });

  useEffect(() => {
    let isMounted = true;
    void readStoredFavorites(storageKey).then((loaded) => {
      if (isMounted) {
        setFavorites(loaded);
      }
    });
    return () => {
      isMounted = false;
    };
  }, [storageKey]);

  const persist = useCallback(
    async (next: StoredFavorites) => {
      setFavorites(next);
      await saveStoredFavorites(storageKey, next);
    },
    [storageKey],
  );

  const isAlatLiked = useCallback(
    (id: number) => favorites.alatIds.includes(id),
    [favorites.alatIds],
  );

  const toggleAlatLike = useCallback(
    async (id: number, itemName?: string) => {
      const exists = favorites.alatIds.includes(id);
      const nextAlatIds = exists
        ? favorites.alatIds.filter((item) => item !== id)
        : [id, ...favorites.alatIds];
      await persist({
        ...favorites,
        alatIds: nextAlatIds,
      });

      if (!exists) {
        const resolvedName =
          itemName?.trim() ||
          alatList.find((item) => item.id === id)?.nama ||
          "Alat";
        void pushInAppNotification({
          type: "like",
          title: "Barang Disukai",
          body: `${resolvedName} ditambahkan ke daftar barang yang disukai.`,
          route: "/disukai",
        });
      }
    },
    [alatList, favorites, persist, pushInAppNotification],
  );

  const isApiToolLiked = useCallback(
    (id: number) => favorites.apiTools.some((item) => item.id === id),
    [favorites.apiTools],
  );

  const toggleApiToolLike = useCallback(
    async (tool: ApiTool) => {
      const exists = favorites.apiTools.some((item) => item.id === tool.id);
      const nextApiTools = exists
        ? favorites.apiTools.filter((item) => item.id !== tool.id)
        : [tool, ...favorites.apiTools];
      await persist({
        ...favorites,
        apiTools: nextApiTools,
      });

      if (!exists) {
        void pushInAppNotification({
          type: "like",
          title: "Barang Disukai",
          body: `${tool.title} ditambahkan ke daftar barang yang disukai.`,
          route: "/disukai",
        });
      }
    },
    [favorites, persist, pushInAppNotification],
  );

  const clearFavorites = useCallback(async () => {
    await persist({ alatIds: [], apiTools: [] });
  }, [persist]);

  const totalLikedCount = useMemo(
    () => favorites.alatIds.length + favorites.apiTools.length,
    [favorites.alatIds.length, favorites.apiTools.length],
  );

  return (
    <FavoritesContext.Provider
      value={{
        likedAlatIds: favorites.alatIds,
        likedApiTools: favorites.apiTools,
        totalLikedCount,
        isAlatLiked,
        toggleAlatLike,
        isApiToolLiked,
        toggleApiToolLike,
        clearFavorites,
      }}
    >
      {children}
    </FavoritesContext.Provider>
  );
}

export function useFavorites(): FavoritesContextValue {
  const value = useContext(FavoritesContext);
  if (!value) {
    throw new Error("useFavorites harus digunakan di dalam FavoritesProvider.");
  }
  return value;
}
