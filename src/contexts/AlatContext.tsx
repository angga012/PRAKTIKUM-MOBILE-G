import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import { AppState, Platform } from "react-native";

import { useAuth } from "@/contexts/AuthContexts";
import {
  useNotifications,
  type ReminderPreferences,
} from "@/contexts/NotificationContext";
import { daftarAlat } from "@/Data/alat";
import { readFastCache, writeFastCache } from "@/lib/fastCache";
import { uploadMediaToSupabase } from "@/lib/mediaStorage";
import { supabase } from "@/lib/supabase";
import type { Alat } from "@/Types/alat";

const ALAT_STORAGE_KEY = "katalog_alat_v1";
const ALAT_BROADCAST_CHANNEL = "sewa_alat_katalog_sync";
const REFRESH_COOLDOWN_MS = 5000;

function broadcastAlatSync() {
  if (Platform.OS !== "web" || typeof BroadcastChannel === "undefined") return;
  try {
    const bc = new BroadcastChannel(ALAT_BROADCAST_CHANNEL);
    bc.postMessage({ ts: Date.now() });
    bc.close();
  } catch {
    // Abaikan jika BroadcastChannel tidak didukung
  }
}

type AlatInput = Omit<Alat, "id">;

type AlatRow = {
  id: number;
  nama: string;
  kategori: string;
  harga_sewa: number;
  stok: number;
  deskripsi: string;
  gambar: string;
};

type AlatContextValue = {
  alatList: Alat[];
  isLoadingAlat: boolean;
  alatError: string | null;
  refreshAlat: (force?: boolean) => Promise<void>;
  adjustAlatStockLocal: (alatId: number, delta: number) => void;
  addAlat: (input: AlatInput) => Promise<void>;
  updateAlat: (id: number, input: AlatInput) => Promise<void>;
  deleteAlat: (id: number) => Promise<void>;
  resetAlat: () => Promise<void>;
};

const AlatContext = createContext<AlatContextValue | null>(null);

function mapRowToAlat(row: AlatRow): Alat {
  return {
    id: row.id,
    nama: row.nama,
    kategori: row.kategori,
    hargaSewa: row.harga_sewa,
    stok: row.stok,
    deskripsi: row.deskripsi,
    gambar: row.gambar,
  };
}

function stripLargeImagesForCache(items: Alat[]): Alat[] {
  return items.map((item) =>
    item.gambar.startsWith("data:") && item.gambar.length > 2048
      ? { ...item, gambar: "" }
      : item,
  );
}

async function readStoredAlat(): Promise<Alat[] | null> {
  try {
    const raw = await readFastCache(ALAT_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Alat[]) : null;
  } catch {
    return null;
  }
}

function saveStoredAlat(items: Alat[]): void {
  try {
    const compact = stripLargeImagesForCache(items);
    writeFastCache(ALAT_STORAGE_KEY, JSON.stringify(compact));
  } catch {
    // Abaikan error penyimpanan lokal agar UI tetap responsif
  }
}

function formatSupabaseError(error: unknown, fallback: string): Error {
  if (error instanceof Error && error.message) {
    return new Error(error.message);
  }
  if (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof (error as { message: unknown }).message === "string"
  ) {
    return new Error((error as { message: string }).message);
  }
  return new Error(fallback);
}

