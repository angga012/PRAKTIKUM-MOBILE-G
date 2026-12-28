import * as SecureStore from "expo-secure-store";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type PropsWithChildren,
} from "react";
import { Platform } from "react-native";

const PESANAN_STORAGE_KEY = "pesanan_sewa_v1";
const QRIS_STORAGE_KEY = "qris_image_v1";

export type StatusSewa =
  | "Menunggu Verifikasi"
  | "Disewa"
  | "Selesai"
  | "Ditolak";

export type PesananSewa = {
  id: number;
  alatId: number;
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

type CreatePesananInput = Omit<PesananSewa, "id" | "status" | "createdAt">;

type SewaContextValue = {
  qrisImage: string | null;
  pesananList: PesananSewa[];
  setQrisImage: (uri: string | null) => Promise<void>;
  createPesanan: (input: CreatePesananInput) => Promise<PesananSewa>;
  updateStatusPesanan: (id: number, status: StatusSewa) => Promise<void>;
  clearPesanan: () => Promise<void>;
};

const SewaContext = createContext<SewaContextValue | null>(null);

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

export function SewaProvider({ children }: PropsWithChildren) {
  const [qrisImage, setQrisImageState] = useState<string | null>(null);
  const [pesananList, setPesananList] = useState<PesananSewa[]>([]);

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

  async function setQrisImage(uri: string | null) {
    setQrisImageState(uri);
    await writeStorage(QRIS_STORAGE_KEY, uri);
  }

  async function persistPesanan(next: PesananSewa[]) {
    setPesananList(next);
    await writeStorage(PESANAN_STORAGE_KEY, JSON.stringify(next));
  }

  async function createPesanan(input: CreatePesananInput): Promise<PesananSewa> {
    const newOrder: PesananSewa = {
      ...input,
      id: Date.now(),
      status: "Menunggu Verifikasi",
      createdAt: new Date().toLocaleString("id-ID"),
    };
    await persistPesanan([newOrder, ...pesananList]);
    return newOrder;
  }

  async function updateStatusPesanan(id: number, status: StatusSewa) {
    const next = pesananList.map((item) =>
      item.id === id ? { ...item, status } : item,
    );
    await persistPesanan(next);
  }

  async function clearPesanan() {
    await persistPesanan([]);
  }

  return (
    <SewaContext.Provider
      value={{
        qrisImage,
        pesananList,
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
