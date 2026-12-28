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

const REVIEWS_STORAGE_KEY = "ulasan_alat_v1";
const QUESTIONS_STORAGE_KEY = "pertanyaan_alat_v1";
const BROADCAST_CHANNEL_NAME = "sewa_alat_reviews_sync";
const SECURE_CHUNK_SIZE = 1500;
const SECURE_CHUNK_MARKER = "chunks:v1:";

export type ReviewItem = {
  id: string;
  targetKey: string;
  alatId: number;
  alatNama: string;
  userId: string | null;
  author: string;
  authorEmail: string;
  rating: number;
  comment: string;
  date: string;
  createdAtIso: string;
  adminReply?: string;
  adminReplyAt?: string;
  isDefault?: boolean;
};

export type QuestionItem = {
  id: string;
  targetKey: string;
  alatId: number;
  alatNama: string;
  userId: string | null;
  author: string;
  authorEmail: string;
  question: string;
  date: string;
  createdAtIso: string;
  adminAnswer?: string;
  adminAnswerAt?: string;
  isDefault?: boolean;
};

type UlasanRow = {
  id: string;
  target_key: string;
  alat_id: number | null;
  alat_nama: string;
  user_id: string | null;
  author_name: string;
  author_email: string;
  rating: number;
  comment: string;
  admin_reply: string | null;
  admin_reply_at: string | null;
  created_at: string;
};

type PertanyaanRow = {
  id: string;
  target_key: string;
  alat_id: number | null;
  alat_nama: string;
  user_id: string | null;
  author_name: string;
  author_email: string;
  question: string;
  admin_answer: string | null;
  admin_answer_at: string | null;
  created_at: string;
};

type AddReviewInput = {
  targetKey: string;
  alatId: number;
  alatNama: string;
  rating: number;
  comment: string;
};

type ReplyReviewInput = {
  review: ReviewItem;
  reply: string;
};

type AddQuestionInput = {
  targetKey: string;
  alatId: number;
  alatNama: string;
  question: string;
};

type AnswerQuestionInput = {
  questionItem: QuestionItem;
  answer: string;
};

type ReviewContextValue = {
  reviews: ReviewItem[];
  questions: QuestionItem[];
  isLoadingReviews: boolean;
  refreshReviews: () => Promise<void>;
  getReviewsForTool: (targetKey: string, alatId: number, alatNama: string) => ReviewItem[];
  getQuestionsForTool: (targetKey: string, alatId: number, alatNama: string) => QuestionItem[];
  getAverageRating: (targetKey: string) => { average: number; count: number };
  addReview: (input: AddReviewInput) => Promise<void>;
  replyToReview: (input: ReplyReviewInput) => Promise<void>;
  addQuestion: (input: AddQuestionInput) => Promise<void>;
  answerQuestion: (input: AnswerQuestionInput) => Promise<void>;
};

const ReviewContext = createContext<ReviewContextValue | null>(null);

const BASE_DEFAULT_QUESTIONS = [
  {
    slug: "q-1",
    author: "Budi Santoso",
    date: "3 hari lalu",
    createdAtIso: "2025-12-30T08:00:00.000Z",
    question: "Apakah alat sudah dicek kondisinya sebelum disewa?",
    adminAnswer:
      "Ya, setiap unit diperiksa kelayakan fungsi dan kelengkapannya sebelum diserahkan kepada penyewa.",
  },
  {
    slug: "q-2",
    author: "Siti Rahma",
    date: "1 minggu lalu",
    createdAtIso: "2025-12-24T08:00:00.000Z",
    question: "Bagaimana cara konfirmasi pembayaran setelah scan QRIS?",
    adminAnswer:
      "Unggah foto bukti transfer pada formulir sewa, lalu Admin akan memverifikasi pesanan Anda.",
  },
];

export function getToolTargetKey(alatId: number, isApiItem?: boolean): string {
  return isApiItem ? `api-${alatId}` : `alat-${alatId}`;
}

function formatDateLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Baru saja";
  return date.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function mapRowToReview(row: UlasanRow): ReviewItem {
  return {
    id: row.id,
    targetKey: row.target_key,
    alatId: row.alat_id ?? 0,
    alatNama: row.alat_nama,
    userId: row.user_id,
    author: row.author_name,
    authorEmail: row.author_email,
    rating: row.rating,
    comment: row.comment,
    date: formatDateLabel(row.created_at),
    createdAtIso: row.created_at,
    adminReply: row.admin_reply ?? undefined,
    adminReplyAt: row.admin_reply_at
      ? formatDateLabel(row.admin_reply_at)
      : undefined,
  };
}

function mapRowToQuestion(row: PertanyaanRow): QuestionItem {
  return {
    id: row.id,
    targetKey: row.target_key,
    alatId: row.alat_id ?? 0,
    alatNama: row.alat_nama,
    userId: row.user_id,
    author: row.author_name,
    authorEmail: row.author_email,
    question: row.question,
    date: formatDateLabel(row.created_at),
    createdAtIso: row.created_at,
    adminAnswer: row.admin_answer ?? undefined,
    adminAnswerAt: row.admin_answer_at
      ? formatDateLabel(row.admin_answer_at)
      : undefined,
  };
}

function isMissingTableError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const record = error as { code?: unknown; message?: unknown; status?: unknown };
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
    // Abaikan kegagalan storage agar UI tetap responsif
  }
}

function mergeById<T extends { id: string; createdAtIso: string }>(
  remote: T[],
  local: T[],
): T[] {
  const map = new Map<string, T>();
  for (const item of local) {
    map.set(item.id, item);
  }
  for (const item of remote) {
    map.set(item.id, item);
  }
  return Array.from(map.values()).sort((a, b) =>
    b.createdAtIso.localeCompare(a.createdAtIso),
  );
}

function postBroadcastSync(kind: "reviews" | "questions"): void {
  if (Platform.OS !== "web" || typeof BroadcastChannel === "undefined") return;
  try {
    const bc = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
    bc.postMessage({ kind, ts: Date.now() });
    bc.close();
  } catch {
    // Abaikan jika BroadcastChannel tidak tersedia
  }
}

function parseDetailRouteParams(
  targetKey: string,
  alatId: number,
): Record<string, string> {
  if (targetKey.startsWith("api-")) {
    return { id: String(alatId), source: "api", tab: "reviews" };
  }
  return { id: String(alatId), tab: "reviews" };
}

