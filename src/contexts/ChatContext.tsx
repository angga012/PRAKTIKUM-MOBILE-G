import * as SecureStore from "expo-secure-store";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import { AppState, Platform } from "react-native";

import { useAuth } from "@/contexts/AuthContexts";
import { useNotifications } from "@/contexts/NotificationContext";
import { supabase } from "@/lib/supabase";

const CHAT_STORAGE_KEY = "chat_pesan_v1";
const CHAT_BROADCAST_CHANNEL = "sewa_alat_chat_sync";
const SECURE_CHUNK_SIZE = 1500;
const SECURE_CHUNK_MARKER = "chunks:v1:";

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
  createdAtIso: string;
  timeLabel: string;
};

export type ChatThread = {
  threadUserEmail: string;
  threadUserId: string | null;
  threadUserName: string;
  messages: ChatMessage[];
  lastMessage: ChatMessage;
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
  created_at: string;
};

type SendUserMessageInput = {
  targetKey: string;
  alatId: number;
  alatNama: string;
  message: string;
};

type SendAdminReplyInput = {
  targetKey: string;
  alatId: number;
  alatNama: string;
  threadUserId: string | null;
  threadUserName: string;
  threadUserEmail: string;
  message: string;
};

type ChatContextValue = {
  messages: ChatMessage[];
  refreshChat: () => Promise<void>;
  getThreadsForTool: (targetKey: string) => ChatThread[];
  getMessagesForUserThread: (
    targetKey: string,
    userEmail: string,
  ) => ChatMessage[];
  sendUserMessage: (input: SendUserMessageInput) => Promise<void>;
  sendAdminReply: (input: SendAdminReplyInput) => Promise<void>;
};

const ChatContext = createContext<ChatContextValue | null>(null);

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
    createdAtIso: row.created_at,
    timeLabel: formatTimeLabel(row.created_at),
  };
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

function splitIntoChunks(value: string): string[] {
  const chunks: string[] = [];
  for (let i = 0; i < value.length; i += SECURE_CHUNK_SIZE) {
    chunks.push(value.slice(i, i + SECURE_CHUNK_SIZE));
  }
  return chunks.length > 0 ? chunks : [""];
}

async function readChunkedStorage(key: string): Promise<string | null> {
  try {
    if (Platform.OS === "web") {
      return typeof localStorage !== "undefined"
        ? localStorage.getItem(key)
        : null;
    }
    const raw = await SecureStore.getItemAsync(key);
    if (!raw) return null;
    if (!raw.startsWith(SECURE_CHUNK_MARKER)) return raw;

    const count = Number(raw.slice(SECURE_CHUNK_MARKER.length));
    if (!Number.isSafeInteger(count) || count < 1 || count > 128) return null;
    const parts = await Promise.all(
      Array.from({ length: count }, (_, idx) =>
        SecureStore.getItemAsync(`${key}.chunk.${idx}`),
      ),
    );
    if (parts.some((p) => p === null)) return null;
    return parts.join("");
  } catch {
    return null;
  }
}

