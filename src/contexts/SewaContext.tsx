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
import { readFastCache, writeFastCache } from "@/lib/fastCache";
import { uploadMediaToSupabase } from "@/lib/mediaStorage";
import { supabase } from "@/lib/supabase";

const PESANAN_STORAGE_KEY = "pesanan_sewa_v1";
const QRIS_STORAGE_KEY = "qris_image_v1";
const SEWA_BROADCAST_CHANNEL = "sewa_alat_pesanan_sync";
const REFRESH_COOLDOWN_MS = 5000;
const PESANAN_FETCH_LIMIT = 150;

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
  refreshSewa: (force?: boolean) => Promise<void>;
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

function stripLargeImagesForCache(items: PesananSewa[]): PesananSewa[] {
  return items.slice(0, 60).map((item) => ({
    ...item,
    alatGambar:
      item.alatGambar.startsWith("data:") && item.alatGambar.length > 2048
        ? ""
        : item.alatGambar,
    buktiBayar:
      item.buktiBayar &&
      item.buktiBayar.startsWith("data:") &&
      item.buktiBayar.length > 2048
        ? undefined
        : item.buktiBayar,
  }));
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

function getOrderStatusNotifContent(
  order: PesananSewa,
  status: StatusSewa,
): { title: string; body: string } {
  const title =
    status === "Disewa"
      ? "Sewa Disetujui"
      : status === "Ditolak"
        ? "Sewa Ditolak"
        : status === "Selesai"
          ? "Sewa Selesai"
          : "Status Sewa Diperbarui";
  const body =
    status === "Disewa"
      ? `Penyewaan ${order.alatNama} (${order.jumlah} unit, ${order.hari} hari) telah disetujui Admin.`
      : status === "Ditolak"
        ? `Pengajuan sewa ${order.alatNama} ditolak oleh Admin.`
        : status === "Selesai"
          ? `Penyewaan ${order.alatNama} telah ditandai selesai.`
          : `Status pesanan ${order.alatNama} kini ${status}.`;
  return { title, body };
}

export function SewaProvider({ children }: PropsWithChildren) {
  const { isAdmin, session } = useAuth();
  const { pushInAppNotification, sendRemoteNotificationToTarget } =
    useNotifications();
  const [qrisImage, setQrisImageState] = useState<string | null>(null);
  const [pesananList, setPesananList] = useState<PesananSewa[]>([]);

  const prevOrdersRef = useRef<PesananSewa[]>([]);
  const hasLoadedRemoteRef = useRef(false);
  const lastFetchAtRef = useRef(0);
  const inFlightRefreshRef = useRef<Promise<void> | null>(null);

  const persistPesanan = useCallback((next: PesananSewa[]) => {
    prevOrdersRef.current = next;
    setPesananList(next);
    writeFastCache(
      PESANAN_STORAGE_KEY,
      JSON.stringify(stripLargeImagesForCache(next)),
    );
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
          const { title, body } = getOrderStatusNotifContent(next, next.status);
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

  const refreshSewa = useCallback(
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
                  .limit(PESANAN_FETCH_LIMIT)
              : Promise.resolve({ data: [], error: null }),
          ]);

          lastFetchAtRef.current = Date.now();

          if (!qrisRes.error && qrisRes.data) {
            const nextQris = qrisRes.data.qris_image ?? null;
            setQrisImageState(nextQris);
            if (!nextQris || !nextQris.startsWith("data:") || nextQris.length <= 4096) {
              writeFastCache(QRIS_STORAGE_KEY, nextQris);
            }
          }

          if (!pesananRes.error && Array.isArray(pesananRes.data)) {
            const mapped = (pesananRes.data as PesananRow[]).map(
              mapRowToPesanan,
            );
            notifyOrderChanges(mapped);
            persistPesanan(mapped);
            hasLoadedRemoteRef.current = true;
          }
        } catch {
          // Gunakan cache lokal jika server belum terjangkau
        } finally {
          inFlightRefreshRef.current = null;
        }
      })();

      inFlightRefreshRef.current = task;
      return task;
    },
    [notifyOrderChanges, persistPesanan, session],
  );

  useEffect(() => {
    let isMounted = true;
    void Promise.all([
      readFastCache(QRIS_STORAGE_KEY),
      readFastCache(PESANAN_STORAGE_KEY),
    ]).then(([storedQris, storedPesanan]) => {
      if (!isMounted) return;
      if (storedQris) setQrisImageState(storedQris);
      if (storedPesanan && session && lastFetchAtRef.current === 0) {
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
    lastFetchAtRef.current = 0;
    if (!session) {
      prevOrdersRef.current = [];
      setPesananList([]);
      return;
    }
    void refreshSewa(true);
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
          persistPesanan(
            prevOrdersRef.current.filter((item) => item.id !== deletedId),
          );
        } else {
          void refreshSewa(true);
        }
        return;
      }

      const row = payload.new as Partial<PesananRow>;
      if (!row || typeof row.id !== "number") {
        void refreshSewa(true);
        return;
      }

      const mapped = mapRowToPesanan(row as PesananRow);
      const next = [
        mapped,
        ...prevOrdersRef.current.filter((item) => item.id !== mapped.id),
      ].sort((a, b) => b.id - a.id);
      notifyOrderChanges(next);
      persistPesanan(next);
    };

    const handleQrisPayload = (payload: {
      new: Record<string, unknown>;
    }) => {
      const nextQris =
        typeof payload.new?.qris_image === "string"
          ? payload.new.qris_image
          : null;
      setQrisImageState(nextQris);
      if (!nextQris || !nextQris.startsWith("data:") || nextQris.length <= 4096) {
        writeFastCache(QRIS_STORAGE_KEY, nextQris);
      }
    };

    const setupChannel = async () => {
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
          void refreshSewa(false);
        }
      });
    };

    void setupChannel();

    const appStateSub = AppState.addEventListener("change", (state) => {
      appStateCurrent = state;
      if (state === "active") {
        void refreshSewa(false);
      }
    });

    let bc: BroadcastChannel | null = null;
    if (Platform.OS === "web" && typeof BroadcastChannel !== "undefined") {
      bc = new BroadcastChannel(SEWA_BROADCAST_CHANNEL);
      bc.onmessage = () => {
        void refreshSewa(true);
      };
    }

    const handleVisibility = () => {
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "visible"
      ) {
        void refreshSewa(false);
      }
    };

    if (Platform.OS === "web" && typeof window !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibility);
    }

    let lastFallbackSync = Date.now();
    const fallbackTimer = setInterval(() => {
      if (!isForeground()) return;
      const intervalMs = isRealtimeSubscribed ? 30000 : 5000;
      if (Date.now() - lastFallbackSync >= intervalMs) {
        lastFallbackSync = Date.now();
        void refreshSewa(false);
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
  }, [
    notifyOrderChanges,
    persistPesanan,
    refreshSewa,
    session,
  ]);

  async function setQrisImage(uri: string | null) {
    const resolvedUri = uri
      ? await uploadMediaToSupabase(uri, "qris", "qris.jpg")
      : null;

    const { error } = await supabase.from("pengaturan_pembayaran").upsert({
      id: 1,
      qris_image: resolvedUri,
      updated_at: new Date().toISOString(),
    });

    if (error) {
      throw formatSupabaseError(
        error,
        "Gagal menyimpan foto QRIS ke database Supabase.",
      );
    }

    setQrisImageState(resolvedUri);
    if (!resolvedUri || !resolvedUri.startsWith("data:") || resolvedUri.length <= 4096) {
      writeFastCache(QRIS_STORAGE_KEY, resolvedUri);
    }
    broadcastSewaSync();
  }

  async function createPesanan(
    input: CreatePesananInput,
  ): Promise<PesananSewa> {
    const userId =
      session?.user.id && session.user.id !== "local-admin-001"
        ? session.user.id
        : null;

    const [buktiUrl, gambarUrl] = await Promise.all([
      input.buktiBayar
        ? uploadMediaToSupabase(input.buktiBayar, "bukti-bayar", "bukti.jpg")
        : Promise.resolve(null),
      uploadMediaToSupabase(input.alatGambar, "alat", "alat.jpg"),
    ]);

    const { data, error } = await supabase
      .from("pesanan_sewa")
      .insert({
        user_id: userId,
        alat_id: input.alatId,
        alat_nama: input.alatNama,
        alat_gambar: gambarUrl,
        penyewa_nama: input.penyewaNama,
        penyewa_email: input.penyewaEmail,
        jumlah: input.jumlah,
        hari: input.hari,
        total_harga: input.totalHarga,
        bukti_bayar: buktiUrl,
        status: "Menunggu Verifikasi",
      })
      .select(
        "id, user_id, alat_id, alat_nama, alat_gambar, penyewa_nama, penyewa_email, jumlah, hari, total_harga, bukti_bayar, status, created_at",
      )
      .single();

    if (error || !data) {
      throw formatSupabaseError(
        error,
        "Gagal mengirim pengajuan sewa ke database Supabase.",
      );
    }

    const created = mapRowToPesanan(data as PesananRow);
    persistPesanan([
      created,
      ...prevOrdersRef.current.filter((item) => item.id !== created.id),
    ]);
    broadcastSewaSync();

    void sendRemoteNotificationToTarget({
      targetRole: "admin",
      type: "rent",
      title: "Pesanan Sewa Baru",
      body: `${created.penyewaNama} mengajukan sewa ${created.alatNama} (${created.jumlah} unit, ${created.hari} hari).`,
      route: "/admin?tab=pesanan",
    });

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
    persistPesanan(
      prevOrdersRef.current.map((item) => (item.id === id ? updated : item)),
    );
    broadcastSewaSync();

    const { title, body } = getOrderStatusNotifContent(updated, status);
    void sendRemoteNotificationToTarget({
      targetRole: "user",
      targetUserId: updated.userId ?? null,
      targetEmail: updated.penyewaEmail,
      type: "rent",
      title,
      body,
      route: "/pesanan",
    });
  }

  async function clearPesanan() {
    persistPesanan([]);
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
