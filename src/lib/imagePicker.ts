import * as DocumentPicker from "expo-document-picker";
import type * as ImagePickerType from "expo-image-picker";
import { requireOptionalNativeModule } from "expo-modules-core";
import { Platform } from "react-native";

export type PickedImage = {
  uri: string;
  name: string;
  mimeType?: string;
  size?: number;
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

const LOGCAT_HINT =
  "Cek log Android dengan: adb logcat -s ReactNativeJS:V ImagePicker:V ExpoImagePicker:V DocumentPicker:V";

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/heic": "heic",
  "image/heif": "heif",
};

const EXT_TO_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  heic: "image/heic",
  heif: "image/heif",
};

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

function isPermissionError(message: string): boolean {
  return /permission|denied|izin|not authorized|eacces|securityexception/i.test(
    message,
  );
}

function isMissingNativeModuleError(message: string): boolean {
  return /cannot find native module|exponentimagepicker|native module.*null/i.test(
    message,
  );
}

function inferExtension(mimeType?: string | null, uri?: string): string {
  if (mimeType) {
    const normalized = mimeType.split(";")[0].trim().toLowerCase();
    if (MIME_TO_EXT[normalized]) {
      return MIME_TO_EXT[normalized];
    }
  }
  if (uri) {
    const cleanPath = uri.split("?")[0].split("#")[0];
    const match = cleanPath.toLowerCase().match(/\.([a-z0-9]{2,5})$/);
    if (match?.[1] && EXT_TO_MIME[match[1]]) {
      return match[1] === "jpeg" ? "jpg" : match[1];
    }
  }
  return "jpg";
}

function inferMimeType(
  fileName?: string | null,
  uri?: string,
  mimeType?: string | null,
): string | undefined {
  if (mimeType?.trim()) {
    return mimeType.split(";")[0].trim().toLowerCase();
  }
  const source = fileName || uri || "";
  const cleanPath = source.split("?")[0].split("#")[0];
  const match = cleanPath.toLowerCase().match(/\.([a-z0-9]{2,5})$/);
  const ext = match?.[1];
  return ext ? EXT_TO_MIME[ext] : undefined;
}

function buildPickedImage(
  sourceLabel: string,
  uri?: string | null,
  name?: string | null,
  mimeType?: string | null,
  size?: number | null,
): PickedImage | null {
  const cleanUri = typeof uri === "string" ? uri.trim() : "";
  if (!cleanUri) {
    console.warn(
      `[imagePicker] ${sourceLabel} tidak mengembalikan URI gambar yang valid. ${LOGCAT_HINT}`,
    );
    return null;
  }

  const resolvedMime = inferMimeType(name, cleanUri, mimeType);
  const ext = inferExtension(resolvedMime, cleanUri);
  const cleanName = name?.trim() || `image-${Date.now()}.${ext}`;
  const resolvedSize =
    typeof size === "number" && Number.isFinite(size) && size >= 0
      ? size
      : undefined;

  return {
    uri: cleanUri,
    name: cleanName,
    mimeType: resolvedMime,
    size: resolvedSize,
  };
}

function loadImagePickerModule(): typeof ImagePickerType | null {
  try {
    if (!requireOptionalNativeModule("ExponentImagePicker")) {
      return null;
    }
    // Dimuat secara lazy agar APK lama tanpa native module expo-image-picker tidak crash saat startup.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require("expo-image-picker") as typeof ImagePickerType;
  } catch (error: unknown) {
    const message = getErrorMessage(error);
    console.warn(
      `[imagePicker] Modul native expo-image-picker belum tersedia (${message}). Beralih ke DocumentPicker. ${LOGCAT_HINT}`,
    );
    return null;
  }
}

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

async function pickImageWithDocumentPicker(
  options?: PickImageOptions,
): Promise<PickedImage | null> {
  try {
    const result = await DocumentPicker.getDocumentAsync({
      type: "image/*",
      copyToCacheDirectory: true,
    });

    if (result.canceled) {
      console.info(
        "[imagePicker] Pemilihan gambar dibatalkan oleh pengguna (DocumentPicker).",
      );
      return null;
    }

    const asset = result.assets?.[0];
    if (!asset) {
      console.warn(
        `[imagePicker] DocumentPicker tidak mengembalikan asset gambar. ${LOGCAT_HINT}`,
      );
      return null;
    }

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
      return buildPickedImage(
        "DocumentPicker(web)",
        compressed,
        asset.name,
        "image/jpeg",
        asset.size,
      );
    }

    return buildPickedImage(
      "DocumentPicker",
      asset.uri,
      asset.name,
      asset.mimeType,
      asset.size,
    );
  } catch (error: unknown) {
    const message = getErrorMessage(error);
    if (isPermissionError(message)) {
      console.error(
        `[imagePicker] Izin ditolak saat membuka DocumentPicker: ${message}. ${LOGCAT_HINT}`,
      );
    } else {
      console.error(
        `[imagePicker] DocumentPicker gagal membuka pemilih gambar: ${message}. ${LOGCAT_HINT}`,
      );
    }
    return null;
  }
}

export async function pickImageFile(
  options?: PickImageOptions,
): Promise<PickedImage | null> {
  if (Platform.OS === "web") {
    return pickImageWithDocumentPicker(options);
  }

  const ImagePicker = loadImagePickerModule();
  if (ImagePicker) {
    try {
      const normalizedQuality = Math.min(
        1,
        Math.max(0.1, options?.quality ?? 0.85),
      );
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: false,
        allowsMultipleSelection: false,
        quality: normalizedQuality,
        ...(Platform.OS === "android"
          ? { defaultTab: "photos" as const, legacy: false }
          : {}),
      });

      if (result.canceled) {
        console.info(
          "[imagePicker] Pemilihan gambar dibatalkan oleh pengguna (Photo Picker).",
        );
        return null;
      }

      const asset = result.assets?.[0];
      if (!asset) {
        console.warn(
          `[imagePicker] Photo Picker tidak mengembalikan asset gambar. ${LOGCAT_HINT}`,
        );
        return null;
      }

      return buildPickedImage(
        "Photo Picker",
        asset.uri,
        asset.fileName,
        asset.mimeType,
        asset.fileSize,
      );
    } catch (error: unknown) {
      const message = getErrorMessage(error);
      if (isMissingNativeModuleError(message)) {
        console.warn(
          `[imagePicker] Native module expo-image-picker tidak ditemukan di build ini (${message}). Beralih ke DocumentPicker sebagai fallback. ${LOGCAT_HINT}`,
        );
      } else if (isPermissionError(message)) {
        console.error(
          `[imagePicker] Error izin saat membuka Photo Picker: ${message}. Beralih ke DocumentPicker sebagai fallback. ${LOGCAT_HINT}`,
        );
      } else {
        console.error(
          `[imagePicker] Gagal membuka Photo Picker: ${message}. Beralih ke DocumentPicker sebagai fallback. ${LOGCAT_HINT}`,
        );
      }
    }
  }

  return pickImageWithDocumentPicker(options);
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
