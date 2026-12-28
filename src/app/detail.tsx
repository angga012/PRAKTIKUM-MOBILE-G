import { useMemo, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import Ionicons from "@expo/vector-icons/Ionicons";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAlat } from "../contexts/AlatContext";
import { useAuth } from "../contexts/AuthContexts";
import { useFavorites } from "../contexts/FavoritesContext";
import { useNotifications } from "../contexts/NotificationContext";
import { useSewa } from "../contexts/SewaContext";
import { pickImageFile } from "../lib/imagePicker";
import type { Alat } from "../Types/alat";
import type { ApiTool } from "../Types/api";

const isWeb = Platform.OS === "web";

type DetailTab = "detail" | "reviews" | "questions" | "rules";

type ReviewItem = {
  id: string;
  author: string;
  rating: number;
  date: string;
  comment: string;
};

type QuestionItem = {
  id: string;
  author: string;
  question: string;
  answer: string;
};

const DURATION_OPTIONS = [1, 2, 3, 5, 7] as const;

const GALLERY_VIEWS = [
  { key: "main", label: "Utama", contentFit: "cover" as const },
  { key: "studio", label: "Penuh", contentFit: "contain" as const },
  { key: "angle", label: "Detail", contentFit: "cover" as const },
];

const DEFAULT_REVIEWS: ReviewItem[] = [
  {
    id: "rev-1",
    author: "Andi Pratama",
    rating: 5,
    date: "2 hari lalu",
    comment:
      "Alat bersih, terawat, dan langsung siap dipakai di proyek. Proses verifikasi QRIS juga cepat.",
  },
  {
    id: "rev-2",
    author: "Rizky Hidayat",
    rating: 5,
    date: "1 minggu lalu",
    comment:
      "Performa sangat mantap dan stok sesuai aplikasi. Sangat membantu untuk pekerjaan harian.",
  },
];

const DEFAULT_QUESTIONS: QuestionItem[] = [
  {
    id: "q-1",
    author: "Budi Santoso",
    question: "Apakah alat sudah dicek kondisinya sebelum disewa?",
    answer:
      "Ya, setiap unit diperiksa kelayakan fungsi dan kelengkapannya sebelum diserahkan kepada penyewa.",
  },
  {
    id: "q-2",
    author: "Siti Rahma",
    question: "Bagaimana cara konfirmasi pembayaran setelah scan QRIS?",
    answer:
      "Unggah foto bukti transfer pada formulir sewa, lalu Admin akan memverifikasi pesanan Anda.",
  },
];

