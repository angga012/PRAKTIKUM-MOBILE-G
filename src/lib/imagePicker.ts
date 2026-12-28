import * as DocumentPicker from "expo-document-picker";
import { Platform } from "react-native";

export type PickedImage = {
  uri: string;
  name: string;
};

async function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Gagal membaca file gambar."));
    reader.readAsDataURL(blob);
  });
}

export async function pickImageFile(): Promise<PickedImage | null> {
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
    const dataUrl = await readBlobAsDataUrl(asset.file as Blob);
    return { uri: dataUrl || asset.uri, name: asset.name };
  }

  if (typeof FileReader !== "undefined") {
    try {
      const response = await fetch(asset.uri);
      const blob = await response.blob();
      const dataUrl = await readBlobAsDataUrl(blob);
      if (dataUrl.startsWith("data:")) {
        return { uri: dataUrl, name: asset.name };
      }
    } catch {
      // Gunakan URI lokal jika konversi tidak tersedia
    }
  }

  return { uri: asset.uri, name: asset.name };
}
