import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const CHUNK_SIZE = 1500;
const CHUNK_MARKER = "chunks:v1:";
const MAX_CHUNKS = 8;

const memoryCache = new Map<string, string>();
const pendingTimers = new Map<string, ReturnType<typeof setTimeout>>();

function sanitizeKey(key: string): string {
  return key.replace(/[^a-zA-Z0-9._-]/g, "_");
}

async function readSecureChunked(safeKey: string): Promise<string | null> {
  try {
    const raw = await SecureStore.getItemAsync(safeKey);
    if (!raw) return null;
    if (!raw.startsWith(CHUNK_MARKER)) return raw;

    const count = Number(raw.slice(CHUNK_MARKER.length));
    if (!Number.isSafeInteger(count) || count < 1 || count > MAX_CHUNKS) {
      return null;
    }
    const parts = await Promise.all(
      Array.from({ length: count }, (_, idx) =>
        SecureStore.getItemAsync(`${safeKey}.chunk.${idx}`),
      ),
    );
    if (parts.some((p) => p === null)) return null;
    return parts.join("");
  } catch {
    return null;
  }
}

async function writeSecureChunked(safeKey: string, value: string): Promise<void> {
  try {
    if (value.length <= CHUNK_SIZE) {
      await SecureStore.setItemAsync(safeKey, value);
      return;
    }

    const totalChunks = Math.ceil(value.length / CHUNK_SIZE);
    if (totalChunks > MAX_CHUNKS) {
      // Hindari ratusan penulisan SecureStore terenkripsi yang memperlambat aplikasi
      return;
    }

    const chunks: string[] = [];
    for (let i = 0; i < value.length; i += CHUNK_SIZE) {
      chunks.push(value.slice(i, i + CHUNK_SIZE));
    }

    await Promise.all(
      chunks.map((chunk, idx) =>
        SecureStore.setItemAsync(`${safeKey}.chunk.${idx}`, chunk),
      ),
    );
    await SecureStore.setItemAsync(safeKey, `${CHUNK_MARKER}${chunks.length}`);
  } catch {
    // Abaikan error penyimpanan lokal agar UI tetap responsif
  }
}

export async function readFastCache(key: string): Promise<string | null> {
  const safeKey = sanitizeKey(key);
  const inMemory = memoryCache.get(safeKey);
  if (inMemory !== undefined) return inMemory;

  try {
    if (Platform.OS === "web") {
      const value =
        typeof localStorage !== "undefined"
          ? localStorage.getItem(safeKey)
          : null;
      if (value !== null) memoryCache.set(safeKey, value);
      return value;
    }

    const value = await readSecureChunked(safeKey);
    if (value !== null) memoryCache.set(safeKey, value);
    return value;
  } catch {
    return null;
  }
}

/**
 * Menyimpan cache ke memori secara instan dan menjadwalkan penulisan disk
 * di latar belakang (non-blocking) agar aksi user tidak tertahan.
 */
export function writeFastCache(key: string, value: string | null): void {
  const safeKey = sanitizeKey(key);

  if (value === null) {
    memoryCache.delete(safeKey);
  } else {
    memoryCache.set(safeKey, value);
  }

  const prevTimer = pendingTimers.get(safeKey);
  if (prevTimer) {
    clearTimeout(prevTimer);
  }

  const timer = setTimeout(() => {
    pendingTimers.delete(safeKey);
    if (Platform.OS === "web") {
      try {
        if (typeof localStorage === "undefined") return;
        if (value === null) localStorage.removeItem(safeKey);
        else localStorage.setItem(safeKey, value);
      } catch {
        // Abaikan quota error
      }
      return;
    }

    if (value === null) {
      void SecureStore.deleteItemAsync(safeKey).catch(() => undefined);
      return;
    }

    void writeSecureChunked(safeKey, value);
  }, 150);

  pendingTimers.set(safeKey, timer);
}
