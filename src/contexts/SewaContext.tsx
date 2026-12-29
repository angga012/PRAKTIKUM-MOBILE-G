import * as SecureStore from "expo-secure-store";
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
import { useNotifications } from "@/contexts/NotificationContext";
import { supabase } from "@/lib/supabase";

const PESANAN_STORAGE_KEY = "pesanan_sewa_v1";
const QRIS_STORAGE_KEY = "qris_image_v1";
const SEWA_BROADCAST_CHANNEL = "sewa_alat_pesanan_sync";

export type StatusSewa =
  | "Menunggu Verifikasi"
  | "Disewa"
  | "Selesai"
  | "Ditolak";

export type PesananSewa = {
  id: number;
  userId?: string | null;
  alatId: number | null;
  alatNama: string;
  alatGambar: string;
  penyewaNama: string;
  penyewaEmail: string;
  jumlah: number;
  hari: number;
  totalHarga: number;
  buktiBayar?: string;
  status: StatusSewa;
  createdAt: string;
};

type PesananRow = {
  id: number;
  user_id: string | null;
  alat_id: number | null;
  alat_nama: string;
  alat_gambar: string;
  penyewa_nama: string;
  penyewa_email: string;
  jumlah: number;
  hari: number;
  total_harga: number;
  bukti_bayar: string | null;
  status: StatusSewa;
  created_at: string;
};

type CreatePesananInput = Omit<
  PesananSewa,
  "id" | "userId" | "status" | "createdAt"
>;

type SewaContextValue = {
  qrisImage: string | null;
  pesananList: PesananSewa[];
  refreshSewa: () => Promise<void>;
  setQrisImage: (uri: string | null) => Promise<void>;
  createPesanan: (input: CreatePesananInput) => Promise<PesananSewa>;
  updateStatusPesanan: (id: number, status: StatusSewa) => Promise<void>;
  clearPesanan: () => Promise<void>;
};

const SewaContext = createContext<SewaContextValue | null>(null);

function mapRowToPesanan(row: PesananRow): PesananSewa {
  return {
    id: row.id,
    userId: row.user_id,
    alatId: row.alat_id,
    alatNama: row.alat_nama,
    alatGambar: row.alat_gambar,
    penyewaNama: row.penyewa_nama,
    penyewaEmail: row.penyewa_email,
    jumlah: row.jumlah,
    hari: row.hari,
    totalHarga: row.total_harga,
    buktiBayar: row.bukti_bayar ?? undefined,
    status: row.status,
    createdAt: new Date(row.created_at).toLocaleString("id-ID"),
  };
}

