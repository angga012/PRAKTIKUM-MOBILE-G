import * as DocumentPicker from "expo-document-picker";
import { Platform } from "react-native";

export type PickedImage = {
  uri: string;
  name: string;
  mimeType?: string;
  size?: number;
};

export type PickedFile = PickedImage;

export type PickImageOptions = {
  maxDimension?: number;
  quality?: number;
};

const MAX_CHAT_FILE_BYTES = 2.5 * 1024 * 1024;

async function compressDataUrlOnWeb(
  dataUrl: string,
  maxDimension: number,
  quality: number,
): Promise<string> {
  if (
    Platform.OS !== "web" ||
    typeof document === "undefined" ||
    typeof window === "undefined" ||
    !dataUrl.startsWith("data:image/")
  ) {
    return dataUrl;
  }

  return new Promise<string>((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      try {
        const width = img.naturalWidth || img.width;
        const height = img.naturalHeight || img.height;
        if (!width || !height) {
          resolve(dataUrl);
          return;
        }
        const scale = Math.min(1, maxDimension / Math.max(width, height));
        const targetW = Math.max(1, Math.round(width * scale));
        const targetH = Math.max(1, Math.round(height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const compressed = canvas.toDataURL("image/jpeg", quality);
        resolve(
          compressed && compressed.length < dataUrl.length
            ? compressed
            : dataUrl,
        );
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

async function readBlobAsDataUrl(
  blob: Blob,
  errorMessage: string,
): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error(errorMessage));
    reader.readAsDataURL(blob);
  });
}

async function pickDocumentAsset(
  type: string,
  errorMessage: string,
  maxBytes?: number,
): Promise<PickedFile | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type,
    copyToCacheDirectory: true,
  });
  if (result.canceled || !result.assets?.[0]) return null;

  const asset = result.assets[0];
  const fileSize = asset.size ?? asset.file?.size;
  if (maxBytes && typeof fileSize === "number" && fileSize > maxBytes) {
    throw new Error("Ukuran file maksimal 2,5 MB.");
  }

  if (
    Platform.OS === "web" &&
    asset.file &&
    typeof FileReader !== "undefined"
  ) {
    const dataUrl = await readBlobAsDataUrl(asset.file as Blob, errorMessage);
    return {
      uri: dataUrl || asset.uri,
      name: asset.name,
      mimeType: asset.mimeType,
      size: fileSize,
    };
  }

  if (typeof FileReader !== "undefined") {
    try {
      const response = await fetch(asset.uri);
      const blob = await response.blob();
      if (maxBytes && blob.size > maxBytes) {
        throw new Error("Ukuran file maksimal 2,5 MB.");
      }
      const dataUrl = await readBlobAsDataUrl(blob, errorMessage);
      if (dataUrl.startsWith("data:")) {
        return {
          uri: dataUrl,
          name: asset.name,
          mimeType: asset.mimeType ?? blob.type,
          size: fileSize ?? blob.size,
        };
      }
    } catch (error) {
      if (error instanceof Error && error.message.includes("maksimal")) {
        throw error;
      }
      // Gunakan URI lokal jika konversi tidak tersedia
    }
  }

  return {
    uri: asset.uri,
    name: asset.name,
    mimeType: asset.mimeType,
    size: fileSize,
  };
}

export async function pickImageFile(
  options?: PickImageOptions,
): Promise<PickedImage | null> {
  const picked = await pickDocumentAsset(
    "image/*",
    "Gagal membaca file gambar.",
  );
  if (!picked) return null;

  if (options?.maxDimension) {
    const compressedUri = await compressDataUrlOnWeb(
      picked.uri,
      options.maxDimension,
      options.quality ?? 0.78,
    );
    return {
      ...picked,
      uri: compressedUri,
    };
  }

  return picked;
}

export async function pickDocumentFile(): Promise<PickedFile | null> {
  return pickDocumentAsset(
    "*/*",
    "Gagal membaca file dokumen.",
    MAX_CHAT_FILE_BYTES,
  );
}
