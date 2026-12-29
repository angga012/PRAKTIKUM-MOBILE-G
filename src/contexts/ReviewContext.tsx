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
import { supabase } from "@/lib/supabase";

const REVIEWS_STORAGE_KEY = "ulasan_alat_v1";
const QUESTIONS_STORAGE_KEY = "pertanyaan_alat_v1";
const BROADCAST_CHANNEL_NAME = "sewa_alat_reviews_sync";
const REFRESH_COOLDOWN_MS = 5000;
const REVIEWS_FETCH_LIMIT = 200;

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
  refreshReviews: (force?: boolean) => Promise<void>;
  getReviewsForTool: (targetKey: string, alatId: number, alatNama: string) => ReviewItem[];
  hasUserReviewedTool: (
    targetKey: string,
    userEmail: string,
    userId?: string | null,
  ) => boolean;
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
  const { alatList } = useAlat();
  const { pushInAppNotification, sendRemoteNotificationToTarget } =
    useNotifications();

  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [isLoadingReviews, setIsLoadingReviews] = useState(true);

  const alatNameMap = useMemo(
    () => new Map(alatList.map((item) => [item.id, item.nama])),
    [alatList],
  );

  const resolvedReviews = useMemo(() => {
    if (alatNameMap.size === 0) return reviews;
    return reviews.map((rev) => {
      if (rev.targetKey.startsWith("api-")) return rev;
      const liveNama = alatNameMap.get(rev.alatId);
      if (!liveNama || liveNama === rev.alatNama) return rev;
      return { ...rev, alatNama: liveNama };
    });
  }, [alatNameMap, reviews]);

  const resolvedQuestions = useMemo(() => {
    if (alatNameMap.size === 0) return questions;
    return questions.map((q) => {
      if (q.targetKey.startsWith("api-")) return q;
      const liveNama = alatNameMap.get(q.alatId);
      if (!liveNama || liveNama === q.alatNama) return q;
      return { ...q, alatNama: liveNama };
    });
  }, [alatNameMap, questions]);

  const reviewsRef = useRef<ReviewItem[]>([]);
  const questionsRef = useRef<QuestionItem[]>([]);
  const hasLoadedRemoteRef = useRef(false);
  const lastFetchAtRef = useRef(0);
  const inFlightRefreshRef = useRef<Promise<void> | null>(null);

  const persistReviews = useCallback((next: ReviewItem[]) => {
    reviewsRef.current = next;
    setReviews(next);
    writeFastCache(REVIEWS_STORAGE_KEY, JSON.stringify(next.slice(0, 80)));
  }, []);

  const persistQuestions = useCallback((next: QuestionItem[]) => {
    questionsRef.current = next;
    setQuestions(next);
    writeFastCache(QUESTIONS_STORAGE_KEY, JSON.stringify(next.slice(0, 80)));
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

  const refreshReviews = useCallback(
    async (force = false) => {
      if (inFlightRefreshRef.current) {
        return inFlightRefreshRef.current;
      }
      if (
        !force &&
        lastFetchAtRef.current > 0 &&
        Date.now() - lastFetchAtRef.current < REFRESH_COOLDOWN_MS
      ) {
        return;
      }

      const task = (async () => {
        try {
          const [revRes, qRes] = await Promise.all([
            supabase
              .from("ulasan")
              .select(
                "id, target_key, alat_id, alat_nama, user_id, author_name, author_email, rating, comment, admin_reply, admin_reply_at, created_at",
              )
              .order("created_at", { ascending: false })
              .limit(REVIEWS_FETCH_LIMIT),
            supabase
              .from("pertanyaan")
              .select(
                "id, target_key, alat_id, alat_nama, user_id, author_name, author_email, question, admin_answer, admin_answer_at, created_at",
              )
              .order("created_at", { ascending: false })
              .limit(REVIEWS_FETCH_LIMIT),
          ]);

          lastFetchAtRef.current = Date.now();

          if (!revRes.error && Array.isArray(revRes.data)) {
            const remoteReviews = (revRes.data as UlasanRow[]).map(
              mapRowToReview,
            );
            notifyRealtimeReviewChanges(remoteReviews);
            persistReviews(remoteReviews);
          }

          if (!qRes.error && Array.isArray(qRes.data)) {
            const remoteQuestions = (qRes.data as PertanyaanRow[]).map(
              mapRowToQuestion,
            );
            notifyRealtimeQuestionChanges(remoteQuestions);
            persistQuestions(remoteQuestions);
          }

          hasLoadedRemoteRef.current = true;
        } catch {
          // Gunakan cache lokal jika server belum terjangkau
        } finally {
          setIsLoadingReviews(false);
          inFlightRefreshRef.current = null;
        }
      })();

      inFlightRefreshRef.current = task;
      return task;
    },
    [
      notifyRealtimeQuestionChanges,
      notifyRealtimeReviewChanges,
      persistQuestions,
      persistReviews,
    ],
  );

  useEffect(() => {
    let isMounted = true;
    void Promise.all([
      readFastCache(REVIEWS_STORAGE_KEY),
      readFastCache(QUESTIONS_STORAGE_KEY),
    ]).then(([storedRev, storedQ]) => {
      if (!isMounted || hasLoadedRemoteRef.current) return;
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
    hasLoadedRemoteRef.current = false;
    lastFetchAtRef.current = 0;
    void refreshReviews(true);
  }, [refreshReviews, session?.user.id]);

  useEffect(() => {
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

    const handleReviewPayload = (payload: {
      eventType: string;
      new: Record<string, unknown>;
      old: Record<string, unknown>;
    }) => {
      if (payload.eventType === "DELETE") {
        const deletedId =
          typeof payload.old?.id === "string" ? payload.old.id : null;
        if (deletedId) {
          const next = reviewsRef.current.filter((r) => r.id !== deletedId);
          void persistReviews(next);
        }
        return;
      }

      const row = payload.new as Partial<UlasanRow>;
      if (!row || typeof row.id !== "string") {
        void refreshReviews(true);
        return;
      }

      const mapped = mapRowToReview(row as UlasanRow);
      const next = [
        mapped,
        ...reviewsRef.current.filter((r) => r.id !== mapped.id),
      ].sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
      notifyRealtimeReviewChanges(next);
      persistReviews(next);
    };

    const handleQuestionPayload = (payload: {
      eventType: string;
      new: Record<string, unknown>;
      old: Record<string, unknown>;
    }) => {
      if (payload.eventType === "DELETE") {
        const deletedId =
          typeof payload.old?.id === "string" ? payload.old.id : null;
        if (deletedId) {
          const next = questionsRef.current.filter((q) => q.id !== deletedId);
          persistQuestions(next);
        }
        return;
      }

      const row = payload.new as Partial<PertanyaanRow>;
      if (!row || typeof row.id !== "string") {
        void refreshReviews(true);
        return;
      }

      const mapped = mapRowToQuestion(row as PertanyaanRow);
      const next = [
        mapped,
        ...questionsRef.current.filter((q) => q.id !== mapped.id),
      ].sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
      notifyRealtimeQuestionChanges(next);
      persistQuestions(next);
    };

    const setupChannel = async () => {
      if (isCancelled) return;

      const channelName = `reviews-questions-realtime-${session?.user.id ?? "anon"}`;
      activeChannel = supabase
        .channel(channelName)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "ulasan" },
          (payload) => {
            handleReviewPayload(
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
          { event: "*", schema: "public", table: "pertanyaan" },
          (payload) => {
            handleQuestionPayload(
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
            void refreshReviews(false);
          }
        });
    };

    void setupChannel();

    const appStateSub = AppState.addEventListener("change", (state) => {
      appStateCurrent = state;
      if (state === "active") {
        void refreshReviews(false);
      }
    });

    const reloadFromLocalStorage = () => {
      void Promise.all([
        readFastCache(REVIEWS_STORAGE_KEY),
        readFastCache(QUESTIONS_STORAGE_KEY),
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
        void refreshReviews(true);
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
        void refreshReviews(false);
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
      const intervalMs = isRealtimeSubscribed ? 30000 : 5000;
      if (Date.now() - lastFallbackSync >= intervalMs) {
        lastFallbackSync = Date.now();
        void refreshReviews(false);
      }
    }, 5000);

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
    notifyRealtimeQuestionChanges,
    notifyRealtimeReviewChanges,
    persistQuestions,
    persistReviews,
    refreshReviews,
    session?.access_token,
    session?.user.id,
  ]);

  const getReviewsForTool = useCallback(
    (targetKey: string, _alatId: number, _alatNama: string): ReviewItem[] => {
      return resolvedReviews.filter(
        (r) =>
          r.targetKey === targetKey &&
          !r.id.startsWith("rev-1-") &&
          !r.id.startsWith("rev-2-"),
      );
    },
    [resolvedReviews],
  );

  const getQuestionsForTool = useCallback(
    (targetKey: string, alatId: number, alatNama: string): QuestionItem[] => {
      const toolStored = resolvedQuestions.filter(
        (q) => q.targetKey === targetKey,
      );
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
    [resolvedQuestions],
  );

  const hasUserReviewedTool = useCallback(
    (targetKey: string, userEmail: string, userId?: string | null): boolean => {
      const normalizedEmail = userEmail.trim().toLowerCase();
      return resolvedReviews.some((r) => {
        if (r.targetKey !== targetKey) return false;
        if (r.id.startsWith("rev-1-") || r.id.startsWith("rev-2-")) return false;
        if (userId && r.userId) return r.userId === userId;
        return r.authorEmail.trim().toLowerCase() === normalizedEmail;
      });
    },
    [resolvedReviews],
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

      const alreadyReviewed = reviewsRef.current.some((r) => {
        if (r.targetKey !== input.targetKey) return false;
        if (r.id.startsWith("rev-1-") || r.id.startsWith("rev-2-")) return false;
        if (userId && r.userId) return r.userId === userId;
        return r.authorEmail.trim().toLowerCase() === authorEmail.trim().toLowerCase();
      });

      if (alreadyReviewed) {
        throw new Error(
          "Anda sudah memberikan ulasan untuk barang ini (maksimal 1 ulasan per barang).",
        );
      }

      const reviewId = `rev-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const { data, error } = await supabase
        .from("ulasan")
        .insert({
          id: reviewId,
          target_key: input.targetKey,
          alat_id: input.alatId,
          alat_nama: input.alatNama,
          user_id: userId,
          author_name: authorName,
          author_email: authorEmail,
          rating: Math.min(5, Math.max(1, Math.round(input.rating))),
          comment: cleanComment,
          created_at: nowIso,
        })
        .select(
          "id, target_key, alat_id, alat_nama, user_id, author_name, author_email, rating, comment, admin_reply, admin_reply_at, created_at",
        )
        .single();

      if (error || !data) {
        if (isMissingTableError(error)) {
          throw new Error("Tabel ulasan belum tersedia. Jalankan schema.sql di Supabase.");
        }
        if (error?.code === "23505") {
          throw new Error(
            "Anda sudah memberikan ulasan untuk barang ini (maksimal 1 ulasan per barang).",
          );
        }
        if (error?.code === "42501") {
          throw new Error(
            "Anda hanya dapat memberikan ulasan pada barang yang sudah Anda sewa (status Disewa/Selesai).",
          );
        }
        throw new Error(
          `Ulasan tidak berhasil disimpan: ${error?.message ?? "Data tidak kembali dari server."}`,
        );
      }

      const savedReview = mapRowToReview(data as UlasanRow);
      const nextList = [
        savedReview,
        ...reviewsRef.current.filter((r) => r.id !== savedReview.id),
      ];
      persistReviews(nextList);
      postBroadcastSync("reviews");

      void sendRemoteNotificationToTarget({
        targetRole: "admin",
        type: "system",
        title: "Ulasan Baru Masuk",
        body: `${savedReview.author} memberi ${savedReview.rating}★ pada ${savedReview.alatNama}.`,
        route: "/detail",
        params: parseDetailRouteParams(
          savedReview.targetKey,
          savedReview.alatId,
        ),
      });
    },
    [isAdmin, persistReviews, sendRemoteNotificationToTarget, session],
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

      // Update the existing row, rather than upsert (which also needs INSERT
      // permission and can fail under admin-only UPDATE RLS).
      const { data, error } = await supabase
        .from("ulasan")
        .update({ admin_reply: cleanReply, admin_reply_at: nowIso })
        .eq("id", review.id)
        .select(
          "id, target_key, alat_id, alat_nama, user_id, author_name, author_email, rating, comment, admin_reply, admin_reply_at, created_at",
        )
        .maybeSingle();

      if (error) {
        if (isMissingTableError(error)) {
          throw new Error("Tabel ulasan belum tersedia. Jalankan schema.sql di Supabase.");
        }
        throw new Error(`Balasan tidak berhasil disimpan: ${error.message}`);
      }

      if (!data) {
        throw new Error("Ulasan tidak ditemukan atau akun ini tidak diizinkan membalasnya.");
      }

      const updatedReview = mapRowToReview(data as UlasanRow);
      const exists = reviewsRef.current.some((r) => r.id === updatedReview.id);
      const nextList = exists
        ? reviewsRef.current.map((r) =>
            r.id === updatedReview.id ? updatedReview : r,
          )
        : [updatedReview, ...reviewsRef.current];

      persistReviews(nextList);
      postBroadcastSync("reviews");

      void sendRemoteNotificationToTarget({
        targetRole: "user",
        targetUserId: updatedReview.userId,
        targetEmail: updatedReview.authorEmail,
        type: "system",
        title: "Balasan Admin di Ulasan",
        body: `Admin membalas ulasan Anda pada ${updatedReview.alatNama}.`,
        route: "/detail",
        params: parseDetailRouteParams(
          updatedReview.targetKey,
          updatedReview.alatId,
        ),
      });
    },
    [isAdmin, persistReviews, sendRemoteNotificationToTarget],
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
      persistQuestions(nextList);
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
      } else if (!error) {
        void sendRemoteNotificationToTarget({
          targetRole: "admin",
          type: "system",
          title: "Pertanyaan Baru",
          body: `${newQuestion.author} bertanya tentang ${newQuestion.alatNama}.`,
          route: "/detail",
          params: {
            ...(newQuestion.targetKey.startsWith("api-")
              ? { id: String(newQuestion.alatId), source: "api" }
              : { id: String(newQuestion.alatId) }),
            tab: "questions",
          },
        });
      }
    },
    [isAdmin, persistQuestions, sendRemoteNotificationToTarget, session],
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

      persistQuestions(nextList);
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
      } else if (!error && (updatedQuestion.userId || updatedQuestion.authorEmail !== "-")) {
        void sendRemoteNotificationToTarget({
          targetRole: "user",
          targetUserId: updatedQuestion.userId,
          targetEmail: updatedQuestion.authorEmail,
          type: "system",
          title: "Pertanyaan Dijawab Admin",
          body: `Admin menjawab pertanyaan Anda pada ${updatedQuestion.alatNama}.`,
          route: "/detail",
          params: {
            ...(updatedQuestion.targetKey.startsWith("api-")
              ? { id: String(updatedQuestion.alatId), source: "api" }
              : { id: String(updatedQuestion.alatId) }),
            tab: "questions",
          },
        });
      }
    },
    [isAdmin, persistQuestions, sendRemoteNotificationToTarget],
  );

  return (
    <ReviewContext.Provider
      value={{
        reviews: resolvedReviews,
        questions: resolvedQuestions,
        isLoadingReviews,
        refreshReviews,
        getReviewsForTool,
        hasUserReviewedTool,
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
