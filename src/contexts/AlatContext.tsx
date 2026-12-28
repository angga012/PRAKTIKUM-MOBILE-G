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
import { daftarAlat } from "@/Data/alat";
import { supabase } from "@/lib/supabase";
import type { Alat } from "@/Types/alat";

const ALAT_STORAGE_KEY = "katalog_alat_v1";
const ALAT_BROADCAST_CHANNEL = "sewa_alat_katalog_sync";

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
  refreshAlat: () => Promise<void>;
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

async function readStoredAlat(): Promise<Alat[] | null> {
  try {
    const raw =
      Platform.OS === "web"
        ? typeof localStorage !== "undefined"
          ? localStorage.getItem(ALAT_STORAGE_KEY)
          : null
        : await SecureStore.getItemAsync(ALAT_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Alat[]) : null;
  } catch {
    return null;
  }
}

async function saveStoredAlat(items: Alat[]): Promise<void> {
  try {
    const serialized = JSON.stringify(items);
    if (Platform.OS === "web") {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(ALAT_STORAGE_KEY, serialized);
      }
      return;
    }
    await SecureStore.setItemAsync(ALAT_STORAGE_KEY, serialized);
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
  const { session } = useAuth();
  const [alatList, setAlatList] = useState<Alat[]>(daftarAlat);
  const [isLoadingAlat, setIsLoadingAlat] = useState(true);
  const [alatError, setAlatError] = useState<string | null>(null);

  const persistCache = useCallback(async (next: Alat[]) => {
    setAlatList(next);
    await saveStoredAlat(next);
  }, []);

  const refreshAlat = useCallback(async () => {
    setAlatError(null);
    try {
      const { data, error } = await supabase
        .from("alat")
        .select("id, nama, kategori, harga_sewa, stok, deskripsi, gambar")
        .order("id", { ascending: false });

      if (error) throw error;

      const mapped = ((data ?? []) as AlatRow[]).map(mapRowToAlat);
      await persistCache(mapped);
    } catch (error: unknown) {
      setAlatError(
        formatSupabaseError(error, "Gagal mengambil katalog alat dari server.")
          .message,
      );
    } finally {
      setIsLoadingAlat(false);
    }
  }, [persistCache]);

  useEffect(() => {
    let isMounted = true;
    void readStoredAlat().then((stored) => {
      if (isMounted && stored && stored.length > 0) {
        setAlatList(stored);
      }
    });
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    void refreshAlat();
  }, [refreshAlat, session?.user.id]);

  useEffect(() => {
    const channel = supabase
      .channel("alat-realtime-sync")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "alat" },
        () => {
          void refreshAlat();
        },
      )
      .subscribe();

    const appStateSub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        void refreshAlat();
      }
    });

    const handleVisibility = () => {
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "visible"
      ) {
        void refreshAlat();
      }
    };

    let bc: BroadcastChannel | null = null;
    if (Platform.OS === "web" && typeof BroadcastChannel !== "undefined") {
      bc = new BroadcastChannel(ALAT_BROADCAST_CHANNEL);
      bc.onmessage = () => {
        void refreshAlat();
      };
    }

    if (Platform.OS === "web" && typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibility);
    }

    return () => {
      void supabase.removeChannel(channel);
      appStateSub.remove();
      bc?.close();
      if (Platform.OS === "web" && typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", handleVisibility);
      }
    };
  }, [refreshAlat]);

  async function addAlat(input: AlatInput) {
    const { data, error } = await supabase
      .from("alat")
      .insert({
        nama: input.nama,
        kategori: input.kategori,
        harga_sewa: input.hargaSewa,
        stok: input.stok,
        deskripsi: input.deskripsi,
        gambar: input.gambar,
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
    await persistCache([
      created,
      ...alatList.filter((item) => item.id !== created.id),
    ]);
    broadcastAlatSync();
  }

  async function updateAlat(id: number, input: AlatInput) {
    const { data, error } = await supabase
      .from("alat")
      .update({
        nama: input.nama,
        kategori: input.kategori,
        harga_sewa: input.hargaSewa,
        stok: input.stok,
        deskripsi: input.deskripsi,
        gambar: input.gambar,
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
    await persistCache(
      alatList.map((item) => (item.id === id ? updated : item)),
    );
    broadcastAlatSync();
  }

  async function deleteAlat(id: number) {
    const { error } = await supabase.from("alat").delete().eq("id", id);

    if (error) {
      throw formatSupabaseError(
        error,
        "Gagal menghapus alat dari database Supabase.",
      );
    }

    await persistCache(alatList.filter((item) => item.id !== id));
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

    await persistCache([]);
    broadcastAlatSync();
  }

  return (
    <AlatContext.Provider
      value={{
        alatList,
        isLoadingAlat,
        alatError,
        refreshAlat,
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
