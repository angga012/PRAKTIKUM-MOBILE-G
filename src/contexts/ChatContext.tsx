import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import { AppState, Platform } from "react-native";

import { useAlat } from "@/contexts/AlatContext";
import { useAuth } from "@/contexts/AuthContexts";
import { useNotifications } from "@/contexts/NotificationContext";
import { readFastCache, writeFastCache } from "@/lib/fastCache";
import { uploadMediaToSupabase } from "@/lib/mediaStorage";
import { supabase } from "@/lib/supabase";

const CHAT_STORAGE_KEY = "chat_pesan_v1";
const CHAT_BROADCAST_CHANNEL = "sewa_alat_chat_sync";
const REFRESH_COOLDOWN_MS = 5000;
const PROFILE_DIR_COOLDOWN_MS = 30000;
const CHAT_FETCH_LIMIT = 250;

export type ChatAttachmentType = "image" | "file" | "location";

export type ChatAttachment = {
  type: ChatAttachmentType;
  url?: string;
  name?: string;
  latitude?: number;
  longitude?: number;
};

export type ChatMessage = {
  id: string;
  targetKey: string;
  alatId: number;
  alatNama: string;
  threadUserId: string | null;
  threadUserName: string;
  threadUserEmail: string;
  senderRole: "user" | "admin";
  senderName: string;
  message: string;
  attachmentType?: ChatAttachmentType;
  attachmentUrl?: string;
  attachmentName?: string;
  latitude?: number;
  longitude?: number;
  createdAtIso: string;
  timeLabel: string;
};

export type ChatThread = {
  threadKey: string;
  targetKey: string;
  alatId: number;
  alatNama: string;
  threadUserEmail: string;
  threadUserId: string | null;
  threadUserName: string;
  messages: ChatMessage[];
  lastMessage: ChatMessage;
};

type ProfileDirectoryEntry = {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  role: string;
};

type ChatRow = {
  id: string;
  target_key: string;
  alat_id: number | null;
  alat_nama: string;
  thread_user_id: string | null;
  thread_user_name: string;
  thread_user_email: string;
  sender_role: "user" | "admin";
  sender_name: string;
  message: string;
  attachment_type: ChatAttachmentType | null;
  attachment_url: string | null;
  attachment_name: string | null;
  latitude: number | null;
  longitude: number | null;
  created_at: string;
};

type SendUserMessageInput = {
  targetKey: string;
  alatId: number;
  alatNama: string;
  message: string;
  attachment?: ChatAttachment;
};

type SendAdminReplyInput = {
  targetKey: string;
  alatId: number;
  alatNama: string;
  threadUserId: string | null;
  threadUserName: string;
  threadUserEmail: string;
  message: string;
  attachment?: ChatAttachment;
};

type ChatContextValue = {
  messages: ChatMessage[];
  adminAvatarUrl: string | null;
  adminDisplayName: string;
  refreshChat: (force?: boolean) => Promise<void>;
  getAvatarForUser: (
    userId?: string | null,
    email?: string | null,
  ) => string | null;
  getAllThreads: () => ChatThread[];
  getThreadsForTool: (targetKey: string) => ChatThread[];
  getMessagesForUserThread: (
    targetKey: string,
    userEmail: string,
    userId?: string | null,
  ) => ChatMessage[];
  sendUserMessage: (input: SendUserMessageInput) => Promise<void>;
  sendAdminReply: (input: SendAdminReplyInput) => Promise<void>;
};

const ChatContext = createContext<ChatContextValue | null>(null);

const CHAT_SELECT_FIELDS =
  "id, target_key, alat_id, alat_nama, thread_user_id, thread_user_name, thread_user_email, sender_role, sender_name, message, attachment_type, attachment_url, attachment_name, latitude, longitude, created_at";
const LEGACY_CHAT_SELECT_FIELDS =
  "id, target_key, alat_id, alat_nama, thread_user_id, thread_user_name, thread_user_email, sender_role, sender_name, message, created_at";

function formatTimeLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Baru saja";
  return date.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function mapRowToChat(row: ChatRow): ChatMessage {
  return {
    id: row.id,
    targetKey: row.target_key,
    alatId: row.alat_id ?? 0,
    alatNama: row.alat_nama,
    threadUserId: row.thread_user_id,
    threadUserName: row.thread_user_name,
    threadUserEmail: row.thread_user_email,
    senderRole: row.sender_role,
    senderName: row.sender_name,
    message: row.message,
    attachmentType: row.attachment_type ?? undefined,
    attachmentUrl: row.attachment_url ?? undefined,
    attachmentName: row.attachment_name ?? undefined,
    latitude: row.latitude ?? undefined,
    longitude: row.longitude ?? undefined,
    createdAtIso: row.created_at,
    timeLabel: formatTimeLabel(row.created_at),
  };
}

export function getChatPreviewText(msg: ChatMessage): string {
  if (msg.attachmentType === "image") {
    return msg.message.trim() || "Mengirim gambar";
  }
  if (msg.attachmentType === "file") {
    return msg.attachmentName
      ? `File: ${msg.attachmentName}`
      : msg.message.trim() || "Mengirim file";
  }
  if (msg.attachmentType === "location") {
    return "Membagikan lokasi";
  }
  return msg.message;
}

function getThreadIdentityKey(
  threadUserId: string | null | undefined,
  threadUserEmail: string,
): string {
  if (threadUserId) return `uid:${threadUserId}`;
  return `email:${threadUserEmail.trim().toLowerCase()}`;
}

function isMissingColumnError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const record = error as { code?: unknown; message?: unknown };
  const code = typeof record.code === "string" ? record.code : "";
  const message = typeof record.message === "string" ? record.message : "";
  return (
    code === "42703" ||
    code === "PGRST204" ||
    message.includes("attachment_type") ||
    message.includes("schema cache") ||
    (message.includes("column") && message.includes("does not exist"))
  );
}

function isMissingTableError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const record = error as { code?: unknown; message?: unknown };
  const code = typeof record.code === "string" ? record.code : "";
  const message = typeof record.message === "string" ? record.message : "";
  return (
    code === "PGRST205" ||
    code === "42P01" ||
    message.includes("Could not find the table") ||
    message.includes("does not exist")
  );
}

function mergeChatById(
  remote: ChatMessage[],
  local: ChatMessage[],
): ChatMessage[] {
  const map = new Map<string, ChatMessage>();
  for (const item of local) {
    map.set(item.id, item);
  }
  for (const item of remote) {
    map.set(item.id, item);
  }
  return Array.from(map.values()).sort((a, b) =>
    a.createdAtIso.localeCompare(b.createdAtIso),
  );
}

function postChatBroadcast() {
  if (Platform.OS !== "web" || typeof BroadcastChannel === "undefined") return;
  try {
    const bc = new BroadcastChannel(CHAT_BROADCAST_CHANNEL);
    bc.postMessage({ ts: Date.now() });
    bc.close();
  } catch {
    // Abaikan jika BroadcastChannel tidak didukung
  }
}