function getCategoryIcon(category: string): keyof typeof Ionicons.glyphMap {
  const normalized = category.toLowerCase();
  if (normalized.includes("listrik")) return "flash";
  if (normalized.includes("kerja")) return "hammer";
  if (normalized.includes("berat")) return "construct";
  return "cube";
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export default function DetailScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    id?: string;
    source?: string;
    nama?: string;
    kategori?: string;
    hargaSewa?: string;
    stok?: string;
    deskripsi?: string;
    gambar?: string;
  }>();
  const { alatList, updateAlat } = useAlat();
  const { session } = useAuth();
  const {
    isAlatLiked,
    toggleAlatLike,
    isApiToolLiked,
    toggleApiToolLike,
    likedApiTools,
  } = useFavorites();
  const { pushInAppNotification } = useNotifications();
  const { createPesanan, qrisImage } = useSewa();

  const [apiStockOverride, setApiStockOverride] = useState<number | null>(null);

  const catalogAlat = alatList.find((item) => item.id === Number(params.id));
  const isApiItem = !catalogAlat && params.source === "api";

  const apiTool: ApiTool | undefined = useMemo(() => {
    if (!isApiItem) return undefined;
    const numericId = Number(params.id);
    const fromLiked = likedApiTools.find((item) => item.id === numericId);
    if (params.nama && params.gambar) {
      return {
        id: numericId,
        title: params.nama,
        description: params.deskripsi ?? "",
        thumbnail: params.gambar,
      };
    }
    return fromLiked;
  }, [
    isApiItem,
    likedApiTools,
    params.deskripsi,
    params.gambar,
    params.id,
    params.nama,
  ]);

  const alat: Alat | undefined = useMemo(() => {
    if (catalogAlat) return catalogAlat;
    if (!isApiItem || !apiTool) return undefined;
    const initialStok = Number(params.stok) || 3;
    return {
      id: apiTool.id,
      nama: apiTool.title,
      kategori: params.kategori || "Peralatan Kerja",
      hargaSewa: Number(params.hargaSewa) || 35000,
      stok: apiStockOverride ?? initialStok,
      deskripsi: apiTool.description,
      gambar: apiTool.thumbnail,
    };
  }, [
    apiStockOverride,
    apiTool,
    catalogAlat,
    isApiItem,
    params.hargaSewa,
    params.kategori,
    params.stok,
  ]);

  const [activeTab, setActiveTab] = useState<DetailTab>("detail");
  const [activeSlide, setActiveSlide] = useState(0);
  const [selectedDays, setSelectedDays] = useState<number>(1);

  const [customReviews, setCustomReviews] = useState<ReviewItem[]>([]);
  const [newReviewText, setNewReviewText] = useState("");
  const [newReviewRating, setNewReviewRating] = useState(5);

  const [customQuestions, setCustomQuestions] = useState<QuestionItem[]>([]);
  const [newQuestionText, setNewQuestionText] = useState("");

  const [modalVisible, setModalVisible] = useState(false);
  const [jumlahText, setJumlahText] = useState("1");
  const [hariText, setHariText] = useState("1");
  const [buktiBayar, setBuktiBayar] = useState("");
  const [buktiName, setBuktiName] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const reviews = useMemo(
    () => [...customReviews, ...DEFAULT_REVIEWS],
    [customReviews],
  );
  const questions = useMemo(
    () => [...customQuestions, ...DEFAULT_QUESTIONS],
    [customQuestions],
  );

  const handleKembali = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace("/");
  };

  if (!alat) {
    return (
      <View style={styles.outerContainer}>
        <StatusBar style="dark" />
        <View style={styles.container}>
          <View
            style={[
              styles.header,
              { paddingTop: isWeb ? 18 : Math.max(insets.top + 8, 16) },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Kembali"
              style={styles.circleIconBtn}
              onPress={handleKembali}
            >
              <Ionicons name="arrow-back" size={20} color="#111827" />
            </Pressable>
            <Text style={styles.headerTitle}>Detail</Text>
            <View style={styles.headerSpacer} />
          </View>
          <View style={styles.emptyState}>
            <Ionicons name="alert-circle-outline" size={40} color="#6B7280" />
            <Text style={styles.error}>Data alat tidak ditemukan.</Text>
          </View>
        </View>
      </View>
    );
  }

  const liked = isApiItem ? isApiToolLiked(alat.id) : isAlatLiked(alat.id);
  const jumlahNum = Math.max(0, Number(jumlahText) || 0);
  const hariNum = Math.max(0, Number(hariText) || 0);
  const totalHarga = alat.hargaSewa * jumlahNum * hariNum;
  const estimatedHarga = alat.hargaSewa * selectedDays;
  const activeView = GALLERY_VIEWS[activeSlide] ?? GALLERY_VIEWS[0];
  const topReview = reviews[0];

  const penyewaNama =
    (typeof session?.user.user_metadata?.name === "string" &&
      session.user.user_metadata.name.trim()) ||
    session?.user.email?.split("@")[0] ||
    "Pengguna";
  const penyewaEmail = session?.user.email ?? "-";

  const topPadding = isWeb ? 18 : Math.max(insets.top + 8, 16);
  const bottomBarOffset = isWeb ? 20 : Math.max(insets.bottom + 12, 16);
  const scrollBottomPadding = bottomBarOffset + 94;

  function openRentModal() {
    setJumlahText("1");
    setHariText(String(selectedDays));
    setBuktiBayar("");
    setBuktiName("");
    setFormError(null);
    setModalVisible(true);
  }

  async function handlePickBukti() {
    try {
      const picked = await pickImageFile();
      if (!picked) return;
      setBuktiBayar(picked.uri);
      setBuktiName(picked.name);
      setFormError(null);
    } catch {
      setFormError("Gagal memilih file bukti pembayaran.");
    }
  }

  async function handleConfirmRent() {
    if (!alat || isSubmitting) return;
    setFormError(null);

    const qty = Number(jumlahText);
    const days = Number(hariText);

    if (!Number.isInteger(qty) || qty < 1) {
      setFormError("Jumlah sewa minimal 1 unit.");
      return;
    }
    if (qty > alat.stok) {
      setFormError(`Stok tidak cukup. Tersisa ${alat.stok} unit.`);
      return;
    }
    if (!Number.isInteger(days) || days < 1) {
      setFormError("Durasi sewa minimal 1 hari.");
      return;
    }

    setIsSubmitting(true);
    try {
      await createPesanan({
        alatId: alat.id,
        alatNama: alat.nama,
        alatGambar: alat.gambar,
        penyewaNama,
        penyewaEmail,
        jumlah: qty,
        hari: days,
        totalHarga: alat.hargaSewa * qty * days,
        buktiBayar: buktiBayar || undefined,
      });

      if (!isApiItem) {
        await updateAlat(alat.id, {
          nama: alat.nama,
          kategori: alat.kategori,
          hargaSewa: alat.hargaSewa,
          stok: alat.stok - qty,
          deskripsi: alat.deskripsi,
          gambar: alat.gambar,
        });
      } else {
        setApiStockOverride(Math.max(0, alat.stok - qty));
      }

      void pushInAppNotification({
        type: "rent",
        title: "Barang Berhasil Disewa",
        body: `${alat.nama} (${qty} unit, ${days} hari) berhasil diajukan untuk disewa.`,
        route: "/pesanan",
      });

      setModalVisible(false);
      setSuccessMsg(
        `Pengajuan sewa ${alat.nama} (${qty} unit, ${days} hari) berhasil dikirim ke Admin! Cek status di Profil -> Riwayat Sewa.`,
      );
    } catch {
      setFormError("Gagal memproses pengajuan sewa.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleAddReview() {
    const trimmed = newReviewText.trim();
    if (!trimmed) return;
    setCustomReviews((prev) => [
      {
        id: `rev-${Date.now()}`,
        author: penyewaNama,
        rating: newReviewRating,
        date: "Baru saja",
        comment: trimmed,
      },
      ...prev,
    ]);
    setNewReviewText("");
    setNewReviewRating(5);
  }

  function handleAddQuestion() {
    const trimmed = newQuestionText.trim();
    if (!trimmed) return;
    setCustomQuestions((prev) => [
      {
        id: `q-${Date.now()}`,
        author: penyewaNama,
        question: trimmed,
        answer: "Pertanyaan Anda telah dicatat. Admin akan segera menanggapi.",
      },
      ...prev,
    ]);
    setNewQuestionText("");
  }

  return (
    <View style={styles.outerContainer}>
      <StatusBar style="dark" />
      <View style={styles.container}>
        <View style={[styles.header, { paddingTop: topPadding }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Kembali"
            style={({ pressed }) => [
              styles.circleIconBtn,
              pressed && styles.pressed,
            ]}
            onPress={handleKembali}
          >
            <Ionicons name="arrow-back" size={20} color="#111827" />
          </Pressable>

          <Text style={styles.headerTitle}>Detail</Text>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              liked ? `Hapus ${alat.nama} dari disukai` : `Sukai ${alat.nama}`
            }
            accessibilityState={{ selected: liked }}
            onPress={() => {
              if (isApiItem && apiTool) {
                void toggleApiToolLike(apiTool);
              } else {
                void toggleAlatLike(alat.id);
              }
            }}
            style={({ pressed }) => [
              styles.circleIconBtn,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons
              name={liked ? "heart" : "heart-outline"}
              size={20}
              color={liked ? "#5639F5" : "#111827"}
            />
          </Pressable>
        </View>

        <View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tabsRow}
          >
            {[
              { key: "detail" as const, label: "Detail" },
              {
                key: "reviews" as const,
                label: "Ulasan",
                count: reviews.length,
              },
              {
                key: "questions" as const,
                label: "Pertanyaan",
                count: questions.length,
              },
              { key: "rules" as const, label: "Aturan Sewa" },
            ].map((tab) => {
              const isActive = activeTab === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: isActive }}
                  onPress={() => setActiveTab(tab.key)}
                  style={({ pressed }) => [
                    styles.tabPill,
                    isActive && styles.tabPillActive,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text
                    style={[
                      styles.tabPillText,
                      isActive && styles.tabPillTextActive,
                    ]}
                  >
                    {tab.label}
                  </Text>
                  {typeof tab.count === "number" && (
                    <Text style={styles.tabPillCount}>{tab.count}</Text>
                  )}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: scrollBottomPadding },
          ]}
        >
          {successMsg && (
            <View style={styles.successBanner}>
              <Ionicons
                name="checkmark-circle-outline"
                size={20}
                color="#065F46"
              />
              <Text style={styles.successBannerText}>{successMsg}</Text>
            </View>
          )}

          {activeTab === "detail" && (
            <>
              <View style={styles.heroCard}>
                <Image
                  source={{ uri: alat.gambar }}
                  style={[
                    styles.heroImage,
                    activeSlide === 2 && styles.heroImageZoomed,
                  ]}
                  contentFit={activeView.contentFit}
                  transition={200}
                />

                <View
                  style={[
                    styles.topBadgePill,
                    alat.stok <= 0 && styles.topBadgePillEmpty,
                  ]}
                >
                  <Text
                    style={[
                      styles.topBadgeText,
                      alat.stok <= 0 && styles.topBadgeTextEmpty,
                    ]}
                  >
                    {alat.stok >= 3
                      ? "Top item"
                      : alat.stok > 0
                        ? "Tersedia"
                        : "Stok habis"}
                  </Text>
                </View>

                <View style={styles.brandCircle}>
                  <Ionicons
                    name={getCategoryIcon(alat.kategori)}
                    size={16}
                    color="#FFFFFF"
                  />
                </View>

                <View style={styles.dotsOverlay}>
                  {GALLERY_VIEWS.map((view, idx) => {
                    const active = idx === activeSlide;
                    return (
                      <Pressable
                        key={view.key}
                        accessibilityRole="button"
                        accessibilityLabel={`Tampilan ${view.label}`}
                        onPress={() => setActiveSlide(idx)}
                        hitSlop={6}
                        style={[styles.dot, active && styles.dotActive]}
                      />
                    );
                  })}
                </View>
              </View>

              <View style={styles.detailCard}>
                <Text style={styles.itemTitle}>{alat.nama}</Text>
                <Text style={styles.itemDescription}>{alat.deskripsi}</Text>

                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.sectionLabel}>
                    Tampilan{" "}
                    <Text style={styles.sectionLabelMuted}>
                      {activeView.label}
                    </Text>
                  </Text>
                  <Text style={styles.stockMeta}>
                    {alat.kategori} • Stok {alat.stok}
                  </Text>
                </View>

                <View style={styles.thumbRow}>
                  {GALLERY_VIEWS.map((view, idx) => {
                    const selected = idx === activeSlide;
                    return (
                      <Pressable
                        key={view.key}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        onPress={() => setActiveSlide(idx)}
                        style={[
                          styles.thumbBox,
                          selected && styles.thumbBoxSelected,
                        ]}
                      >
                        <Image
                          source={{ uri: alat.gambar }}
                          style={[
                            styles.thumbImage,
                            idx === 2 && styles.thumbImageZoomed,
                          ]}
                          contentFit={view.contentFit}
                        />
                      </Pressable>
                    );
                  })}
                </View>

                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.sectionLabel}>
                    Durasi{" "}
                    <Text style={styles.sectionLabelMuted}>
                      {selectedDays} Hari
                    </Text>
                  </Text>
                  <Text style={styles.rateHint}>
                    Rp {alat.hargaSewa.toLocaleString("id-ID")} / hari
                  </Text>
                </View>

                <View style={styles.durationRow}>
                  {DURATION_OPTIONS.map((days) => {
                    const selected = selectedDays === days;
                    return (
                      <Pressable
                        key={days}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        onPress={() => setSelectedDays(days)}
                        style={({ pressed }) => [
                          styles.durationPill,
                          selected && styles.durationPillSelected,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text
                          style={[
                            styles.durationPillText,
                            selected && styles.durationPillTextSelected,
                          ]}
                        >
                          {days}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={styles.reviewsPreviewBlock}>
                  <View style={styles.reviewsHeader}>
                    <Text style={styles.sectionLabel}>Ulasan</Text>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setActiveTab("reviews")}
                    >
                      <Text style={styles.seeAllText}>
                        Lihat semua ({reviews.length})
                      </Text>
                    </Pressable>
                  </View>

                  {topReview && (
                    <View style={styles.reviewItem}>
                      <View style={styles.reviewTopRow}>
                        <View style={styles.reviewAuthorRow}>
                          <View style={styles.reviewerAvatar}>
                            <Text style={styles.reviewerInitials}>
                              {getInitials(topReview.author)}
                            </Text>
                          </View>
                          <Text style={styles.reviewerName}>
                            {topReview.author}
                          </Text>
                        </View>
                        <View style={styles.ratingInline}>
                          <Text style={styles.ratingText}>
                            {topReview.rating}/5
                          </Text>
                          <Ionicons name="star" size={14} color="#FACC15" />
                        </View>
                      </View>
                      <Text style={styles.reviewSnippet} numberOfLines={2}>
                        {topReview.comment}
                      </Text>
                    </View>
                  )}
                </View>
              </View>
            </>
          )}

          {activeTab === "reviews" && (
            <View style={styles.detailCard}>
              <View style={styles.tabSectionHeader}>
                <View>
                  <Text style={styles.itemTitle}>Ulasan Penyewa</Text>
                  <Text style={styles.sectionLabelMuted}>
                    {reviews.length} ulasan untuk {alat.nama}
                  </Text>
                </View>
                <View style={styles.ratingSummaryPill}>
                  <Ionicons name="star" size={15} color="#FACC15" />
                  <Text style={styles.ratingSummaryText}>5.0</Text>
                </View>
              </View>

              <View style={styles.composeCard}>
                <Text style={styles.composeTitle}>Tulis Ulasan Anda</Text>
                <View style={styles.starSelectRow}>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Pressable
                      key={star}
                      onPress={() => setNewReviewRating(star)}
                      hitSlop={4}
                    >
                      <Ionicons
                        name={star <= newReviewRating ? "star" : "star-outline"}
                        size={20}
                        color="#FACC15"
                      />
                    </Pressable>
                  ))}
                </View>
                <TextInput
                  value={newReviewText}
                  onChangeText={setNewReviewText}
                  placeholder="Bagikan pengalaman Anda menggunakan alat ini..."
                  placeholderTextColor="#9CA3AF"
                  multiline
                  style={styles.composeInput}
                />
                <Pressable
                  onPress={handleAddReview}
                  style={({ pressed }) => [
                    styles.composeBtn,
                    !newReviewText.trim() && styles.buttonDisabled,
                    pressed && styles.pressed,
                  ]}
                  disabled={!newReviewText.trim()}
                >
                  <Text style={styles.composeBtnText}>Kirim Ulasan</Text>
                </Pressable>
              </View>

              <View style={styles.listGap}>
                {reviews.map((rev) => (
                  <View key={rev.id} style={styles.listCard}>
                    <View style={styles.reviewTopRow}>
                      <View style={styles.reviewAuthorRow}>
                        <View style={styles.reviewerAvatar}>
                          <Text style={styles.reviewerInitials}>
                            {getInitials(rev.author)}
                          </Text>
                        </View>
                        <View>
                          <Text style={styles.reviewerName}>{rev.author}</Text>
                          <Text style={styles.reviewDate}>{rev.date}</Text>
                        </View>
                      </View>
                      <View style={styles.ratingInline}>
                        <Text style={styles.ratingText}>{rev.rating}/5</Text>
                        <Ionicons name="star" size={14} color="#FACC15" />
                      </View>
                    </View>
                    <Text style={styles.reviewBody}>{rev.comment}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {activeTab === "questions" && (
            <View style={styles.detailCard}>
              <Text style={styles.itemTitle}>Pertanyaan & Jawaban</Text>
              <Text style={[styles.sectionLabelMuted, styles.tabSubtext]}>
                Tanyakan hal seputar penggunaan atau penyewaan {alat.nama}.
              </Text>

              <View style={styles.composeCard}>
                <TextInput
                  value={newQuestionText}
                  onChangeText={setNewQuestionText}
                  placeholder="Tulis pertanyaan tentang alat ini..."
                  placeholderTextColor="#9CA3AF"
                  style={styles.composeInput}
                />
                <Pressable
                  onPress={handleAddQuestion}
                  style={({ pressed }) => [
                    styles.composeBtn,
                    !newQuestionText.trim() && styles.buttonDisabled,
                    pressed && styles.pressed,
                  ]}
                  disabled={!newQuestionText.trim()}
                >
                  <Text style={styles.composeBtnText}>Ajukan Pertanyaan</Text>
                </Pressable>
              </View>

              <View style={styles.listGap}>
                {questions.map((item) => (
                  <View key={item.id} style={styles.listCard}>
                    <Text style={styles.qaQuestion}>Q: {item.question}</Text>
                    <Text style={styles.qaAuthor}>Oleh {item.author}</Text>
                    <Text style={styles.qaAnswer}>{item.answer}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {activeTab === "rules" && (
            <View style={styles.detailCard}>
              <Text style={styles.itemTitle}>Aturan & Informasi Sewa</Text>
              <Text style={[styles.sectionLabelMuted, styles.tabSubtext]}>
                Ketentuan penyewaan untuk {alat.nama}
              </Text>

              <View style={styles.listGap}>
                {[
                  {
                    icon: "pricetag-outline" as const,
                    title: "Tarif Sewa Harian",
                    desc: `Rp ${alat.hargaSewa.toLocaleString("id-ID")} per unit setiap hari.`,
                  },
                  {
                    icon: "cube-outline" as const,
                    title: "Ketersediaan Stok",
                    desc: `${alat.stok} unit tersedia dan siap disewa.`,
                  },
                  {
                    icon: "qr-code-outline" as const,
                    title: "Pembayaran QRIS",
                    desc: "Pembayaran dilakukan via QRIS dan diverifikasi oleh Admin sebelum unit disiapkan.",
                  },
                  {
                    icon: "shield-checkmark-outline" as const,
                    title: "Pengembalian Unit",
                    desc: "Harap mengembalikan alat tepat waktu dalam kondisi bersih dan berfungsi baik.",
                  },
                ].map((rule) => (
                  <View key={rule.title} style={styles.ruleRow}>
                    <View style={styles.ruleIconBox}>
                      <Ionicons name={rule.icon} size={18} color="#5639F5" />
                    </View>
                    <View style={styles.ruleContent}>
                      <Text style={styles.ruleTitle}>{rule.title}</Text>
                      <Text style={styles.ruleDesc}>{rule.desc}</Text>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          )}
        </ScrollView>

        <View
          style={[
            styles.floatingBar,
            { bottom: bottomBarOffset },
          ]}
        >
          <Text style={styles.floatingDailyPrice} numberOfLines={1}>
            Rp {estimatedHarga.toLocaleString("id-ID")}
            {selectedDays === 1 ? "/hr" : `/${selectedDays} hr`}
          </Text>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              alat.stok > 0
                ? `Sewa sekarang seharga Rp ${estimatedHarga.toLocaleString("id-ID")}`
                : "Stok habis"
            }
            disabled={alat.stok <= 0}
            onPress={openRentModal}
            style={({ pressed }) => [
              styles.floatingCtaButton,
              alat.stok <= 0 && styles.floatingCtaDisabled,
              pressed && alat.stok > 0 && styles.pressed,
            ]}
          >
            <Ionicons name="basket-outline" size={18} color="#FFFFFF" />
            <Text style={styles.floatingCtaText} numberOfLines={1}>
              {alat.stok > 0 ? "Sewa" : "Stok Habis"}
            </Text>
          </Pressable>
        </View>

        <Modal
          visible={modalVisible}
          animationType="slide"
          transparent
          onRequestClose={() => setModalVisible(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Sewa & Bayar QRIS</Text>
                <Pressable onPress={() => setModalVisible(false)}>
                  <Ionicons name="close" size={24} color="#64748B" />
                </Pressable>
              </View>

              <ScrollView showsVerticalScrollIndicator={false}>
                <Text style={styles.modalItemTitle}>{alat.nama}</Text>
                <Text style={styles.modalItemSub}>
                  Rp {alat.hargaSewa.toLocaleString("id-ID")} / hari • Stok:{" "}
                  {alat.stok} unit
                </Text>

                <View style={styles.rowTwo}>
                  <View style={styles.halfCol}>
                    <Text style={styles.inputLabel}>Jumlah Unit</Text>
                    <TextInput
                      value={jumlahText}
                      onChangeText={setJumlahText}
                      keyboardType="numeric"
                      placeholder="1"
                      style={styles.input}
                    />
                  </View>
                  <View style={styles.halfCol}>
                    <Text style={styles.inputLabel}>Durasi (Hari)</Text>
                    <TextInput
                      value={hariText}
                      onChangeText={setHariText}
                      keyboardType="numeric"
                      placeholder="1"
                      style={styles.input}
                    />
                  </View>
                </View>

                <View style={styles.totalBox}>
                  <Text style={styles.totalLabel}>Total Pembayaran</Text>
                  <Text style={styles.totalValue}>
                    Rp {totalHarga.toLocaleString("id-ID")}
                  </Text>
                </View>

                <Text style={styles.inputLabel}>Scan QRIS Pembayaran</Text>
                {qrisImage ? (
                  <View style={styles.qrisBox}>
                    <Image
                      source={{ uri: qrisImage }}
                      style={styles.qrisImage}
                      contentFit="contain"
                    />
                    <Text style={styles.qrisHint}>
                      Silakan scan QRIS di atas sesuai total pembayaran.
                    </Text>
                  </View>
                ) : (
                  <View style={styles.qrisEmptyBox}>
                    <Ionicons
                      name="qr-code-outline"
                      size={28}
                      color="#64748B"
                    />
                    <Text style={styles.qrisEmptyText}>
                      Admin belum mengunggah foto QRIS. Anda tetap dapat
                      mengajukan sewa untuk dikonfirmasi Admin.
                    </Text>
                  </View>
                )}

                <Text style={styles.inputLabel}>
                  Upload Bukti Pembayaran (Opsional)
                </Text>
                <View style={styles.uploadRow}>
                  <Pressable
                    onPress={() => void handlePickBukti()}
                    style={styles.uploadBtn}
                  >
                    <Ionicons
                      name="cloud-upload-outline"
                      size={16}
                      color="#18181B"
                    />
                    <Text style={styles.uploadBtnText}>
                      {buktiBayar ? "Ganti Bukti" : "Pilih Foto Bukti"}
                    </Text>
                  </Pressable>
                  <Text numberOfLines={1} style={styles.uploadFileName}>
                    {buktiName || "Belum ada file"}
                  </Text>
                </View>

                {formError && <Text style={styles.formError}>{formError}</Text>}

                <Pressable
                  disabled={isSubmitting}
                  onPress={() => void handleConfirmRent()}
                  style={[
                    styles.submitButton,
                    isSubmitting && styles.buttonDisabled,
                  ]}
                >
                  <Text style={styles.submitButtonText}>
                    {isSubmitting
                      ? "Mengirim..."
                      : "Konfirmasi Pembayaran & Ajukan Sewa"}
                  </Text>
                </Pressable>
              </ScrollView>
            </View>
          </View>
        </Modal>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outerContainer: {
    flex: 1,
    backgroundColor: isWeb ? "#ECEEF4" : "#F7F7FA",
    alignItems: "center",
  },
  container: {
    flex: 1,
    width: "100%",
    maxWidth: isWeb ? 680 : 900,
    backgroundColor: "#F7F7FA",
    position: "relative",
    overflow: "hidden",
  },
  header: {
    paddingHorizontal: 18,
    paddingBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#F7F7FA",
  },
  circleIconBtn: {
    width: 44,
    height: 44,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    justifyContent: "center",
    alignItems: "center",
    boxShadow: "0px 4px 12px rgba(17, 24, 39, 0.06)",
    elevation: 2,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#111827",
  },
  headerSpacer: {
    width: 44,
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.97 }],
  },
  tabsRow: {
    paddingHorizontal: 18,
    paddingBottom: 12,
    gap: 10,
    flexDirection: "row",
    alignItems: "center",
  },
  tabPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    boxShadow: "0px 3px 10px rgba(17, 24, 39, 0.04)",
    elevation: 1,
  },
  tabPillActive: {
    borderWidth: 1.5,
    borderColor: "#5639F5",
  },
  tabPillText: {
    fontSize: 13.5,
    fontWeight: "600",
    color: "#4B5563",
  },
  tabPillTextActive: {
    color: "#111827",
    fontWeight: "700",
  },
  tabPillCount: {
    fontSize: 13,
    fontWeight: "600",
    color: "#9CA3AF",
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 2,
  },
  successBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#6EE7B7",
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
  },
  successBannerText: {
    flex: 1,
    color: "#065F46",
    fontSize: 13,
    fontWeight: "600",
    lineHeight: 19,
  },
  heroCard: {
    width: "100%",
    height: isWeb ? 320 : 264,
    borderRadius: 24,
    backgroundColor: "#E5E7EB",
    overflow: "hidden",
    position: "relative",
    marginBottom: 14,
  },
  heroImage: {
    width: "100%",
    height: "100%",
  },
  heroImageZoomed: {
    transform: [{ scale: 1.12 }],
  },
  topBadgePill: {
    position: "absolute",
    top: 14,
    left: 14,
    backgroundColor: "#FAD94B",
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  topBadgePillEmpty: {
    backgroundColor: "#FEE2E2",
  },
  topBadgeText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#111827",
  },
  topBadgeTextEmpty: {
    color: "#B91C1C",
  },
  brandCircle: {
    position: "absolute",
    top: 14,
    right: 14,
    width: 34,
    height: 34,
    borderRadius: 999,
    backgroundColor: "#111827",
    alignItems: "center",
    justifyContent: "center",
  },
  dotsOverlay: {
    position: "absolute",
    bottom: 12,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(255, 255, 255, 0.72)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#CBD5E1",
  },
  dotActive: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#5639F5",
  },
  detailCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 26,
    padding: 20,
    boxShadow: "0px 6px 20px rgba(17, 24, 39, 0.04)",
    elevation: 2,
  },
  itemTitle: {
    fontSize: 21,
    fontWeight: "800",
    color: "#111827",
    letterSpacing: -0.3,
  },
  itemDescription: {
    fontSize: 13.5,
    lineHeight: 20,
    color: "#6B7280",
    marginTop: 8,
    marginBottom: 18,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 12,
  },
  sectionLabel: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#111827",
  },
  sectionLabelMuted: {
    fontSize: 13.5,
    fontWeight: "500",
    color: "#6B7280",
  },
  stockMeta: {
    fontSize: 12,
    fontWeight: "600",
    color: "#6B7280",
  },
  rateHint: {
    fontSize: 12,
    fontWeight: "600",
    color: "#5639F5",
  },
  thumbRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 20,
  },
  thumbBox: {
    flex: 1,
    height: 74,
    borderRadius: 16,
    backgroundColor: "#F6F6F9",
    borderWidth: 1,
    borderColor: "#ECEEF2",
    padding: 6,
    overflow: "hidden",
    justifyContent: "center",
    alignItems: "center",
  },
  thumbBoxSelected: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#5639F5",
  },
  thumbImage: {
    width: "100%",
    height: "100%",
    borderRadius: 10,
  },
  thumbImageZoomed: {
    transform: [{ scale: 1.15 }],
  },
  durationRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 22,
  },
  durationPill: {
    flex: 1,
    height: 44,
    borderRadius: 999,
    backgroundColor: "#F4F4F8",
    justifyContent: "center",
    alignItems: "center",
  },
  durationPillSelected: {
    backgroundColor: "#8B7CF6",
  },
  durationPillText: {
    fontSize: 15,
    fontWeight: "600",
    color: "#111827",
  },
  durationPillTextSelected: {
    color: "#FFFFFF",
    fontWeight: "700",
  },
  reviewsPreviewBlock: {
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
    paddingTop: 16,
  },
  reviewsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  seeAllText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#5639F5",
  },
  reviewItem: {
    gap: 8,
  },
  reviewTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  reviewAuthorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  reviewerAvatar: {
    width: 30,
    height: 30,
    borderRadius: 999,
    backgroundColor: "#E5E7EB",
    alignItems: "center",
    justifyContent: "center",
  },
  reviewerInitials: {
    fontSize: 11,
    fontWeight: "700",
    color: "#374151",
  },
  reviewerName: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#111827",
  },
  reviewDate: {
    fontSize: 11,
    color: "#9CA3AF",
  },
  ratingInline: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  ratingText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#111827",
  },
  reviewSnippet: {
    fontSize: 13,
    lineHeight: 19,
    color: "#6B7280",
  },
  reviewBody: {
    fontSize: 13.5,
    lineHeight: 20,
    color: "#4B5563",
    marginTop: 8,
  },
  tabSectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  tabSubtext: {
    marginTop: 4,
    marginBottom: 16,
  },
  ratingSummaryPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#F8F8FC",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  ratingSummaryText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#111827",
  },
  composeCard: {
    backgroundColor: "#F8F8FC",
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: "#ECEEF2",
    gap: 10,
    marginBottom: 16,
  },
  composeTitle: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#111827",
  },
  starSelectRow: {
    flexDirection: "row",
    gap: 6,
  },
  composeInput: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: "#111827",
    minHeight: 44,
  },
  composeBtn: {
    alignSelf: "flex-end",
    backgroundColor: "#5639F5",
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  composeBtnText: {
    color: "#FFFFFF",
    fontSize: 12.5,
    fontWeight: "700",
  },
  listGap: {
    gap: 12,
  },
  listCard: {
    backgroundColor: "#F9FAFB",
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: "#F1F5F9",
  },
  qaQuestion: {
    fontSize: 14,
    fontWeight: "700",
    color: "#111827",
  },
  qaAuthor: {
    fontSize: 11.5,
    color: "#9CA3AF",
    marginTop: 2,
    marginBottom: 6,
  },
  qaAnswer: {
    fontSize: 13.5,
    lineHeight: 19,
    color: "#4B5563",
  },
  ruleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    backgroundColor: "#F9FAFB",
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: "#F1F5F9",
  },
  ruleIconBox: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: "#EFEFFE",
    alignItems: "center",
    justifyContent: "center",
  },
  ruleContent: {
    flex: 1,
  },
  ruleTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#111827",
  },
  ruleDesc: {
    fontSize: 13,
    lineHeight: 18,
    color: "#6B7280",
    marginTop: 2,
  },
  floatingBar: {
    position: "absolute",
    alignSelf: "center",
    maxWidth: "92%",
    backgroundColor: "#FFFFFF",
    borderRadius: 999,
    paddingVertical: 7,
    paddingLeft: 20,
    paddingRight: 7,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderWidth: 1,
    borderColor: "rgba(17, 24, 39, 0.05)",
    boxShadow: "0px 10px 28px rgba(17, 24, 39, 0.14)",
    elevation: 8,
  },
  floatingDailyPrice: {
    fontSize: 14,
    fontWeight: "700",
    color: "#6B7280",
    flexShrink: 1,
  },
  floatingCtaButton: {
    backgroundColor: "#5639F5",
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  floatingCtaDisabled: {
    backgroundColor: "#9CA3AF",
  },
  floatingCtaText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
  },
  emptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    padding: 24,
  },
  error: {
    fontSize: 16,
    color: "#4B5563",
    textAlign: "center",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.55)",
    justifyContent: "center",
    padding: 16,
  },
  modalCard: {
    width: "100%",
    maxWidth: 480,
    maxHeight: "90%",
    alignSelf: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#111827",
  },
  modalItemTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#111827",
  },
  modalItemSub: {
    fontSize: 12,
    color: "#6B7280",
    marginTop: 2,
    marginBottom: 10,
  },
  rowTwo: {
    flexDirection: "row",
    gap: 10,
  },
  halfCol: {
    flex: 1,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#334155",
    marginTop: 10,
    marginBottom: 5,
  },
  input: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: "#111827",
  },
  totalBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: "#F5F3FF",
    borderWidth: 1,
    borderColor: "#DDD6FE",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  totalLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#3B0764",
  },
  totalValue: {
    fontSize: 17,
    fontWeight: "bold",
    color: "#5639F5",
  },
  qrisBox: {
    alignItems: "center",
    padding: 12,
    borderRadius: 12,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    gap: 8,
  },
  qrisImage: {
    width: "100%",
    height: 210,
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
  },
  qrisHint: {
    fontSize: 12,
    color: "#475569",
    textAlign: "center",
  },
  qrisEmptyBox: {
    alignItems: "center",
    padding: 16,
    borderRadius: 12,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    gap: 6,
  },
  qrisEmptyText: {
    fontSize: 12,
    color: "#64748B",
    textAlign: "center",
    lineHeight: 18,
  },
  uploadRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  uploadBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: "#F4F4F5",
    borderWidth: 1,
    borderColor: "#D4D4D8",
  },
  uploadBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#18181B",
  },
  uploadFileName: {
    flex: 1,
    fontSize: 12,
    color: "#64748B",
  },
  formError: {
    marginTop: 10,
    color: "#B91C1C",
    fontSize: 13,
    fontWeight: "600",
  },
  submitButton: {
    height: 48,
    backgroundColor: "#5639F5",
    borderRadius: 999,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 20,
    paddingHorizontal: 14,
  },
  buttonDisabled: {
    opacity: 0.55,
  },
  submitButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "bold",
  },
});