async function readStorage(key: string): Promise<string | null> {
  try {
    if (Platform.OS === "web") {
      return typeof localStorage !== "undefined"
        ? localStorage.getItem(key)
        : null;
    }
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function writeStorage(key: string, value: string | null): Promise<void> {
  try {
    if (Platform.OS === "web") {
      if (typeof localStorage === "undefined") return;
      if (value === null) {
        localStorage.removeItem(key);
      } else {
        localStorage.setItem(key, value);
      }
      return;
    }
    if (value === null) {
      await SecureStore.deleteItemAsync(key);
    } else {
      await SecureStore.setItemAsync(key, value);
    }
  } catch {
    // Abaikan error penyimpanan agar UI tetap berjalan
  }
}

function broadcastSewaSync() {
  if (Platform.OS !== "web" || typeof BroadcastChannel === "undefined") return;
  try {
    const bc = new BroadcastChannel(SEWA_BROADCAST_CHANNEL);
    bc.postMessage({ ts: Date.now() });
    bc.close();
  } catch {
    // Abaikan jika BroadcastChannel tidak tersedia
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

export function SewaProvider({ children }: PropsWithChildren) {
  const { isAdmin, session } = useAuth();
  const { pushInAppNotification } = useNotifications();
  const [qrisImage, setQrisImageState] = useState<string | null>(null);
  const [pesananList, setPesananList] = useState<PesananSewa[]>([]);

  const prevOrdersRef = useRef<PesananSewa[]>([]);
  const hasLoadedRemoteRef = useRef(false);

  const persistPesanan = useCallback(async (next: PesananSewa[]) => {
    prevOrdersRef.current = next;
    setPesananList(next);
    await writeStorage(PESANAN_STORAGE_KEY, JSON.stringify(next));
  }, []);

  const notifyOrderChanges = useCallback(
    (nextOrders: PesananSewa[]) => {
      if (!hasLoadedRemoteRef.current || !session) return;
      const prevMap = new Map(prevOrdersRef.current.map((o) => [o.id, o]));
      const currentEmail = session.user.email?.toLowerCase() ?? "";
      const currentUid = session.user.id;

      for (const next of nextOrders) {
        const prev = prevMap.get(next.id);
        if (!prev && isAdmin && next.status === "Menunggu Verifikasi") {
          void pushInAppNotification({
            type: "rent",
            title: "Pesanan Sewa Baru",
            body: `${next.penyewaNama} mengajukan sewa ${next.alatNama} (${next.jumlah} unit, ${next.hari} hari).`,
            route: "/admin?tab=pesanan",
          });
        } else if (
          !isAdmin &&
          prev &&
          prev.status !== next.status &&
          (next.userId === currentUid ||
            next.penyewaEmail.toLowerCase() === currentEmail)
        ) {
          const title =
            next.status === "Disewa"
              ? "Sewa Disetujui"
              : next.status === "Ditolak"
                ? "Sewa Ditolak"
                : next.status === "Selesai"
                  ? "Sewa Selesai"
                  : "Status Sewa Diperbarui";
          const body =
            next.status === "Disewa"
              ? `Penyewaan ${next.alatNama} (${next.jumlah} unit, ${next.hari} hari) telah disetujui Admin.`
              : next.status === "Ditolak"
                ? `Pengajuan sewa ${next.alatNama} ditolak oleh Admin.`
                : next.status === "Selesai"
                  ? `Penyewaan ${next.alatNama} telah ditandai selesai.`
                  : `Status pesanan ${next.alatNama} kini ${next.status}.`;
          void pushInAppNotification({
            type: "rent",
            title,
            body,
            route: "/pesanan",
          });
        }
      }
    },
    [isAdmin, pushInAppNotification, session],
  );

  const refreshSewa = useCallback(async () => {
    try {
      const [qrisRes, pesananRes] = await Promise.all([
        supabase
          .from("pengaturan_pembayaran")
          .select("qris_image")
          .eq("id", 1)
          .maybeSingle(),
        session
          ? supabase
              .from("pesanan_sewa")
              .select(
                "id, user_id, alat_id, alat_nama, alat_gambar, penyewa_nama, penyewa_email, jumlah, hari, total_harga, bukti_bayar, status, created_at",
              )
              .order("id", { ascending: false })
          : Promise.resolve({ data: [], error: null }),
      ]);

      if (!qrisRes.error && qrisRes.data) {
        const nextQris = qrisRes.data.qris_image ?? null;
        setQrisImageState(nextQris);
        await writeStorage(QRIS_STORAGE_KEY, nextQris);
      }

      if (!pesananRes.error && Array.isArray(pesananRes.data)) {
        const mapped = (pesananRes.data as PesananRow[]).map(mapRowToPesanan);
        notifyOrderChanges(mapped);
        await persistPesanan(mapped);
        hasLoadedRemoteRef.current = true;
      }
    } catch {
      // Gunakan cache lokal jika server belum terjangkau
    }
  }, [notifyOrderChanges, persistPesanan, session]);

  useEffect(() => {
    let isMounted = true;
    void Promise.all([
      readStorage(QRIS_STORAGE_KEY),
      readStorage(PESANAN_STORAGE_KEY),
    ]).then(([storedQris, storedPesanan]) => {
      if (!isMounted) return;
      if (storedQris) setQrisImageState(storedQris);
      if (storedPesanan && session) {
        try {
          const parsed: unknown = JSON.parse(storedPesanan);
          if (Array.isArray(parsed)) {
            const loaded = parsed as PesananSewa[];
            prevOrdersRef.current = loaded;
            setPesananList(loaded);
          }
        } catch {
          // Abaikan JSON rusak
        }
      }
    });
    return () => {
      isMounted = false;
    };
  }, [session]);

  useEffect(() => {
    hasLoadedRemoteRef.current = false;
    if (!session) {
      prevOrdersRef.current = [];
      setPesananList([]);
      return;
    }
    void refreshSewa();
  }, [refreshSewa, session]);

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

    const handlePesananPayload = (payload: {
      eventType: string;
      new: Record<string, unknown>;
      old: Record<string, unknown>;
    }) => {
      if (!session) return;
      if (payload.eventType === "DELETE") {
        const deletedId = Number(payload.old?.id);
        if (Number.isFinite(deletedId)) {
          void persistPesanan(
            prevOrdersRef.current.filter((item) => item.id !== deletedId),
          );
        } else {
          void refreshSewa();
        }
        return;
      }

      const row = payload.new as Partial<PesananRow>;
      if (!row || typeof row.id !== "number") {
        void refreshSewa();
        return;
      }

      const mapped = mapRowToPesanan(row as PesananRow);
      const next = [
        mapped,
        ...prevOrdersRef.current.filter((item) => item.id !== mapped.id),
      ].sort((a, b) => b.id - a.id);
      notifyOrderChanges(next);
      void persistPesanan(next);
    };

    const handleQrisPayload = (payload: {
      new: Record<string, unknown>;
    }) => {
      const nextQris =
        typeof payload.new?.qris_image === "string"
          ? payload.new.qris_image
          : null;
      setQrisImageState(nextQris);
      void writeStorage(QRIS_STORAGE_KEY, nextQris);
    };

    const setupChannel = async () => {
      if (session?.access_token) {
        await supabase.realtime.setAuth(session.access_token);
      }
      if (isCancelled) return;

      const channel = supabase.channel(
        `sewa-realtime-${session?.user.id ?? "anon"}`,
      );

      if (session?.access_token) {
        channel.on(
          "postgres_changes",
          { event: "*", schema: "public", table: "pesanan_sewa" },
          (payload) => {
            handlePesananPayload(
              payload as {
                eventType: string;
                new: Record<string, unknown>;
                old: Record<string, unknown>;
              },
            );
          },
        );
      }

      channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table: "pengaturan_pembayaran" },
        (payload) => {
          handleQrisPayload(payload as { new: Record<string, unknown> });
        },
      );

      activeChannel = channel.subscribe((status) => {
        isRealtimeSubscribed = status === "SUBSCRIBED";
        if (status === "SUBSCRIBED") {
          void refreshSewa();
        }
      });
    };

    void setupChannel();

    const appStateSub = AppState.addEventListener("change", (state) => {
      appStateCurrent = state;
      if (state === "active") {
        void refreshSewa();
      }
    });

    let bc: BroadcastChannel | null = null;
    if (Platform.OS === "web" && typeof BroadcastChannel !== "undefined") {
      bc = new BroadcastChannel(SEWA_BROADCAST_CHANNEL);
      bc.onmessage = () => {
        void refreshSewa();
      };
    }

    const handleVisibility = () => {
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "visible"
      ) {
        void refreshSewa();
      }
    };

    if (Platform.OS === "web" && typeof window !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibility);
    }

    let lastFallbackSync = Date.now();
    const fallbackTimer = setInterval(() => {
      if (!isForeground()) return;
      const intervalMs = isRealtimeSubscribed ? 12000 : 3000;
      if (Date.now() - lastFallbackSync >= intervalMs) {
        lastFallbackSync = Date.now();
        void refreshSewa();
      }
    }, 3000);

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
  }, [
    notifyOrderChanges,
    persistPesanan,
    refreshSewa,
    session,
  ]);

  async function setQrisImage(uri: string | null) {
    const { error } = await supabase.from("pengaturan_pembayaran").upsert({
      id: 1,
      qris_image: uri,
      updated_at: new Date().toISOString(),
    });

    if (error) {
      throw formatSupabaseError(
        error,
        "Gagal menyimpan foto QRIS ke database Supabase.",
      );
    }

    setQrisImageState(uri);
    await writeStorage(QRIS_STORAGE_KEY, uri);
    broadcastSewaSync();
  }

  async function createPesanan(
    input: CreatePesananInput,
  ): Promise<PesananSewa> {
    const userId =
      session?.user.id && session.user.id !== "local-admin-001"
        ? session.user.id
        : null;

    const { data, error } = await supabase
      .from("pesanan_sewa")
      .insert({
        user_id: userId,
        alat_id: input.alatId,
        alat_nama: input.alatNama,
        alat_gambar: input.alatGambar,
        penyewa_nama: input.penyewaNama,
        penyewa_email: input.penyewaEmail,
        jumlah: input.jumlah,
        hari: input.hari,
        total_harga: input.totalHarga,
        bukti_bayar: input.buktiBayar ?? null,
        status: "Menunggu Verifikasi",
      })
      .select("id, user_id, status, created_at")
      .single();

    if (error || !data) {
      throw formatSupabaseError(
        error,
        "Gagal mengirim pengajuan sewa ke database Supabase.",
      );
    }

    const row = data as {
      id: number;
      user_id: string | null;
      status: StatusSewa;
      created_at: string;
    };
    const created: PesananSewa = {
      id: row.id,
      userId: row.user_id,
      alatId: input.alatId,
      alatNama: input.alatNama,
      alatGambar: input.alatGambar,
      penyewaNama: input.penyewaNama,
      penyewaEmail: input.penyewaEmail,
      jumlah: input.jumlah,
      hari: input.hari,
      totalHarga: input.totalHarga,
      buktiBayar: input.buktiBayar,
      status: row.status,
      createdAt: new Date(row.created_at).toLocaleString("id-ID"),
    };
    void persistPesanan([
      created,
      ...prevOrdersRef.current.filter((item) => item.id !== created.id),
    ]);
    broadcastSewaSync();
    return created;
  }

  async function updateStatusPesanan(id: number, status: StatusSewa) {
    const { data, error } = await supabase
      .from("pesanan_sewa")
      .update({ status })
      .eq("id", id)
      .select(
        "id, user_id, alat_id, alat_nama, alat_gambar, penyewa_nama, penyewa_email, jumlah, hari, total_harga, bukti_bayar, status, created_at",
      )
      .single();

    if (error || !data) {
      throw formatSupabaseError(
        error,
        "Gagal memperbarui status pesanan di database Supabase.",
      );
    }

    const updated = mapRowToPesanan(data as PesananRow);
    await persistPesanan(
      prevOrdersRef.current.map((item) => (item.id === id ? updated : item)),
    );
    broadcastSewaSync();
  }

  async function clearPesanan() {
    await persistPesanan([]);
  }

  return (
    <SewaContext.Provider
      value={{
        qrisImage,
        pesananList,
        refreshSewa,
        setQrisImage,
        createPesanan,
        updateStatusPesanan,
        clearPesanan,
      }}
    >
      {children}
    </SewaContext.Provider>
  );
}

export function useSewa(): SewaContextValue {
  const value = useContext(SewaContext);
  if (!value) {
    throw new Error("useSewa harus digunakan di dalam SewaProvider.");
  }
  return value;
}
