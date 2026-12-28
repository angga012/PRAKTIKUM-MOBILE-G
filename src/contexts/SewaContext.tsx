import * as SecureStore from "expo-secure-store";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type PropsWithChildren,
} from "react";
import { AppState, Platform } from "react-native";

import { useAuth } from "@/contexts/AuthContexts";
import { supabase } from "@/lib/supabase";

const PESANAN_STORAGE_KEY = "pesanan_sewa_v1";
const QRIS_STORAGE_KEY = "qris_image_v1";

export type StatusSewa =
  | "Menunggu Verifikasi"
  | "Disewa"
  | "Selesai"
  | "Ditolak";

export type PesananSewa = {
  id: number;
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

type CreatePesananInput = Omit<PesananSewa, "id" | "status" | "createdAt">;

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
  const { session } = useAuth();
  const [qrisImage, setQrisImageState] = useState<string | null>(null);
  const [pesananList, setPesananList] = useState<PesananSewa[]>([]);

  const persistPesanan = useCallback(async (next: PesananSewa[]) => {
    setPesananList(next);
    await writeStorage(PESANAN_STORAGE_KEY, JSON.stringify(next));
  }, []);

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
        await persistPesanan(mapped);
      }
    } catch {
      // Gunakan cache lokal jika server belum terjangkau
    }
  }, [persistPesanan, session]);

  useEffect(() => {
    let isMounted = true;
    void Promise.all([
      readStorage(QRIS_STORAGE_KEY),
      readStorage(PESANAN_STORAGE_KEY),
    ]).then(([storedQris, storedPesanan]) => {
      if (!isMounted) return;
      if (storedQris) setQrisImageState(storedQris);
      if (storedPesanan) {
        try {
          const parsed: unknown = JSON.parse(storedPesanan);
          if (Array.isArray(parsed)) {
            setPesananList(parsed as PesananSewa[]);
          }
        } catch {
          // Abaikan JSON rusak
        }
      }
    });
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    void refreshSewa();
  }, [refreshSewa, session?.user.id]);

  useEffect(() => {
    const channel = supabase
      .channel("sewa-realtime-sync")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "pesanan_sewa" },
        () => {
          void refreshSewa();
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "pengaturan_pembayaran" },
        () => {
          void refreshSewa();
        },
      )
      .subscribe();

    const appStateSub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        void refreshSewa();
      }
    });

    return () => {
      void supabase.removeChannel(channel);
      appStateSub.remove();
    };
  }, [refreshSewa]);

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
    await persistPesanan([
      created,
      ...pesananList.filter((item) => item.id !== created.id),
    ]);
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
      pesananList.map((item) => (item.id === id ? updated : item)),
    );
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