async function writeChunkedStorage(key: string, value: string): Promise<void> {
  try {
    if (Platform.OS === "web") {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(key, value);
      }
      return;
    }
    const chunks = splitIntoChunks(value);
    await Promise.all(
      chunks.map((chunk, idx) =>
        SecureStore.setItemAsync(`${key}.chunk.${idx}`, chunk),
      ),
    );
    await SecureStore.setItemAsync(key, `${SECURE_CHUNK_MARKER}${chunks.length}`);
  } catch {
    // Abaikan kegagalan storage
  }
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
  const { isAdmin, session } = useAuth();
  const { pushInAppNotification } = useNotifications();
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const messagesRef = useRef<ChatMessage[]>([]);
  const hasLoadedRemoteRef = useRef(false);

  const persistMessages = useCallback(async (next: ChatMessage[]) => {
    messagesRef.current = next;
    setMessages(next);
    await writeChunkedStorage(CHAT_STORAGE_KEY, JSON.stringify(next));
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
            body: `${msg.alatNama}: ${msg.message}`,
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
            body: `${msg.alatNama}: ${msg.message}`,
            route: "/detail",
            params: detailParams,
          });
        }
      }
    },
    [isAdmin, pushInAppNotification, session],
  );

  const refreshChat = useCallback(async () => {
    if (!session) return;
    try {
      const { data, error } = await supabase
        .from("chat_pesan")
        .select(
          "id, target_key, alat_id, alat_nama, thread_user_id, thread_user_name, thread_user_email, sender_role, sender_name, message, created_at",
        )
        .order("created_at", { ascending: true });

      if (!error && Array.isArray(data)) {
        const remote = (data as ChatRow[]).map(mapRowToChat);
        // Supabase is authoritative: do not reintroduce stale or unsynced
        // local messages into a thread shared between different devices.
        const merged = remote;
        notifyNewMessages(merged);
        await persistMessages(merged);
        hasLoadedRemoteRef.current = true;
      } else if (error && !isMissingTableError(error)) {
        console.warn("Gagal memuat chat dari Supabase:", error.message);
      }
    } catch {
      // Gunakan cache lokal jika offline
    }
  }, [notifyNewMessages, persistMessages, session]);

  useEffect(() => {
    let isMounted = true;
    void readChunkedStorage(CHAT_STORAGE_KEY).then((stored) => {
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
    if (!session) {
      messagesRef.current = [];
      setMessages([]);
      return;
    }
    void refreshChat();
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
        void refreshChat();
        return;
      }

      const mapped = mapRowToChat(row as ChatRow);
      const next = mergeChatById([mapped], messagesRef.current);
      notifyNewMessages(next);
      void persistMessages(next);
    };

    const setupChannel = async () => {
      await supabase.realtime.setAuth(session.access_token);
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
        .subscribe((status) => {
          isRealtimeSubscribed = status === "SUBSCRIBED";
          if (status === "SUBSCRIBED") {
            void refreshChat();
          }
        });
    };

    void setupChannel();

    const appStateSub = AppState.addEventListener("change", (state) => {
      appStateCurrent = state;
      if (state === "active") {
        void refreshChat();
      }
    });

    const reloadFromLocal = () => {
      void readChunkedStorage(CHAT_STORAGE_KEY).then((stored) => {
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
        void refreshChat();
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
        void refreshChat();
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
      const intervalMs = isRealtimeSubscribed ? 10000 : 2500;
      if (Date.now() - lastFallbackSync >= intervalMs) {
        lastFallbackSync = Date.now();
        void refreshChat();
      }
    }, 2500);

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
    session?.access_token,
    session?.user.id,
  ]);

  const getThreadsForTool = useCallback(
    (targetKey: string): ChatThread[] => {
      const toolMsgs = messages.filter((m) => m.targetKey === targetKey);
      const grouped = new Map<string, ChatMessage[]>();

      for (const msg of toolMsgs) {
        const key = msg.threadUserEmail.toLowerCase();
        const arr = grouped.get(key) ?? [];
        arr.push(msg);
        grouped.set(key, arr);
      }

      const threads: ChatThread[] = [];
      for (const list of grouped.values()) {
        const sorted = [...list].sort((a, b) =>
          a.createdAtIso.localeCompare(b.createdAtIso),
        );
        const lastMessage = sorted[sorted.length - 1];
        threads.push({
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
    [messages],
  );

  const getMessagesForUserThread = useCallback(
    (targetKey: string, userEmail: string): ChatMessage[] => {
      const normalizedEmail = userEmail.trim().toLowerCase();
      return messages
        .filter(
          (m) =>
            m.targetKey === targetKey &&
            m.threadUserEmail.toLowerCase() === normalizedEmail,
        )
        .sort((a, b) => a.createdAtIso.localeCompare(b.createdAtIso));
    },
    [messages],
  );

  const insertMessage = useCallback(
    async (msg: ChatMessage) => {
      const { data, error } = await supabase
        .from("chat_pesan")
        .insert({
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
        })
        .select(
          "id, target_key, alat_id, alat_nama, thread_user_id, thread_user_name, thread_user_email, sender_role, sender_name, message, created_at",
        )
        .single();

      if (error || !data) {
        if (isMissingTableError(error)) {
          throw new Error("Tabel chat_pesan belum tersedia. Jalankan schema.sql di Supabase.");
        }
        throw new Error(
          `Pesan tidak berhasil disimpan: ${error?.message ?? "Data tidak kembali dari server."}`,
        );
      }

      const saved = mapRowToChat(data as ChatRow);
      const next = mergeChatById([saved], messagesRef.current);
      await persistMessages(next);
      postChatBroadcast();
    },
    [persistMessages],
  );

  const sendUserMessage = useCallback(
    async (input: SendUserMessageInput) => {
      if (isAdmin) {
        throw new Error("Gunakan fungsi balasan Admin.");
      }
      const cleanMsg = input.message.trim();
      if (!cleanMsg) return;

      const nowIso = new Date().toISOString();
      const userName =
        (typeof session?.user.user_metadata?.name === "string" &&
          session.user.user_metadata.name.trim()) ||
        session?.user.email?.split("@")[0] ||
        "Pengguna";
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
        message: cleanMsg,
        createdAtIso: nowIso,
        timeLabel: formatTimeLabel(nowIso),
      });
    },
    [insertMessage, isAdmin, session],
  );

  const sendAdminReply = useCallback(
    async (input: SendAdminReplyInput) => {
      if (!isAdmin) {
        throw new Error("Hanya Admin yang dapat membalas chat.");
      }
      const cleanMsg = input.message.trim();
      if (!cleanMsg) return;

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
        senderName: "Admin",
        message: cleanMsg,
        createdAtIso: nowIso,
        timeLabel: formatTimeLabel(nowIso),
      });
    },
    [insertMessage, isAdmin],
  );

  return (
    <ChatContext.Provider
      value={{
        messages,
        refreshChat,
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