export function AlatProvider({ children }: PropsWithChildren) {
  const { isAdmin, session } = useAuth();
  const {
    pushInAppNotification,
    reminderPrefs,
    removeWatchedStock,
    watchedStockIds,
  } = useNotifications();
  const [alatList, setAlatList] = useState<Alat[]>(daftarAlat);
  const [isLoadingAlat, setIsLoadingAlat] = useState(true);
  const [alatError, setAlatError] = useState<string | null>(null);
  const alatListRef = useRef<Alat[]>(daftarAlat);
  const hasLoadedRemoteRef = useRef(false);
  const reminderPrefsRef = useRef<ReminderPreferences>(reminderPrefs);
  const watchedStockIdsRef = useRef<number[]>(watchedStockIds);
  const lastFetchAtRef = useRef(0);
  const inFlightRefreshRef = useRef<Promise<void> | null>(null);

  useEffect(() => {
    reminderPrefsRef.current = reminderPrefs;
  }, [reminderPrefs]);

  useEffect(() => {
    watchedStockIdsRef.current = watchedStockIds;
  }, [watchedStockIds]);

  const persistCache = useCallback((next: Alat[]) => {
    alatListRef.current = next;
    setAlatList(next);
    saveStoredAlat(next);
  }, []);

  const notifyCatalogChanges = useCallback(
    (prevList: Alat[], nextList: Alat[]) => {
      if (!session || isAdmin) return;
      const prevMap = new Map(prevList.map((item) => [item.id, item]));
      const prefs = reminderPrefsRef.current;
      const watchedSet = new Set(watchedStockIdsRef.current);

      for (const next of nextList) {
        if (watchedSet.has(next.id) && next.stok > 0) {
          removeWatchedStock(next.id);
          void pushInAppNotification({
            type: "system",
            title: "Barang Yang Anda Tunggu Ready!",
            body: `${next.nama} kini sudah tersedia (${next.stok} unit). Yuk segera sewa sebelum kehabisan!`,
            route: "/detail",
            params: { id: String(next.id) },
          });
          continue;
        }

        if (!hasLoadedRemoteRef.current) continue;

        const prev = prevMap.get(next.id);
        if (!prev && prefs.newProductReminder) {
          void pushInAppNotification({
            type: "system",
            title: "Barang Terbaru Tersedia",
            body: `${next.nama} (${next.kategori}) baru ditambahkan • Rp ${next.hargaSewa.toLocaleString("id-ID")}/hari.`,
            route: "/detail",
            params: { id: String(next.id) },
          });
        } else if (
          prev &&
          prev.stok <= 0 &&
          next.stok > 0 &&
          prefs.stockReadyReminder
        ) {
          void pushInAppNotification({
            type: "system",
            title: "Stok Alat Sudah Ready",
            body: `${next.nama} kini tersedia kembali (${next.stok} unit). Yuk segera sewa!`,
            route: "/detail",
            params: { id: String(next.id) },
          });
        }
      }
    },
    [isAdmin, pushInAppNotification, removeWatchedStock, session],
  );

  const refreshAlat = useCallback(
    async (force = false) => {
      if (inFlightRefreshRef.current) {
        return inFlightRefreshRef.current;
      }
      if (
        !force &&
        lastFetchAtRef.current > 0 &&
        Date.now() - lastFetchAtRef.current < REFRESH_COOLDOWN_MS
      ) {
        return;
      }

      const task = (async () => {
        try {
          const { data, error } = await supabase
            .from("alat")
            .select("id, nama, kategori, harga_sewa, stok, deskripsi, gambar")
            .order("id", { ascending: false });

          if (error) throw error;

          lastFetchAtRef.current = Date.now();
          setAlatError(null);
          const mapped = ((data ?? []) as AlatRow[]).map(mapRowToAlat);
          notifyCatalogChanges(alatListRef.current, mapped);
          persistCache(mapped);
          hasLoadedRemoteRef.current = true;
        } catch (error: unknown) {
          setAlatError(
            formatSupabaseError(
              error,
              "Gagal mengambil katalog alat dari server.",
            ).message,
          );
        } finally {
          setIsLoadingAlat(false);
          inFlightRefreshRef.current = null;
        }
      })();

      inFlightRefreshRef.current = task;
      return task;
    },
    [notifyCatalogChanges, persistCache],
  );

  const adjustAlatStockLocal = useCallback(
    (alatId: number, delta: number) => {
      const next = alatListRef.current.map((item) =>
        item.id === alatId
          ? { ...item, stok: Math.max(0, item.stok + delta) }
          : item,
      );
      persistCache(next);
    },
    [persistCache],
  );

  useEffect(() => {
    let isMounted = true;
    void readStoredAlat().then((stored) => {
      if (isMounted && stored && stored.length > 0 && lastFetchAtRef.current === 0) {
        alatListRef.current = stored;
        setAlatList(stored);
      }
    });
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    hasLoadedRemoteRef.current = false;
    lastFetchAtRef.current = 0;
    void refreshAlat(true);
  }, [refreshAlat, session?.user.id]);

  useEffect(() => {
    let isCancelled = false;
    let isRealtimeSubscribed = false;
    let appStateCurrent = AppState.currentState;
    let activeChannel: ReturnType<typeof supabase.channel> | null = null;

    const isForeground = () => {
      if (appStateCurrent !== "active") return false;
      if (
        Platform.OS === "web" &&
        typeof document !== "undefined" &&
        document.visibilityState === "hidden"
      ) {
        return false;
      }
      return true;
    };

    const handleAlatPayload = (payload: {
      eventType: string;
      new: Record<string, unknown>;
      old: Record<string, unknown>;
    }) => {
      if (payload.eventType === "DELETE") {
        const deletedId = Number(payload.old?.id);
        if (Number.isFinite(deletedId)) {
          persistCache(
            alatListRef.current.filter((item) => item.id !== deletedId),
          );
        } else {
          void refreshAlat(true);
        }
        return;
      }

      const row = payload.new as Partial<AlatRow>;
      if (!row || typeof row.id !== "number") {
        void refreshAlat(true);
        return;
      }

      const mapped = mapRowToAlat(row as AlatRow);
      const next = [
        mapped,
        ...alatListRef.current.filter((item) => item.id !== mapped.id),
      ].sort((a, b) => b.id - a.id);
      notifyCatalogChanges(alatListRef.current, next);
      persistCache(next);
    };

    const setupChannel = async () => {
      if (isCancelled) return;

      activeChannel = supabase
        .channel(`alat-realtime-${session?.user.id ?? "anon"}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "alat" },
          (payload) => {
            handleAlatPayload(
              payload as {
                eventType: string;
                new: Record<string, unknown>;
                old: Record<string, unknown>;
              },
            );
          },
        )
        .subscribe((status) => {
          isRealtimeSubscribed = status === "SUBSCRIBED";
          if (status === "SUBSCRIBED") {
            void refreshAlat(false);
          }
        });
    };

    void setupChannel();

    const appStateSub = AppState.addEventListener("change", (state) => {
      appStateCurrent = state;
      if (state === "active") {
        void refreshAlat(false);
      }
    });

    const handleVisibility = () => {
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "visible"
      ) {
        void refreshAlat(false);
      }
    };

    let bc: BroadcastChannel | null = null;
    if (Platform.OS === "web" && typeof BroadcastChannel !== "undefined") {
      bc = new BroadcastChannel(ALAT_BROADCAST_CHANNEL);
      bc.onmessage = () => {
        void refreshAlat(true);
      };
    }

    if (Platform.OS === "web" && typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibility);
    }

    let lastFallbackSync = Date.now();
    const fallbackTimer = setInterval(() => {
      if (!isForeground()) return;
      const intervalMs = isRealtimeSubscribed ? 30000 : 5000;
      if (Date.now() - lastFallbackSync >= intervalMs) {
        lastFallbackSync = Date.now();
        void refreshAlat(false);
      }
    }, 5000);

    return () => {
      isCancelled = true;
      clearInterval(fallbackTimer);
      if (activeChannel) {
        void supabase.removeChannel(activeChannel);
      }
      appStateSub.remove();
      bc?.close();
      if (Platform.OS === "web" && typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", handleVisibility);
      }
    };
  }, [notifyCatalogChanges, persistCache, refreshAlat, session?.user.id]);

  async function addAlat(input: AlatInput) {
    const gambarUrl = await uploadMediaToSupabase(
      input.gambar,
      "alat",
      `${input.nama}.jpg`,
    );

    const { data, error } = await supabase
      .from("alat")
      .insert({
        nama: input.nama,
        kategori: input.kategori,
        harga_sewa: input.hargaSewa,
        stok: input.stok,
        deskripsi: input.deskripsi,
        gambar: gambarUrl,
      })
      .select("id, nama, kategori, harga_sewa, stok, deskripsi, gambar")
      .single();

    if (error || !data) {
      throw formatSupabaseError(
        error,
        "Gagal menambahkan alat ke database Supabase.",
      );
    }

    const created = mapRowToAlat(data as AlatRow);
    persistCache([
      created,
      ...alatListRef.current.filter((item) => item.id !== created.id),
    ]);
    broadcastAlatSync();
  }

  async function updateAlat(id: number, input: AlatInput) {
    const gambarUrl = await uploadMediaToSupabase(
      input.gambar,
      "alat",
      `${input.nama}.jpg`,
    );

    const { data, error } = await supabase
      .from("alat")
      .update({
        nama: input.nama,
        kategori: input.kategori,
        harga_sewa: input.hargaSewa,
        stok: input.stok,
        deskripsi: input.deskripsi,
        gambar: gambarUrl,
      })
      .eq("id", id)
      .select("id, nama, kategori, harga_sewa, stok, deskripsi, gambar")
      .single();

    if (error || !data) {
      throw formatSupabaseError(
        error,
        "Gagal memperbarui alat di database Supabase.",
      );
    }

    const updated = mapRowToAlat(data as AlatRow);
    persistCache(
      alatListRef.current.map((item) => (item.id === id ? updated : item)),
    );
    broadcastAlatSync();

    // Sinkronkan nama & gambar terbaru ke tabel terkait agar riwayat/ulasan tidak menampilkan data lama
    void Promise.allSettled([
      supabase
        .from("pesanan_sewa")
        .update({
          alat_nama: updated.nama,
          alat_gambar: updated.gambar,
        })
        .eq("alat_id", id),
      supabase
        .from("ulasan")
        .update({ alat_nama: updated.nama })
        .or(`alat_id.eq.${id},target_key.eq.alat-${id}`),
      supabase
        .from("pertanyaan")
        .update({ alat_nama: updated.nama })
        .or(`alat_id.eq.${id},target_key.eq.alat-${id}`),
    ]);
  }

  async function deleteAlat(id: number) {
    const { error } = await supabase.from("alat").delete().eq("id", id);

    if (error) {
      throw formatSupabaseError(
        error,
        "Gagal menghapus alat dari database Supabase.",
      );
    }

    persistCache(alatListRef.current.filter((item) => item.id !== id));
    broadcastAlatSync();
  }

  async function resetAlat() {
    const { error } = await supabase.from("alat").delete().gte("id", 0);

    if (error) {
      throw formatSupabaseError(
        error,
        "Gagal mengosongkan alat dari database Supabase.",
      );
    }

    persistCache([]);
    broadcastAlatSync();
  }

  return (
    <AlatContext.Provider
      value={{
        alatList,
        isLoadingAlat,
        alatError,
        refreshAlat,
        adjustAlatStockLocal,
        addAlat,
        updateAlat,
        deleteAlat,
        resetAlat,
      }}
    >
      {children}
    </AlatContext.Provider>
  );
}

export function useAlat(): AlatContextValue {
  const value = useContext(AlatContext);
  if (!value) {
    throw new Error("useAlat harus digunakan di dalam AlatProvider.");
  }
  return value;
}