export function ChatProvider({ children }: PropsWithChildren) {
  const { isAdmin, profile, session } = useAuth();
  const { alatList } = useAlat();
  const { pushInAppNotification, sendRemoteNotificationToTarget } =
    useNotifications();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [profileEntries, setProfileEntries] = useState<ProfileDirectoryEntry[]>(
    [],
  );

  const resolvedMessages = useMemo(() => {
    if (alatList.length === 0) return messages;
    const alatNameMap = new Map(alatList.map((item) => [item.id, item.nama]));
    return messages.map((msg) => {
      if (msg.targetKey.startsWith("api-")) return msg;
      const liveNama = alatNameMap.get(msg.alatId);
      if (!liveNama || liveNama === msg.alatNama) return msg;
      return { ...msg, alatNama: liveNama };
    });
  }, [alatList, messages]);

  const messagesRef = useRef<ChatMessage[]>([]);
  const hasLoadedRemoteRef = useRef(false);
  const inFlightIdsRef = useRef<Set<string>>(new Set());
  const refreshSeqRef = useRef(0);
  const lastChatFetchAtRef = useRef(0);
  const lastProfileFetchAtRef = useRef(0);
  const inFlightRefreshRef = useRef<Promise<void> | null>(null);

  const refreshProfileDirectory = useCallback(
    async (force = false) => {
      if (!session) return;
      if (
        !force &&
        lastProfileFetchAtRef.current > 0 &&
        Date.now() - lastProfileFetchAtRef.current < PROFILE_DIR_COOLDOWN_MS
      ) {
        return;
      }
      try {
        const { data, error } = await supabase
          .from("profiles")
          .select("id, email, name, avatar_url, role");

        if (!error && Array.isArray(data)) {
          lastProfileFetchAtRef.current = Date.now();
          const mapped: ProfileDirectoryEntry[] = data.map((row) => ({
            id: String(row.id ?? ""),
            email: String(row.email ?? "").trim().toLowerCase(),
            name: typeof row.name === "string" ? row.name.trim() : "",
            avatarUrl:
              typeof row.avatar_url === "string" &&
              row.avatar_url.trim().length > 0
                ? row.avatar_url.trim()
                : null,
            role: typeof row.role === "string" ? row.role : "user",
          }));
          setProfileEntries(mapped);
        }
      } catch {
        // Abaikan jika gagal memuat direktori profil
      }
    },
    [session],
  );

  const persistMessages = useCallback((next: ChatMessage[]) => {
    messagesRef.current = next;
    setMessages(next);
    // Hindari menyimpan data URL gambar besar ke cache agar penyimpanan tetap ringan
    const cacheSafe = next.slice(-80).map((m) =>
      m.attachmentUrl &&
      m.attachmentUrl.startsWith("data:") &&
      m.attachmentUrl.length > 2048
        ? { ...m, attachmentUrl: undefined }
        : m,
    );
    writeFastCache(CHAT_STORAGE_KEY, JSON.stringify(cacheSafe));
  }, []);

  const notifyNewMessages = useCallback(
    (nextList: ChatMessage[]) => {
      if (!hasLoadedRemoteRef.current || !session) return;
      const prevIds = new Set(messagesRef.current.map((m) => m.id));
      const currentEmail = session.user.email?.toLowerCase() ?? "";
      const currentUid = session.user.id;

      for (const msg of nextList) {
        if (prevIds.has(msg.id)) continue;
        const detailParams: Record<string, string> = msg.targetKey.startsWith(
          "api-",
        )
          ? { id: String(msg.alatId), source: "api", tab: "chat" }
          : { id: String(msg.alatId), tab: "chat" };

        if (isAdmin && msg.senderRole === "user") {
          void pushInAppNotification({
            type: "system",
            title: `Chat dari ${msg.senderName}`,
            body: `${msg.alatNama}: ${getChatPreviewText(msg)}`,
            route: "/detail",
            params: detailParams,
          });
        } else if (
          !isAdmin &&
          msg.senderRole === "admin" &&
          (msg.threadUserId === currentUid ||
            msg.threadUserEmail.toLowerCase() === currentEmail)
        ) {
          void pushInAppNotification({
            type: "system",
            title: "Pesan Baru dari Admin",
            body: `${msg.alatNama}: ${getChatPreviewText(msg)}`,
            route: "/detail",
            params: detailParams,
          });
        }
      }
    },
    [isAdmin, pushInAppNotification, session],
  );

  const refreshChat = useCallback(
    async (force = false) => {
      if (!session) return;
      if (inFlightRefreshRef.current) {
        return inFlightRefreshRef.current;
      }
      if (
        !force &&
        lastChatFetchAtRef.current > 0 &&
        Date.now() - lastChatFetchAtRef.current < REFRESH_COOLDOWN_MS
      ) {
        return;
      }

      void refreshProfileDirectory(force);
      const seq = ++refreshSeqRef.current;

      const task = (async () => {
        try {
          let { data, error } = await supabase
            .from("chat_pesan")
            .select(CHAT_SELECT_FIELDS)
            .order("created_at", { ascending: false })
            .limit(CHAT_FETCH_LIMIT);

          if (error && isMissingColumnError(error)) {
            const legacyRes = await supabase
              .from("chat_pesan")
              .select(LEGACY_CHAT_SELECT_FIELDS)
              .order("created_at", { ascending: false })
              .limit(CHAT_FETCH_LIMIT);
            data = legacyRes.data as typeof data;
            error = legacyRes.error;
          }

          if (seq !== refreshSeqRef.current) return;

          if (!error && Array.isArray(data)) {
            lastChatFetchAtRef.current = Date.now();
            const remote = (data as ChatRow[])
              .map(mapRowToChat)
              .reverse();
            // Pertahankan pesan yang sedang dalam proses pengiriman agar tidak hilang saat refresh berjalan bersamaan
            const pendingLocal = messagesRef.current.filter((m) =>
              inFlightIdsRef.current.has(m.id),
            );
            const merged = mergeChatById(remote, pendingLocal);
            notifyNewMessages(merged);
            persistMessages(merged);
            hasLoadedRemoteRef.current = true;
          } else if (error && !isMissingTableError(error)) {
            console.warn("Gagal memuat chat dari Supabase:", error.message);
          }
        } catch {
          // Gunakan cache lokal jika offline
        } finally {
          inFlightRefreshRef.current = null;
        }
      })();

      inFlightRefreshRef.current = task;
      return task;
    },
    [notifyNewMessages, persistMessages, refreshProfileDirectory, session],
  );

  useEffect(() => {
    let isMounted = true;
    void readFastCache(CHAT_STORAGE_KEY).then((stored) => {
      if (!isMounted || hasLoadedRemoteRef.current || !stored) return;
      try {
        const parsed: unknown = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          const list = parsed as ChatMessage[];
          messagesRef.current = list;
          setMessages(list);
        }
      } catch {
        // Abaikan JSON rusak
      }
    });
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    hasLoadedRemoteRef.current = false;
    lastChatFetchAtRef.current = 0;
    lastProfileFetchAtRef.current = 0;
    if (!session) {
      messagesRef.current = [];
      setMessages([]);
      return;
    }
    void refreshChat(true);
  }, [refreshChat, session]);

  useEffect(() => {
    if (!session?.access_token) return;

    let isCancelled = false;
    let isRealtimeSubscribed = false;
    let appStateCurrent = AppState.currentState;
    let activeChannel: ReturnType<typeof supabase.channel> | null = null;

    const isForeground = () => {
      if (appStateCurrent !== "active") return false;
      if (
        Platform.OS === "web" &&
        typeof document !== "undefined" &&
        document.visibilityState === "hidden"
      ) {
        return false;
      }
      return true;
    };

    const handleChatPayload = (payload: {
      eventType: string;
      new: Record<string, unknown>;
      old: Record<string, unknown>;
    }) => {
      if (payload.eventType === "DELETE") {
        const deletedId =
          typeof payload.old?.id === "string" ? payload.old.id : null;
        if (deletedId) {
          const next = messagesRef.current.filter((m) => m.id !== deletedId);
          void persistMessages(next);
        }
        return;
      }

      const row = payload.new as Partial<ChatRow>;
      if (!row || typeof row.id !== "string") {
        void refreshChat(true);
        return;
      }

      const mapped = mapRowToChat(row as ChatRow);
      const next = mergeChatById([mapped], messagesRef.current);
      notifyNewMessages(next);
      persistMessages(next);
    };

    const setupChannel = async () => {
      if (isCancelled) return;

      activeChannel = supabase
        .channel(`chat-pesan-realtime-${session.user.id}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "chat_pesan" },
          (payload) => {
            handleChatPayload(
              payload as {
                eventType: string;
                new: Record<string, unknown>;
                old: Record<string, unknown>;
              },
            );
          },
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "profiles" },
          () => {
            void refreshProfileDirectory(true);
          },
        )
        .subscribe((status) => {
          isRealtimeSubscribed = status === "SUBSCRIBED";
          if (status === "SUBSCRIBED") {
            void refreshChat(false);
          }
        });
    };

    void setupChannel();

    const appStateSub = AppState.addEventListener("change", (state) => {
      appStateCurrent = state;
      if (state === "active") {
        void refreshChat(false);
      }
    });

    const reloadFromLocal = () => {
      void readFastCache(CHAT_STORAGE_KEY).then((stored) => {
        if (!stored) return;
        try {
          const parsed = JSON.parse(stored) as ChatMessage[];
          if (Array.isArray(parsed)) {
            messagesRef.current = parsed;
            setMessages(parsed);
          }
        } catch {
          // Abaikan
        }
      });
    };

    let bc: BroadcastChannel | null = null;
    if (Platform.OS === "web" && typeof BroadcastChannel !== "undefined") {
      bc = new BroadcastChannel(CHAT_BROADCAST_CHANNEL);
      bc.onmessage = () => {
        reloadFromLocal();
        void refreshChat(true);
      };
    }

    const handleStorage = (event: StorageEvent) => {
      if (event.key === CHAT_STORAGE_KEY) {
        reloadFromLocal();
      }
    };

    const handleVisibility = () => {
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "visible"
      ) {
        void refreshChat(false);
      }
    };

    if (Platform.OS === "web" && typeof window !== "undefined") {
      window.addEventListener("storage", handleStorage);
      if (typeof document !== "undefined") {
        document.addEventListener("visibilitychange", handleVisibility);
      }
    }

    let lastFallbackSync = Date.now();
    const fallbackTimer = setInterval(() => {
      if (!isForeground()) return;
      const intervalMs = isRealtimeSubscribed ? 30000 : 4000;
      if (Date.now() - lastFallbackSync >= intervalMs) {
        lastFallbackSync = Date.now();
        void refreshChat(false);
      }
    }, 4000);

    return () => {
      isCancelled = true;
      clearInterval(fallbackTimer);
      if (activeChannel) {
        void supabase.removeChannel(activeChannel);
      }
      appStateSub.remove();
      bc?.close();
      if (Platform.OS === "web" && typeof window !== "undefined") {
        window.removeEventListener("storage", handleStorage);
        if (typeof document !== "undefined") {
          document.removeEventListener("visibilitychange", handleVisibility);
        }
      }
    };
  }, [
    notifyNewMessages,
    persistMessages,
    refreshChat,
    refreshProfileDirectory,
    session?.access_token,
    session?.user.id,
  ]);

  const adminEntry = profileEntries.find(
    (entry) => entry.role === "admin" || entry.email === "admin@sewaalat.com",
  );
  const adminAvatarUrl = isAdmin
    ? profile.avatarUrl || adminEntry?.avatarUrl || null
    : adminEntry?.avatarUrl || null;
  const adminDisplayName = isAdmin
    ? profile.name || adminEntry?.name || "Admin Toko"
    : adminEntry?.name || "Admin Toko";

  const getAvatarForUser = useCallback(
    (userId?: string | null, email?: string | null): string | null => {
      const normalizedEmail = (email ?? "").trim().toLowerCase();
      const myEmail = (session?.user.email ?? "").trim().toLowerCase();
      if (
        (userId && session?.user.id && userId === session.user.id) ||
        (normalizedEmail && myEmail && normalizedEmail === myEmail)
      ) {
        if (profile.avatarUrl) return profile.avatarUrl;
      }

      if (userId) {
        const byId = profileEntries.find((entry) => entry.id === userId);
        if (byId?.avatarUrl) return byId.avatarUrl;
      }
      if (normalizedEmail) {
        const byEmail = profileEntries.find(
          (entry) => entry.email === normalizedEmail,
        );
        if (byEmail?.avatarUrl) return byEmail.avatarUrl;
      }
      return null;
    },
    [profile.avatarUrl, profileEntries, session?.user.email, session?.user.id],
  );

  const buildThreadsFromMessages = useCallback(
    (listToGroup: ChatMessage[]): ChatThread[] => {
      const grouped = new Map<string, ChatMessage[]>();

      for (const msg of listToGroup) {
        const key = `${msg.targetKey}::${getThreadIdentityKey(
          msg.threadUserId,
          msg.threadUserEmail,
        )}`;
        const arr = grouped.get(key) ?? [];
        arr.push(msg);
        grouped.set(key, arr);
      }

      const threads: ChatThread[] = [];
      for (const [, list] of grouped.entries()) {
        const sorted = [...list].sort((a, b) =>
          a.createdAtIso.localeCompare(b.createdAtIso),
        );
        const lastMessage = sorted[sorted.length - 1];
        const threadKey = getThreadIdentityKey(
          lastMessage.threadUserId,
          lastMessage.threadUserEmail,
        );
        threads.push({
          threadKey,
          targetKey: lastMessage.targetKey,
          alatId: lastMessage.alatId,
          alatNama: lastMessage.alatNama,
          threadUserEmail: lastMessage.threadUserEmail,
          threadUserId: lastMessage.threadUserId,
          threadUserName: lastMessage.threadUserName,
          messages: sorted,
          lastMessage,
        });
      }

      return threads.sort((a, b) =>
        b.lastMessage.createdAtIso.localeCompare(a.lastMessage.createdAtIso),
      );
    },
    [],
  );

  const getAllThreads = useCallback(
    (): ChatThread[] => buildThreadsFromMessages(resolvedMessages),
    [buildThreadsFromMessages, resolvedMessages],
  );

  const getThreadsForTool = useCallback(
    (targetKey: string): ChatThread[] =>
      buildThreadsFromMessages(
        resolvedMessages.filter((m) => m.targetKey === targetKey),
      ),
    [buildThreadsFromMessages, resolvedMessages],
  );

  const getMessagesForUserThread = useCallback(
    (
      targetKey: string,
      userEmail: string,
      userId?: string | null,
    ): ChatMessage[] => {
      const normalizedEmail = userEmail.trim().toLowerCase();
      return resolvedMessages
        .filter((m) => {
          if (m.targetKey !== targetKey) return false;
          if (userId && m.threadUserId) {
            return m.threadUserId === userId;
          }
          return m.threadUserEmail.toLowerCase() === normalizedEmail;
        })
        .sort((a, b) => a.createdAtIso.localeCompare(b.createdAtIso));
    },
    [resolvedMessages],
  );

  const insertMessage = useCallback(
    async (msg: ChatMessage) => {
      // Tampilkan pesan secara instan (optimistic UI) agar tidak terasa lambat
      inFlightIdsRef.current.add(msg.id);
      const optimisticNext = mergeChatById([msg], messagesRef.current);
      persistMessages(optimisticNext);

      try {
        let resolvedAttachmentUrl = msg.attachmentUrl ?? null;
        if (
          resolvedAttachmentUrl &&
          (msg.attachmentType === "image" || msg.attachmentType === "file")
        ) {
          resolvedAttachmentUrl = await uploadMediaToSupabase(
            resolvedAttachmentUrl,
            `chat/${msg.targetKey}`,
            msg.attachmentName,
          );
        }

        let { error } = await supabase.from("chat_pesan").insert({
          id: msg.id,
          target_key: msg.targetKey,
          alat_id: msg.alatId,
          alat_nama: msg.alatNama,
          thread_user_id: msg.threadUserId,
          thread_user_name: msg.threadUserName,
          thread_user_email: msg.threadUserEmail,
          sender_role: msg.senderRole,
          sender_name: msg.senderName,
          message: msg.message,
          attachment_type: msg.attachmentType ?? null,
          attachment_url: resolvedAttachmentUrl,
          attachment_name: msg.attachmentName ?? null,
          latitude: msg.latitude ?? null,
          longitude: msg.longitude ?? null,
          created_at: msg.createdAtIso,
        });

        if (error && isMissingColumnError(error)) {
          if (msg.attachmentType) {
            throw new Error(
              "Kolom lampiran chat belum tersedia di Supabase. Jalankan ulang schema.sql di Supabase SQL Editor.",
            );
          }
          const legacyRes = await supabase.from("chat_pesan").insert({
            id: msg.id,
            target_key: msg.targetKey,
            alat_id: msg.alatId,
            alat_nama: msg.alatNama,
            thread_user_id: msg.threadUserId,
            thread_user_name: msg.threadUserName,
            thread_user_email: msg.threadUserEmail,
            sender_role: msg.senderRole,
            sender_name: msg.senderName,
            message: msg.message,
            created_at: msg.createdAtIso,
          });
          error = legacyRes.error;
        }

        if (error) {
          if (isMissingTableError(error)) {
            throw new Error(
              "Tabel chat_pesan belum tersedia. Jalankan schema.sql di Supabase.",
            );
          }
          throw new Error(`Pesan tidak berhasil disimpan: ${error.message}`);
        }

        if (resolvedAttachmentUrl && resolvedAttachmentUrl !== msg.attachmentUrl) {
          const updatedMsg: ChatMessage = {
            ...msg,
            attachmentUrl: resolvedAttachmentUrl,
          };
          persistMessages(mergeChatById([updatedMsg], messagesRef.current));
        }

        postChatBroadcast();

        const detailParams: Record<string, string> = msg.targetKey.startsWith(
          "api-",
        )
          ? { id: String(msg.alatId), source: "api", tab: "chat" }
          : { id: String(msg.alatId), tab: "chat" };

        if (msg.senderRole === "user") {
          void sendRemoteNotificationToTarget({
            targetRole: "admin",
            type: "system",
            title: `Chat dari ${msg.senderName}`,
            body: `${msg.alatNama}: ${getChatPreviewText(msg)}`,
            route: "/detail",
            params: detailParams,
          });
        } else {
          void sendRemoteNotificationToTarget({
            targetRole: "user",
            targetUserId: msg.threadUserId,
            targetEmail: msg.threadUserEmail,
            type: "system",
            title: "Pesan Baru dari Admin",
            body: `${msg.alatNama}: ${getChatPreviewText(msg)}`,
            route: "/detail",
            params: detailParams,
          });
        }
      } catch (err) {
        const rolledBack = messagesRef.current.filter((m) => m.id !== msg.id);
        persistMessages(rolledBack);
        throw err;
      } finally {
        inFlightIdsRef.current.delete(msg.id);
      }
    },
    [persistMessages, sendRemoteNotificationToTarget],
  );

  const sendUserMessage = useCallback(
    async (input: SendUserMessageInput) => {
      if (isAdmin) {
        throw new Error("Gunakan fungsi balasan Admin.");
      }
      const cleanMsg = input.message.trim();
      if (!cleanMsg && !input.attachment) return;

      const fallbackText =
        cleanMsg ||
        (input.attachment?.type === "location"
          ? "Lokasi Terkini"
          : input.attachment?.name || "Lampiran");

      const nowIso = new Date().toISOString();
      const userName = profile.name || session?.user.email?.split("@")[0] || "Pengguna";
      const userEmail = session?.user.email ?? "pengguna@local";
      const userId =
        session?.user.id && session.user.id !== "local-admin-001"
          ? session.user.id
          : null;

      await insertMessage({
        id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        targetKey: input.targetKey,
        alatId: input.alatId,
        alatNama: input.alatNama,
        threadUserId: userId,
        threadUserName: userName,
        threadUserEmail: userEmail,
        senderRole: "user",
        senderName: userName,
        message: fallbackText,
        attachmentType: input.attachment?.type,
        attachmentUrl: input.attachment?.url,
        attachmentName: input.attachment?.name,
        latitude: input.attachment?.latitude,
        longitude: input.attachment?.longitude,
        createdAtIso: nowIso,
        timeLabel: formatTimeLabel(nowIso),
      });
    },
    [insertMessage, isAdmin, profile.name, session],
  );

  const sendAdminReply = useCallback(
    async (input: SendAdminReplyInput) => {
      if (!isAdmin) {
        throw new Error("Hanya Admin yang dapat membalas chat.");
      }
      const cleanMsg = input.message.trim();
      if (!cleanMsg && !input.attachment) return;

      const fallbackText =
        cleanMsg ||
        (input.attachment?.type === "location"
          ? "Lokasi Terkini"
          : input.attachment?.name || "Lampiran");

      const nowIso = new Date().toISOString();
      await insertMessage({
        id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        targetKey: input.targetKey,
        alatId: input.alatId,
        alatNama: input.alatNama,
        threadUserId: input.threadUserId,
        threadUserName: input.threadUserName,
        threadUserEmail: input.threadUserEmail,
        senderRole: "admin",
        senderName: profile.name || "Admin",
        message: fallbackText,
        attachmentType: input.attachment?.type,
        attachmentUrl: input.attachment?.url,
        attachmentName: input.attachment?.name,
        latitude: input.attachment?.latitude,
        longitude: input.attachment?.longitude,
        createdAtIso: nowIso,
        timeLabel: formatTimeLabel(nowIso),
      });
    },
    [insertMessage, isAdmin, profile.name],
  );

  return (
    <ChatContext.Provider
      value={{
        messages: resolvedMessages,
        adminAvatarUrl,
        adminDisplayName,
        refreshChat,
        getAvatarForUser,
        getAllThreads,
        getThreadsForTool,
        getMessagesForUserThread,
        sendUserMessage,
        sendAdminReply,
      }}
    >
      {children}
    </ChatContext.Provider>
  );
}

export function useChat(): ChatContextValue {
  const value = useContext(ChatContext);
  if (!value) {
    throw new Error("useChat harus digunakan di dalam ChatProvider.");
  }
  return value;
}
