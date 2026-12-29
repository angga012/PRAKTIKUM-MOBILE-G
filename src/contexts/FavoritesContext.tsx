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

import { useAlat } from "@/contexts/AlatContext";
import { useAuth } from "@/contexts/AuthContexts";
import { useNotifications } from "@/contexts/NotificationContext";
import { readFastCache, writeFastCache } from "@/lib/fastCache";
import { supabase } from "@/lib/supabase";
import type { ApiTool } from "@/Types/api";

const FAVORITES_KEY_PREFIX = "user_favorites_v1_";

type StoredFavorites = {
  alatIds: number[];
  apiTools: ApiTool[];
};

type FavoritRow = {
  alat_id: number | null;
  api_tool_id: number | null;
  api_tool_data: ApiTool | null;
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
  return raw.replace(/[^a-zA-Z0-9._-]/g, "_");
}

async function readStoredFavorites(
  storageKey: string,
): Promise<StoredFavorites> {
  try {
    const raw = await readFastCache(storageKey);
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

function saveStoredFavorites(storageKey: string, data: StoredFavorites): void {
  try {
    writeFastCache(storageKey, JSON.stringify(data));
  } catch {
    // Abaikan kegagalan storage agar UI tetap responsif
  }
}

export function FavoritesProvider({ children }: PropsWithChildren) {
  const { session } = useAuth();
  const { alatList } = useAlat();
  const { pushInAppNotification } = useNotifications();
  const userId = session?.user.id ?? null;
  const userKey = userId || session?.user.email || "guest";
  const storageKey = `${FAVORITES_KEY_PREFIX}${sanitizeStorageKey(userKey)}`;

  const [favorites, setFavorites] = useState<StoredFavorites>({
    alatIds: [],
    apiTools: [],
  });
  const favoritesRef = useRef<StoredFavorites>({ alatIds: [], apiTools: [] });

  const persist = useCallback(
    (next: StoredFavorites) => {
      favoritesRef.current = next;
      setFavorites(next);
      saveStoredFavorites(storageKey, next);
    },
    [storageKey],
  );

  useEffect(() => {
    let isMounted = true;
    void readStoredFavorites(storageKey).then((loaded) => {
      if (isMounted) {
        favoritesRef.current = loaded;
        setFavorites(loaded);
      }
    });

    if (!userId) {
      return () => {
        isMounted = false;
      };
    }

    void supabase
      .from("favorit")
      .select("alat_id, api_tool_id, api_tool_data")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .then(({ data, error }) => {
        if (!isMounted || error || !Array.isArray(data)) return;
        const rows = data as FavoritRow[];
        const remoteAlatIds: number[] = [];
        const remoteApiTools: ApiTool[] = [];

        for (const row of rows) {
          if (typeof row.alat_id === "number") {
            remoteAlatIds.push(row.alat_id);
          } else if (
            typeof row.api_tool_id === "number" &&
            row.api_tool_data &&
            typeof row.api_tool_data.title === "string"
          ) {
            remoteApiTools.push(row.api_tool_data);
          }
        }

        // Gabungkan jika ada favorit lokal sebelum sinkronisasi pertama
        const mergedAlatIds = Array.from(
          new Set([...remoteAlatIds, ...favoritesRef.current.alatIds]),
        );
        const seenApiIds = new Set(remoteApiTools.map((item) => item.id));
        const mergedApiTools = [
          ...remoteApiTools,
          ...favoritesRef.current.apiTools.filter((t) => !seenApiIds.has(t.id)),
        ];

        persist({ alatIds: mergedAlatIds, apiTools: mergedApiTools });
      });

    return () => {
      isMounted = false;
    };
  }, [persist, storageKey, userId]);

  const isAlatLiked = useCallback(
    (id: number) => favorites.alatIds.includes(id),
    [favorites.alatIds],
  );

  const toggleAlatLike = useCallback(
    async (id: number, itemName?: string) => {
      const current = favoritesRef.current;
      const exists = current.alatIds.includes(id);
      const nextAlatIds = exists
        ? current.alatIds.filter((item) => item !== id)
        : [id, ...current.alatIds];

      // Update UI & cache langsung tanpa memblokir interaksi user
      persist({
        ...current,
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
          persistRemote: true,
        });
      }

      if (userId) {
        if (exists) {
          void supabase
            .from("favorit")
            .delete()
            .eq("user_id", userId)
            .eq("alat_id", id)
            .then(() => undefined, () => undefined);
        } else {
          void supabase
            .from("favorit")
            .upsert(
              { user_id: userId, alat_id: id },
              { onConflict: "user_id,alat_id" },
            )
            .then(() => undefined, () => undefined);
        }
      }
    },
    [alatList, persist, pushInAppNotification, userId],
  );

  const isApiToolLiked = useCallback(
    (id: number) => favorites.apiTools.some((item) => item.id === id),
    [favorites.apiTools],
  );

  const toggleApiToolLike = useCallback(
    async (tool: ApiTool) => {
      const current = favoritesRef.current;
      const exists = current.apiTools.some((item) => item.id === tool.id);
      const nextApiTools = exists
        ? current.apiTools.filter((item) => item.id !== tool.id)
        : [tool, ...current.apiTools];

      persist({
        ...current,
        apiTools: nextApiTools,
      });

      if (!exists) {
        void pushInAppNotification({
          type: "like",
          title: "Barang Disukai",
          body: `${tool.title} ditambahkan ke daftar barang yang disukai.`,
          route: "/disukai",
          persistRemote: true,
        });
      }

      if (userId) {
        if (exists) {
          void supabase
            .from("favorit")
            .delete()
            .eq("user_id", userId)
            .eq("api_tool_id", tool.id)
            .then(() => undefined, () => undefined);
        } else {
          void supabase
            .from("favorit")
            .upsert(
              {
                user_id: userId,
                api_tool_id: tool.id,
                api_tool_data: tool,
              },
              { onConflict: "user_id,api_tool_id" },
            )
            .then(() => undefined, () => undefined);
        }
      }
    },
    [persist, pushInAppNotification, userId],
  );

  const clearFavorites = useCallback(async () => {
    persist({ alatIds: [], apiTools: [] });
    if (userId) {
      void supabase
        .from("favorit")
        .delete()
        .eq("user_id", userId)
        .then(() => undefined, () => undefined);
    }
  }, [persist, userId]);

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
