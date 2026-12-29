import * as DocumentPicker from "expo-document-picker";
import { Platform } from "react-native";

export type PickedImage = {
  uri: string;
  name: string;
};

export type PickedDocument = {
  uri: string;
  name: string;
  mimeType?: string;
  size?: number;
};

export type PickImageOptions = {
  maxDimension?: number;
  quality?: number;
};

function compressWebImage(
  file: Blob,
  maxDim = 800,
  quality = 0.72,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca file gambar."));
    reader.onload = () => {
      const rawDataUrl = String(reader.result ?? "");
      if (typeof document === "undefined" || typeof Image === "undefined") {
        resolve(rawDataUrl);
        return;
      }

      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = () => resolve(rawDataUrl);
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export async function pickImageFile(
  options?: PickImageOptions,
): Promise<PickedImage | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: "image/*",
    copyToCacheDirectory: true,
  });
  if (result.canceled || !result.assets?.[0]) return null;

  const asset = result.assets[0];

  if (
    Platform.OS === "web" &&
    asset.file &&
    typeof FileReader !== "undefined"
  ) {
    const compressed = await compressWebImage(
      asset.file as Blob,
      options?.maxDimension ?? 800,
      options?.quality ?? 0.72,
    );
    return { uri: compressed, name: asset.name };
  }

  return { uri: asset.uri, name: asset.name };
}

export async function pickDocumentFile(): Promise<PickedDocument | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: "*/*",
    copyToCacheDirectory: true,
  });
  if (result.canceled || !result.assets?.[0]) return null;

  const asset = result.assets[0];

  if (
    Platform.OS === "web" &&
    asset.file &&
    typeof FileReader !== "undefined"
  ) {
    const uri = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? asset.uri));
      reader.onerror = () => reject(new Error("Gagal membaca file dokumen."));
      reader.readAsDataURL(asset.file as Blob);
    });
    return {
      uri,
      name: asset.name,
      mimeType: asset.mimeType,
      size: asset.size,
    };
  }

  return {
    uri: asset.uri,
    name: asset.name,
    mimeType: asset.mimeType,
    size: asset.size,
  };
}