export function ReviewProvider({ children }: PropsWithChildren) {
  const { isAdmin, session } = useAuth();
  const { pushInAppNotification } = useNotifications();

  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [isLoadingReviews, setIsLoadingReviews] = useState(true);

  const reviewsRef = useRef<ReviewItem[]>([]);
  const questionsRef = useRef<QuestionItem[]>([]);
  const hasLoadedRemoteRef = useRef(false);

  const persistReviews = useCallback(async (next: ReviewItem[]) => {
    reviewsRef.current = next;
    setReviews(next);
    await writeChunkedStorage(REVIEWS_STORAGE_KEY, JSON.stringify(next));
  }, []);

  const persistQuestions = useCallback(async (next: QuestionItem[]) => {
    questionsRef.current = next;
    setQuestions(next);
    await writeChunkedStorage(QUESTIONS_STORAGE_KEY, JSON.stringify(next));
  }, []);

  const notifyRealtimeReviewChanges = useCallback(
    (nextReviews: ReviewItem[]) => {
      if (!hasLoadedRemoteRef.current || !session) return;
      const prevMap = new Map(reviewsRef.current.map((r) => [r.id, r]));
      const currentEmail = session.user.email?.toLowerCase() ?? "";
      const currentUid = session.user.id;

      for (const next of nextReviews) {
        const prev = prevMap.get(next.id);
        if (!prev && isAdmin && !next.id.startsWith("rev-1-") && !next.id.startsWith("rev-2-")) {
          void pushInAppNotification({
            type: "system",
            title: "Ulasan Baru Masuk",
            body: `${next.author} memberi ${next.rating}★ pada ${next.alatNama}.`,
            route: "/detail",
            params: parseDetailRouteParams(next.targetKey, next.alatId),
          });
        } else if (
          !isAdmin &&
          next.adminReply &&
          next.adminReply !== prev?.adminReply &&
          (next.userId === currentUid ||
            next.authorEmail.toLowerCase() === currentEmail)
        ) {
          void pushInAppNotification({
            type: "system",
            title: "Balasan Admin di Ulasan",
            body: `Admin membalas ulasan Anda pada ${next.alatNama}.`,
            route: "/detail",
            params: parseDetailRouteParams(next.targetKey, next.alatId),
          });
        }
      }
    },
    [isAdmin, pushInAppNotification, session],
  );

  const notifyRealtimeQuestionChanges = useCallback(
    (nextQuestions: QuestionItem[]) => {
      if (!hasLoadedRemoteRef.current || !session) return;
      const prevMap = new Map(questionsRef.current.map((q) => [q.id, q]));
      const currentEmail = session.user.email?.toLowerCase() ?? "";
      const currentUid = session.user.id;

      for (const next of nextQuestions) {
        const prev = prevMap.get(next.id);
        if (!prev && isAdmin && !next.id.startsWith("q-1-") && !next.id.startsWith("q-2-")) {
          void pushInAppNotification({
            type: "system",
            title: "Pertanyaan Baru",
            body: `${next.author} bertanya tentang ${next.alatNama}.`,
            route: "/detail",
            params: {
              ...(next.targetKey.startsWith("api-")
                ? { id: String(next.alatId), source: "api" }
                : { id: String(next.alatId) }),
              tab: "questions",
            },
          });
        } else if (
          !isAdmin &&
          next.adminAnswer &&
          next.adminAnswer !== prev?.adminAnswer &&
          (next.userId === currentUid ||
            next.authorEmail.toLowerCase() === currentEmail)
        ) {
          void pushInAppNotification({
            type: "system",
            title: "Pertanyaan Dijawab Admin",
            body: `Admin menjawab pertanyaan Anda pada ${next.alatNama}.`,
            route: "/detail",
            params: {
              ...(next.targetKey.startsWith("api-")
                ? { id: String(next.alatId), source: "api" }
                : { id: String(next.alatId) }),
              tab: "questions",
            },
          });
        }
      }
    },
    [isAdmin, pushInAppNotification, session],
  );

  const refreshReviews = useCallback(async () => {
    try {
      const [revRes, qRes] = await Promise.all([
        supabase
          .from("ulasan")
          .select(
            "id, target_key, alat_id, alat_nama, user_id, author_name, author_email, rating, comment, admin_reply, admin_reply_at, created_at",
          )
          .order("created_at", { ascending: false }),
        supabase
          .from("pertanyaan")
          .select(
            "id, target_key, alat_id, alat_nama, user_id, author_name, author_email, question, admin_answer, admin_answer_at, created_at",
          )
          .order("created_at", { ascending: false }),
      ]);

      if (!revRes.error && Array.isArray(revRes.data)) {
        const remoteReviews = (revRes.data as UlasanRow[]).map(mapRowToReview);
        const merged = mergeById(remoteReviews, reviewsRef.current);
        notifyRealtimeReviewChanges(merged);
        await persistReviews(merged);
      }

      if (!qRes.error && Array.isArray(qRes.data)) {
        const remoteQuestions = (qRes.data as PertanyaanRow[]).map(
          mapRowToQuestion,
        );
        const merged = mergeById(remoteQuestions, questionsRef.current);
        notifyRealtimeQuestionChanges(merged);
        await persistQuestions(merged);
      }

      hasLoadedRemoteRef.current = true;
    } catch {
      // Gunakan cache lokal jika server belum terjangkau
    } finally {
      setIsLoadingReviews(false);
    }
  }, [
    notifyRealtimeQuestionChanges,
    notifyRealtimeReviewChanges,
    persistQuestions,
    persistReviews,
  ]);

  useEffect(() => {
    let isMounted = true;
    void Promise.all([
      readChunkedStorage(REVIEWS_STORAGE_KEY),
      readChunkedStorage(QUESTIONS_STORAGE_KEY),
    ]).then(([storedRev, storedQ]) => {
      if (!isMounted) return;
      if (storedRev) {
        try {
          const parsed: unknown = JSON.parse(storedRev);
          if (Array.isArray(parsed)) {
            const items = parsed as ReviewItem[];
            reviewsRef.current = items;
            setReviews(items);
          }
        } catch {
          // Abaikan cache rusak
        }
      }
      if (storedQ) {
        try {
          const parsed: unknown = JSON.parse(storedQ);
          if (Array.isArray(parsed)) {
            const items = parsed as QuestionItem[];
            questionsRef.current = items;
            setQuestions(items);
          }
        } catch {
          // Abaikan cache rusak
        }
      }
    });

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    void refreshReviews();
  }, [refreshReviews, session?.user.id]);

  useEffect(() => {
    const channel = supabase
      .channel("reviews-questions-realtime-sync")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "ulasan" },
        () => {
          void refreshReviews();
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "pertanyaan" },
        () => {
          void refreshReviews();
        },
      )
      .subscribe();

    const appStateSub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        void refreshReviews();
      }
    });

    const reloadFromLocalStorage = () => {
      void Promise.all([
        readChunkedStorage(REVIEWS_STORAGE_KEY),
        readChunkedStorage(QUESTIONS_STORAGE_KEY),
      ]).then(([storedRev, storedQ]) => {
        if (storedRev) {
          try {
            const parsed = JSON.parse(storedRev) as ReviewItem[];
            if (Array.isArray(parsed)) {
              reviewsRef.current = parsed;
              setReviews(parsed);
            }
          } catch {
            // Abaikan
          }
        }
        if (storedQ) {
          try {
            const parsed = JSON.parse(storedQ) as QuestionItem[];
            if (Array.isArray(parsed)) {
              questionsRef.current = parsed;
              setQuestions(parsed);
            }
          } catch {
            // Abaikan
          }
        }
      });
    };

    let bc: BroadcastChannel | null = null;
    if (Platform.OS === "web" && typeof BroadcastChannel !== "undefined") {
      bc = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      bc.onmessage = () => {
        reloadFromLocalStorage();
        void refreshReviews();
      };
    }

    const handleStorage = (event: StorageEvent) => {
      if (
        event.key === REVIEWS_STORAGE_KEY ||
        event.key === QUESTIONS_STORAGE_KEY
      ) {
        reloadFromLocalStorage();
      }
    };

    const handleVisibility = () => {
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "visible"
      ) {
        void refreshReviews();
      }
    };

    if (Platform.OS === "web" && typeof window !== "undefined") {
      window.addEventListener("storage", handleStorage);
      if (typeof document !== "undefined") {
        document.addEventListener("visibilitychange", handleVisibility);
      }
    }

    return () => {
      void supabase.removeChannel(channel);
      appStateSub.remove();
      bc?.close();
      if (Platform.OS === "web" && typeof window !== "undefined") {
        window.removeEventListener("storage", handleStorage);
        if (typeof document !== "undefined") {
          document.removeEventListener("visibilitychange", handleVisibility);
        }
      }
    };
  }, [refreshReviews]);

  const getReviewsForTool = useCallback(
    (targetKey: string, _alatId: number, _alatNama: string): ReviewItem[] => {
      return reviews.filter(
        (r) =>
          r.targetKey === targetKey &&
          !r.id.startsWith("rev-1-") &&
          !r.id.startsWith("rev-2-"),
      );
    },
    [reviews],
  );

  const getQuestionsForTool = useCallback(
    (targetKey: string, alatId: number, alatNama: string): QuestionItem[] => {
      const toolStored = questions.filter((q) => q.targetKey === targetKey);
      const storedById = new Map(toolStored.map((q) => [q.id, q]));

      const customOnly = toolStored.filter(
        (q) => !q.id.startsWith("q-1-") && !q.id.startsWith("q-2-"),
      );

      const defaults: QuestionItem[] = BASE_DEFAULT_QUESTIONS.map((def) => {
        const scopedId = `${def.slug}-${targetKey}`;
        const existing = storedById.get(scopedId);
        if (existing) {
          return { ...existing, isDefault: true };
        }
        return {
          id: scopedId,
          targetKey,
          alatId,
          alatNama,
          userId: null,
          author: def.author,
          authorEmail: "-",
          question: def.question,
          date: def.date,
          createdAtIso: def.createdAtIso,
          adminAnswer: def.adminAnswer,
          isDefault: true,
        };
      });

      return [...customOnly, ...defaults];
    },
    [questions],
  );

  const getAverageRating = useCallback(
    (targetKey: string): { average: number; count: number } => {
      const list = getReviewsForTool(targetKey, 0, "");
      if (list.length === 0) return { average: 0, count: 0 };
      const sum = list.reduce((acc, item) => acc + item.rating, 0);
      return {
        average: Number((sum / list.length).toFixed(1)),
        count: list.length,
      };
    },
    [getReviewsForTool],
  );

  const addReview = useCallback(
    async (input: AddReviewInput) => {
      if (isAdmin) {
        throw new Error("Admin tidak dapat memberikan ulasan, hanya membalas.");
      }

      const cleanComment = input.comment.trim();
      if (!cleanComment) {
        throw new Error("Ulasan tidak boleh kosong.");
      }

      const nowIso = new Date().toISOString();
      const authorName =
        (typeof session?.user.user_metadata?.name === "string" &&
          session.user.user_metadata.name.trim()) ||
        session?.user.email?.split("@")[0] ||
        "Pengguna";
      const authorEmail = session?.user.email ?? "-";
      const userId =
        session?.user.id && session.user.id !== "local-admin-001"
          ? session.user.id
          : null;

      const newReview: ReviewItem = {
        id: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        targetKey: input.targetKey,
        alatId: input.alatId,
        alatNama: input.alatNama,
        userId,
        author: authorName,
        authorEmail,
        rating: Math.min(5, Math.max(1, Math.round(input.rating))),
        comment: cleanComment,
        date: formatDateLabel(nowIso),
        createdAtIso: nowIso,
      };

      const nextList = [
        newReview,
        ...reviewsRef.current.filter((r) => r.id !== newReview.id),
      ];
      await persistReviews(nextList);
      postBroadcastSync("reviews");

      const { error } = await supabase.from("ulasan").insert({
        id: newReview.id,
        target_key: newReview.targetKey,
        alat_id: newReview.alatId,
        alat_nama: newReview.alatNama,
        user_id: newReview.userId,
        author_name: newReview.author,
        author_email: newReview.authorEmail,
        rating: newReview.rating,
        comment: newReview.comment,
        created_at: nowIso,
      });

      if (error && !isMissingTableError(error)) {
        // Tetap pertahankan cache lokal agar tidak hilang saat refresh
        console.warn("Gagal sinkron ulasan ke Supabase:", error.message);
      }
    },
    [isAdmin, persistReviews, session],
  );

  const replyToReview = useCallback(
    async ({ review, reply }: ReplyReviewInput) => {
      if (!isAdmin) {
        throw new Error("Hanya Admin yang dapat membalas ulasan.");
      }

      const cleanReply = reply.trim();
      if (!cleanReply) {
        throw new Error("Balasan ulasan tidak boleh kosong.");
      }

      const nowIso = new Date().toISOString();
      const updatedReview: ReviewItem = {
        ...review,
        adminReply: cleanReply,
        adminReplyAt: formatDateLabel(nowIso),
      };

      const exists = reviewsRef.current.some((r) => r.id === review.id);
      const nextList = exists
        ? reviewsRef.current.map((r) =>
            r.id === review.id ? updatedReview : r,
          )
        : [updatedReview, ...reviewsRef.current];

      await persistReviews(nextList);
      postBroadcastSync("reviews");

      const { error } = await supabase.from("ulasan").upsert({
        id: updatedReview.id,
        target_key: updatedReview.targetKey,
        alat_id: updatedReview.alatId,
        alat_nama: updatedReview.alatNama,
        user_id: updatedReview.userId,
        author_name: updatedReview.author,
        author_email: updatedReview.authorEmail,
        rating: updatedReview.rating,
        comment: updatedReview.comment,
        admin_reply: cleanReply,
        admin_reply_at: nowIso,
        created_at: updatedReview.createdAtIso,
      });

      if (error && !isMissingTableError(error)) {
        console.warn("Gagal sinkron balasan ulasan ke Supabase:", error.message);
      }
    },
    [isAdmin, persistReviews],
  );

  const addQuestion = useCallback(
    async (input: AddQuestionInput) => {
      if (isAdmin) {
        throw new Error("Admin tidak perlu mengajukan pertanyaan, hanya menjawab.");
      }

      const cleanQuestion = input.question.trim();
      if (!cleanQuestion) {
        throw new Error("Pertanyaan tidak boleh kosong.");
      }

      const nowIso = new Date().toISOString();
      const authorName =
        (typeof session?.user.user_metadata?.name === "string" &&
          session.user.user_metadata.name.trim()) ||
        session?.user.email?.split("@")[0] ||
        "Pengguna";
      const authorEmail = session?.user.email ?? "-";
      const userId =
        session?.user.id && session.user.id !== "local-admin-001"
          ? session.user.id
          : null;

      const newQuestion: QuestionItem = {
        id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        targetKey: input.targetKey,
        alatId: input.alatId,
        alatNama: input.alatNama,
        userId,
        author: authorName,
        authorEmail,
        question: cleanQuestion,
        date: formatDateLabel(nowIso),
        createdAtIso: nowIso,
      };

      const nextList = [
        newQuestion,
        ...questionsRef.current.filter((q) => q.id !== newQuestion.id),
      ];
      await persistQuestions(nextList);
      postBroadcastSync("questions");

      const { error } = await supabase.from("pertanyaan").insert({
        id: newQuestion.id,
        target_key: newQuestion.targetKey,
        alat_id: newQuestion.alatId,
        alat_nama: newQuestion.alatNama,
        user_id: newQuestion.userId,
        author_name: newQuestion.author,
        author_email: newQuestion.authorEmail,
        question: newQuestion.question,
        created_at: nowIso,
      });

      if (error && !isMissingTableError(error)) {
        console.warn("Gagal sinkron pertanyaan ke Supabase:", error.message);
      }
    },
    [isAdmin, persistQuestions, session],
  );

  const answerQuestion = useCallback(
    async ({ questionItem, answer }: AnswerQuestionInput) => {
      if (!isAdmin) {
        throw new Error("Hanya Admin yang dapat menjawab pertanyaan.");
      }

      const cleanAnswer = answer.trim();
      if (!cleanAnswer) {
        throw new Error("Jawaban tidak boleh kosong.");
      }

      const nowIso = new Date().toISOString();
      const updatedQuestion: QuestionItem = {
        ...questionItem,
        adminAnswer: cleanAnswer,
        adminAnswerAt: formatDateLabel(nowIso),
      };

      const exists = questionsRef.current.some((q) => q.id === questionItem.id);
      const nextList = exists
        ? questionsRef.current.map((q) =>
            q.id === questionItem.id ? updatedQuestion : q,
          )
        : [updatedQuestion, ...questionsRef.current];

      await persistQuestions(nextList);
      postBroadcastSync("questions");

      const { error } = await supabase.from("pertanyaan").upsert({
        id: updatedQuestion.id,
        target_key: updatedQuestion.targetKey,
        alat_id: updatedQuestion.alatId,
        alat_nama: updatedQuestion.alatNama,
        user_id: updatedQuestion.userId,
        author_name: updatedQuestion.author,
        author_email: updatedQuestion.authorEmail,
        question: updatedQuestion.question,
        admin_answer: cleanAnswer,
        admin_answer_at: nowIso,
        created_at: updatedQuestion.createdAtIso,
      });

      if (error && !isMissingTableError(error)) {
        console.warn(
          "Gagal sinkron jawaban pertanyaan ke Supabase:",
          error.message,
        );
      }
    },
    [isAdmin, persistQuestions],
  );

  return (
    <ReviewContext.Provider
      value={{
        reviews,
        questions,
        isLoadingReviews,
        refreshReviews,
        getReviewsForTool,
        getQuestionsForTool,
        getAverageRating,
        addReview,
        replyToReview,
        addQuestion,
        answerQuestion,
      }}
    >
      {children}
    </ReviewContext.Provider>
  );
}

export function useReviews(): ReviewContextValue {
  const value = useContext(ReviewContext);
  if (!value) {
    throw new Error("useReviews harus digunakan di dalam ReviewProvider.");
  }
  return value;
}
