import { supabase } from "@/lib/supabase";

const MEDIA_BUCKET = "media";

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/heic": "heic",
  "application/pdf": "pdf",
  "text/plain": "txt",
  "application/zip": "zip",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
    "docx",
};

const EXT_TO_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  heic: "image/heic",
  pdf: "application/pdf",
  txt: "text/plain",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

const BASE64_CHARS =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function decodeBase64ToBytes(base64: string): Uint8Array {
  const clean = base64.replace(/[^A-Za-z0-9+/=]/g, "");
  if (!clean) return new Uint8Array(0);

  if (typeof globalThis.atob === "function") {
    const binary = globalThis.atob(clean);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  let bufferLength = clean.length * 0.75;
  if (clean.endsWith("==")) bufferLength -= 2;
  else if (clean.endsWith("=")) bufferLength -= 1;

  const bytes = new Uint8Array(bufferLength);
  let p = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const encoded1 = BASE64_CHARS.indexOf(clean[i]);
    const encoded2 = BASE64_CHARS.indexOf(clean[i + 1]);
    const encoded3 = BASE64_CHARS.indexOf(clean[i + 2]);
    const encoded4 = BASE64_CHARS.indexOf(clean[i + 3]);

    bytes[p++] = (encoded1 << 2) | (encoded2 >> 4);
    if (encoded3 !== -1 && clean[i + 2] !== "=") {
      bytes[p++] = ((encoded2 & 15) << 4) | (encoded3 >> 2);
    }
    if (encoded4 !== -1 && clean[i + 3] !== "=") {
      bytes[p++] = ((encoded3 & 3) << 6) | encoded4;
    }
  }
  return bytes;
}

function guessExtension(mimeType: string, fileNameHint?: string): string {
  const normalizedMime = mimeType.split(";")[0].trim().toLowerCase();
  if (MIME_TO_EXT[normalizedMime]) {
    return MIME_TO_EXT[normalizedMime];
  }
  if (fileNameHint) {
    const match = fileNameHint.toLowerCase().match(/\.([a-z0-9]{2,6})$/);
    if (match?.[1]) return match[1];
  }
  return "bin";
}

function guessMimeFromHint(fileNameHint?: string): string {
  if (!fileNameHint) return "application/octet-stream";
  const match = fileNameHint.toLowerCase().match(/\.([a-z0-9]{2,6})$/);
  const ext = match?.[1];
  return ext && EXT_TO_MIME[ext]
    ? EXT_TO_MIME[ext]
    : "application/octet-stream";
}

/**
 * Mengunggah media lokal atau data URL ke bucket publik Supabase Storage ("media")
 * agar kolom tabel hanya menyimpan URL ringkas. Jika bucket/jaringan gagal,
 * nilai awal dikembalikan sebagai fallback agar fitur tetap berjalan.
 */
export async function uploadMediaToSupabase(
  uriOrDataUrl: string,
  folder: string,
  fileNameHint?: string,
): Promise<string> {
  const trimmed = uriOrDataUrl.trim();
  if (
    !trimmed ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://")
  ) {
    return trimmed;
  }

  try {
    let bytes: Uint8Array;
    let contentType = guessMimeFromHint(fileNameHint);

    if (trimmed.startsWith("data:")) {
      const commaIdx = trimmed.indexOf(",");
      if (commaIdx === -1) return trimmed;
      const meta = trimmed.slice(5, commaIdx);
      const base64Part = trimmed.slice(commaIdx + 1);
      const mimeMatch = meta.match(/^([^;]+)/);
      if (mimeMatch?.[1]) {
        contentType = mimeMatch[1];
      }
      if (!meta.includes(";base64")) {
        return trimmed;
      }
      bytes = decodeBase64ToBytes(base64Part);
    } else {
      const response = await fetch(trimmed);
      if (!response.ok) return trimmed;
      const headerType = response.headers.get("content-type");
      if (headerType) {
        contentType = headerType.split(";")[0].trim();
      }
      const buffer = await response.arrayBuffer();
      bytes = new Uint8Array(buffer);
    }

    if (bytes.byteLength === 0) return trimmed;

    const ext = guessExtension(contentType, fileNameHint);
    const safeFolder = folder.replace(/[^a-zA-Z0-9/_-]/g, "");
    const objectPath = `${safeFolder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

    const { error } = await supabase.storage
      .from(MEDIA_BUCKET)
      .upload(objectPath, bytes, {
        contentType,
        upsert: false,
      });

    if (error) {
      return trimmed;
    }

    const { data } = supabase.storage
      .from(MEDIA_BUCKET)
      .getPublicUrl(objectPath);
    return data.publicUrl || trimmed;
  } catch {
    return trimmed;
  }
}
