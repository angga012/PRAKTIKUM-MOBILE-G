import * as SecureStore from "expo-secure-store";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type PropsWithChildren,
} from "react";
import { Platform } from "react-native";

import { daftarAlat } from "@/Data/alat";
import type { Alat } from "@/Types/alat";

const ALAT_STORAGE_KEY = "katalog_alat_v1";

type AlatInput = Omit<Alat, "id">;

type AlatContextValue = {
  alatList: Alat[];
  addAlat: (input: AlatInput) => Promise<void>;
  updateAlat: (id: number, input: AlatInput) => Promise<void>;
  deleteAlat: (id: number) => Promise<void>;
  resetAlat: () => Promise<void>;
};

const AlatContext = createContext<AlatContextValue | null>(null);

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
    // Abaikan error penyimpanan agar UI tetap responsif
  }
}

export function AlatProvider({ children }: PropsWithChildren) {
  const [alatList, setAlatList] = useState<Alat[]>(daftarAlat);

  useEffect(() => {
    let isMounted = true;
    void readStoredAlat().then((stored) => {
      if (isMounted && stored) {
        setAlatList(stored);
      }
    });
    return () => {
      isMounted = false;
    };
  }, []);

  async function persist(next: Alat[]) {
    setAlatList(next);
    await saveStoredAlat(next);
  }

  async function addAlat(input: AlatInput) {
    const maxId = alatList.reduce((max, item) => Math.max(max, item.id), 0);
    const newItem: Alat = {
      id: maxId + 1,
      ...input,
    };
    await persist([newItem, ...alatList]);
  }

  async function updateAlat(id: number, input: AlatInput) {
    const next = alatList.map((item) =>
      item.id === id ? { id, ...input } : item,
    );
    await persist(next);
  }

  async function deleteAlat(id: number) {
    const next = alatList.filter((item) => item.id !== id);
    await persist(next);
  }

  async function resetAlat() {
    await persist([]);
  }

  return (
    <AlatContext.Provider
      value={{ alatList, addAlat, updateAlat, deleteAlat, resetAlat }}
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
