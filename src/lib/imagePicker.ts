import * as DocumentPicker from "expo-document-picker";
import { Platform } from "react-native";

export type PickedImage = {
  uri: string;
  name: string;
};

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
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? asset.uri));
      reader.onerror = () => reject(new Error("Gagal membaca file gambar."));
      reader.readAsDataURL(asset.file as Blob);
    });
    return { uri: dataUrl, name: asset.name };
  }

  return { uri: asset.uri, name: asset.name };
}
