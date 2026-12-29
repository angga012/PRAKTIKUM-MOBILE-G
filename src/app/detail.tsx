import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Modal,
  Alert,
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
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAlat } from "../contexts/AlatContext";
import { useAuth } from "../contexts/AuthContexts";
import { useChat } from "../contexts/ChatContext";
import { useFavorites } from "../contexts/FavoritesContext";
import { useNotifications } from "../contexts/NotificationContext";
import {
  getToolTargetKey,
  useReviews,
  type ReviewItem,
} from "../contexts/ReviewContext";
import { useSewa } from "../contexts/SewaContext";
import { pickImageFile } from "../lib/imagePicker";
import type { Alat } from "../Types/alat";
import type { ApiTool } from "../Types/api";

const isWeb = Platform.OS === "web";

type DetailTab = "detail" | "reviews" | "chat";

function showActionError(title: string, cause: unknown) {
  const message = cause instanceof Error ? cause.message : "Terjadi kesalahan. Silakan coba lagi.";
  if (Platform.OS === "web" && typeof window !== "undefined") {
    window.alert(`${title}\n\n${message}`);
  } else {
    Alert.alert(title, message);
  }
}

const GALLERY_VIEWS = [
  { key: "main", label: "Utama", contentFit: "cover" as const },
  { key: "studio", label: "Penuh", contentFit: "contain" as const },
  { key: "angle", label: "Detail", contentFit: "cover" as const },
];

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
    tab?: string;
    nama?: string;
    kategori?: string;
    hargaSewa?: string;
    stok?: string;
    deskripsi?: string;
    gambar?: string;
  }>();
  const { alatList, refreshAlat } = useAlat();
  const { isAdmin, session } = useAuth();
  const {
    isAlatLiked,
    toggleAlatLike,
    isApiToolLiked,
    toggleApiToolLike,
    likedApiTools,
  } = useFavorites();
  const { pushInAppNotification } = useNotifications();
  const {
    getReviewsForTool,
    refreshReviews,
    addReview,
    replyToReview,
  } = useReviews();
  const {
    refreshChat,
    getThreadsForTool,
    getMessagesForUserThread,
    sendUserMessage,
    sendAdminReply,
  } = useChat();
  const { createPesanan, qrisImage, refreshSewa } = useSewa();

  useFocusEffect(
    useCallback(() => {
      void refreshAlat();
      void refreshSewa();
      void refreshReviews();
      void refreshChat();
    }, [refreshAlat, refreshChat, refreshReviews, refreshSewa]),
  );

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

  const initialTab: DetailTab =
    params.tab === "reviews" || params.tab === "chat" ? params.tab : "detail";

  const [activeTab, setActiveTab] = useState<DetailTab>(initialTab);
  const [activeSlide, setActiveSlide] = useState(0);

  useEffect(() => {
    if (
      params.tab === "detail" ||
      params.tab === "reviews" ||
      params.tab === "chat"
    ) {
      setActiveTab(params.tab);
    }
  }, [params.tab]);

  const [selectedStarFilter, setSelectedStarFilter] = useState<number | null>(
    null,
  );
  const [newReviewText, setNewReviewText] = useState("");
  const [newReviewRating, setNewReviewRating] = useState(5);
  const [isSavingReview, setIsSavingReview] = useState(false);

  const [replyingReviewId, setReplyingReviewId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [isSavingReply, setIsSavingReply] = useState(false);

  const [selectedThreadEmail, setSelectedThreadEmail] = useState<string | null>(
    null,
  );
  const [chatInput, setChatInput] = useState("");
  const [isSendingChat, setIsSendingChat] = useState(false);

  const [modalVisible, setModalVisible] = useState(false);
  const [jumlahText, setJumlahText] = useState("1");
  const [hariCount, setHariCount] = useState(1);
  const [buktiBayar, setBuktiBayar] = useState("");
  const [buktiName, setBuktiName] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const targetKey = alat ? getToolTargetKey(alat.id, isApiItem) : "";
  const currentUserEmail = session?.user.email ?? "pengguna@local";

  const reviews = useMemo(
    () => (alat ? getReviewsForTool(targetKey, alat.id, alat.nama) : []),
    [alat, getReviewsForTool, targetKey],
  );

  const chatThreads = useMemo(
    () => (alat ? getThreadsForTool(targetKey) : []),
    [alat, getThreadsForTool, targetKey],
  );

  const activeAdminThread = useMemo(() => {
    if (chatThreads.length === 0) return null;
    if (selectedThreadEmail) {
      const matched = chatThreads.find(
        (t) =>
          t.threadUserEmail.toLowerCase() ===
          selectedThreadEmail.toLowerCase(),
      );
      if (matched) return matched;
    }
    return chatThreads[0];
  }, [chatThreads, selectedThreadEmail]);

  const userChatMessages = useMemo(
    () =>
      alat && !isAdmin
        ? getMessagesForUserThread(targetKey, currentUserEmail)
        : [],
    [alat, currentUserEmail, getMessagesForUserThread, isAdmin, targetKey],
  );

  const displayedChatMessages = isAdmin
    ? (activeAdminThread?.messages ?? [])
    : userChatMessages;

  const chatCount = isAdmin
    ? chatThreads.reduce((sum, t) => sum + t.messages.length, 0)
    : userChatMessages.length;

  const ratingSummary = useMemo(() => {
    const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let sum = 0;
    for (const rev of reviews) {
      const r = Math.min(5, Math.max(1, Math.round(rev.rating)));
      counts[r] = (counts[r] ?? 0) + 1;
      sum += rev.rating;
    }
    const average =
      reviews.length > 0 ? (sum / reviews.length).toFixed(1) : "0.0";
    return { counts, average };
  }, [reviews]);

  const filteredReviews = useMemo(() => {
    if (selectedStarFilter === null) return reviews;
    return reviews.filter((rev) => rev.rating === selectedStarFilter);
  }, [reviews, selectedStarFilter]);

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
  const hariNum = Math.max(1, hariCount);
  const totalHarga = alat.hargaSewa * jumlahNum * hariNum;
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
  const scrollBottomPadding = isAdmin
    ? isWeb
      ? 36
      : Math.max(insets.bottom + 24, 30)
    : bottomBarOffset + 94;

  function openRentModal() {
    setJumlahText("1");
    setHariCount(1);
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
    const days = hariCount;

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
    if (!buktiBayar.trim()) {
      setFormError("Bukti pembayaran wajib diunggah.");
      return;
    }

    setIsSubmitting(true);
    try {
      await createPesanan({
        alatId: isApiItem ? null : alat.id,
        alatNama: alat.nama,
        alatGambar: alat.gambar,
        penyewaNama,
        penyewaEmail,
        jumlah: qty,
        hari: days,
        totalHarga: alat.hargaSewa * qty * days,
        buktiBayar: buktiBayar.trim(),
      });

      if (!isApiItem) {
        await refreshAlat();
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
        `Pengajuan sewa ${alat.nama} (${qty} unit, ${days} hari) berhasil dikirim ke Admin! Cek status di menu Sewa.`,
      );
    } catch (error: unknown) {
      setFormError(
        error instanceof Error
          ? error.message
          : "Gagal memproses pengajuan sewa.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleAddReview() {
    if (!alat || isAdmin || isSavingReview) return;
    const trimmed = newReviewText.trim();
    if (!trimmed) return;
    setIsSavingReview(true);
    try {
      await addReview({
        targetKey,
        alatId: alat.id,
        alatNama: alat.nama,
        rating: newReviewRating,
        comment: trimmed,
      });
      setNewReviewText("");
      setNewReviewRating(5);
      setSelectedStarFilter(null);
    } catch (error) {
      showActionError("Ulasan gagal dikirim", error);
    } finally {
      setIsSavingReview(false);
    }
  }

  async function handleSaveReply(review: ReviewItem) {
    if (!isAdmin || isSavingReply) return;
    const trimmed = replyText.trim();
    if (!trimmed) return;
    setIsSavingReply(true);
    try {
      await replyToReview({ review, reply: trimmed });
      setReplyingReviewId(null);
      setReplyText("");
    } catch (error) {
      showActionError("Balasan ulasan gagal", error);
    } finally {
      setIsSavingReply(false);
    }
  }

  async function handleSendChat() {
    if (!alat || isSendingChat) return;
    const trimmed = chatInput.trim();
    if (!trimmed) return;
    setIsSendingChat(true);
    try {
      if (isAdmin) {
        if (!activeAdminThread) return;
        await sendAdminReply({
          targetKey,
          alatId: alat.id,
          alatNama: alat.nama,
          threadUserId: activeAdminThread.threadUserId,
          threadUserName: activeAdminThread.threadUserName,
          threadUserEmail: activeAdminThread.threadUserEmail,
          message: trimmed,
        });
      } else {
        await sendUserMessage({
          targetKey,
          alatId: alat.id,
          alatNama: alat.nama,
          message: trimmed,
        });
      }
      setChatInput("");
    } catch (error) {
      showActionError("Pesan gagal dikirim", error);
    } finally {
      setIsSendingChat(false);
    }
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

          {!isAdmin ? (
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
                color="#18181B"
              />
            </Pressable>
          ) : (
            <View style={styles.headerSpacer} />
          )}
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
                key: "chat" as const,
                label: isAdmin ? "Chat User" : "Chat Admin",
                count: chatCount,
              },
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
                <View style={styles.titleRow}>
                  <Text style={[styles.itemTitle, styles.itemTitleFlex]}>
                    {alat.nama}
                  </Text>

                  <View
                    style={[
                      styles.statusBadgePill,
                      alat.stok <= 0 && styles.topBadgePillEmpty,
                    ]}
                  >
                    <Text
                      style={[
                        styles.topBadgeText,
                        alat.stok <= 0 && styles.topBadgeTextEmpty,
                      ]}
                    >
                      {alat.stok > 0 ? "Tersedia" : "Stok habis"}
                    </Text>
                  </View>
                </View>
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

                  {topReview ? (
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
                      {topReview.adminReply && (
                        <View style={styles.adminReplyBox}>
                          <View style={styles.adminReplyHeader}>
                            <View style={styles.adminReplyBadge}>
                              <Ionicons
                                name="shield-checkmark"
                                size={12}
                                color="#18181B"
                              />
                              <Text style={styles.adminReplyBadgeText}>
                                Balasan Admin
                              </Text>
                            </View>
                            {topReview.adminReplyAt && (
                              <Text style={styles.adminReplyDate}>
                                {topReview.adminReplyAt}
                              </Text>
                            )}
                          </View>
                          <Text style={styles.adminReplyText} numberOfLines={2}>
                            {topReview.adminReply}
                          </Text>
                        </View>
                      )}
                    </View>
                  ) : (
                    <Text style={styles.reviewSnippet}>
                      Belum ada ulasan dari pengguna.
                    </Text>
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
                  <Text style={styles.ratingSummaryText}>
                    {ratingSummary.average}
                  </Text>
                </View>
              </View>

              {!isAdmin && (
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
                          size={22}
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
                    onPress={() => void handleAddReview()}
                    style={({ pressed }) => [
                      styles.composeBtn,
                      (!newReviewText.trim() || isSavingReview) &&
                        styles.buttonDisabled,
                      pressed && styles.pressed,
                    ]}
                    disabled={!newReviewText.trim() || isSavingReview}
                  >
                    <Text style={styles.composeBtnText}>
                      {isSavingReview ? "Mengirim..." : "Kirim Ulasan"}
                    </Text>
                  </Pressable>
                </View>
              )}

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.starFilterRow}
              >
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setSelectedStarFilter(null)}
                  style={[
                    styles.starFilterChip,
                    selectedStarFilter === null && styles.starFilterChipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.starFilterText,
                      selectedStarFilter === null &&
                        styles.starFilterTextActive,
                    ]}
                  >
                    Semua ({reviews.length})
                  </Text>
                </Pressable>

                {[5, 4, 3, 2, 1].map((star) => {
                  const active = selectedStarFilter === star;
                  return (
                    <Pressable
                      key={star}
                      accessibilityRole="button"
                      onPress={() =>
                        setSelectedStarFilter(active ? null : star)
                      }
                      style={[
                        styles.starFilterChip,
                        active && styles.starFilterChipActive,
                      ]}
                    >
                      <Ionicons
                        name="star"
                        size={13}
                        color={active ? "#FACC15" : "#F59E0B"}
                      />
                      <Text
                        style={[
                          styles.starFilterText,
                          active && styles.starFilterTextActive,
                        ]}
                      >
                        {star} ({ratingSummary.counts[star] ?? 0})
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <View style={styles.listGap}>
                {filteredReviews.length === 0 ? (
                  <View style={styles.emptyFilterBox}>
                    <Ionicons name="star-outline" size={26} color="#9CA3AF" />
                    <Text style={styles.emptyFilterText}>
                      {selectedStarFilter === null
                        ? "Belum ada ulasan dari pengguna."
                        : `Belum ada ulasan dengan ${selectedStarFilter} bintang.`}
                    </Text>
                    {selectedStarFilter !== null && (
                      <Pressable
                        onPress={() => setSelectedStarFilter(null)}
                        style={styles.resetFilterPill}
                      >
                        <Text style={styles.resetFilterPillText}>
                          Tampilkan Semua
                        </Text>
                      </Pressable>
                    )}
                  </View>
                ) : (
                  filteredReviews.map((rev) => {
                    const isReplying = replyingReviewId === rev.id;
                    return (
                      <View key={rev.id} style={styles.listCard}>
                        <View style={styles.reviewTopRow}>
                          <View style={styles.reviewAuthorRow}>
                            <View style={styles.reviewerAvatar}>
                              <Text style={styles.reviewerInitials}>
                                {getInitials(rev.author)}
                              </Text>
                            </View>
                            <View>
                              <Text style={styles.reviewerName}>
                                {rev.author}
                              </Text>
                              <Text style={styles.reviewDate}>{rev.date}</Text>
                            </View>
                          </View>
                          <View style={styles.ratingInline}>
                            <Text style={styles.ratingText}>
                              {rev.rating}/5
                            </Text>
                            <Ionicons name="star" size={14} color="#FACC15" />
                          </View>
                        </View>
                        <Text style={styles.reviewBody}>{rev.comment}</Text>

                        {rev.adminReply && (
                          <View style={styles.adminReplyBox}>
                            <View style={styles.adminReplyHeader}>
                              <View style={styles.adminReplyBadge}>
                                <Ionicons
                                  name="shield-checkmark"
                                  size={12}
                                  color="#18181B"
                                />
                                <Text style={styles.adminReplyBadgeText}>
                                  Balasan Admin
                                </Text>
                              </View>
                              {rev.adminReplyAt && (
                                <Text style={styles.adminReplyDate}>
                                  {rev.adminReplyAt}
                                </Text>
                              )}
                            </View>
                            <Text style={styles.adminReplyText}>
                              {rev.adminReply}
                            </Text>
                          </View>
                        )}

                        {isAdmin && (
                          <View style={styles.adminReplyActionArea}>
                            {isReplying ? (
                              <View style={styles.replyComposeBox}>
                                <TextInput
                                  value={replyText}
                                  onChangeText={setReplyText}
                                  placeholder="Tulis balasan Admin untuk ulasan ini..."
                                  placeholderTextColor="#9CA3AF"
                                  multiline
                                  style={styles.composeInput}
                                />
                                <View style={styles.replyComposeButtons}>
                                  <Pressable
                                    onPress={() => {
                                      setReplyingReviewId(null);
                                      setReplyText("");
                                    }}
                                    style={styles.replyCancelBtn}
                                  >
                                    <Text style={styles.replyCancelText}>
                                      Batal
                                    </Text>
                                  </Pressable>
                                  <Pressable
                                    disabled={!replyText.trim() || isSavingReply}
                                    onPress={() => void handleSaveReply(rev)}
                                    style={[
                                      styles.composeBtn,
                                      (!replyText.trim() || isSavingReply) &&
                                        styles.buttonDisabled,
                                    ]}
                                  >
                                    <Text style={styles.composeBtnText}>
                                      {isSavingReply
                                        ? "Mengirim..."
                                        : "Kirim Balasan"}
                                    </Text>
                                  </Pressable>
                                </View>
                              </View>
                            ) : (
                              <Pressable
                                onPress={() => {
                                  setReplyingReviewId(rev.id);
                                  setReplyText(rev.adminReply ?? "");
                                }}
                                style={styles.replyTriggerBtn}
                              >
                                <Ionicons
                                  name="return-down-forward-outline"
                                  size={14}
                                  color="#18181B"
                                />
                                <Text style={styles.replyTriggerText}>
                                  {rev.adminReply
                                    ? "Edit Balasan"
                                    : "Balas Ulasan"}
                                </Text>
                              </Pressable>
                            )}
                          </View>
                        )}
                      </View>
                    );
                  })
                )}
              </View>
            </View>
          )}

          {activeTab === "chat" && (
            <View style={styles.detailCard}>
              <Text style={styles.itemTitle}>
                {isAdmin ? "Chat dengan User" : "Chat dengan Admin"}
              </Text>
              <Text style={[styles.sectionLabelMuted, styles.tabSubtext]}>
                {isAdmin
                  ? `Balas pesan pengguna terkait ${alat.nama}.`
                  : `Tanyakan ketersediaan, kondisi, atau penyewaan ${alat.nama}.`}
              </Text>

              {isAdmin && chatThreads.length > 0 && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chatThreadRow}
                >
                  {chatThreads.map((thread) => {
                    const active =
                      activeAdminThread?.threadUserEmail.toLowerCase() ===
                      thread.threadUserEmail.toLowerCase();
                    return (
                      <Pressable
                        key={thread.threadUserEmail}
                        onPress={() =>
                          setSelectedThreadEmail(thread.threadUserEmail)
                        }
                        style={[
                          styles.starFilterChip,
                          active && styles.starFilterChipActive,
                        ]}
                      >
                        <Ionicons
                          name="person-outline"
                          size={13}
                          color={active ? "#FFFFFF" : "#18181B"}
                        />
                        <Text
                          style={[
                            styles.starFilterText,
                            active && styles.starFilterTextActive,
                          ]}
                        >
                          {thread.threadUserName} ({thread.messages.length})
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              )}

              {displayedChatMessages.length === 0 ? (
                <View style={styles.emptyFilterBox}>
                  <Ionicons
                    name="chatbubbles-outline"
                    size={28}
                    color="#9CA3AF"
                  />
                  <Text style={styles.emptyFilterText}>
                    {isAdmin
                      ? "Belum ada pesan chat dari pengguna untuk alat ini."
                      : "Belum ada pesan. Mulai chat dengan Admin sekarang."}
                  </Text>
                </View>
              ) : (
                <View style={styles.chatMessagesWrap}>
                  {displayedChatMessages.map((msg) => {
                    const isMine = isAdmin
                      ? msg.senderRole === "admin"
                      : msg.senderRole === "user";
                    return (
                      <View
                        key={msg.id}
                        style={[
                          styles.chatBubbleRow,
                          isMine
                            ? styles.chatBubbleRowMine
                            : styles.chatBubbleRowOther,
                        ]}
                      >
                        <View
                          style={[
                            styles.chatBubble,
                            isMine
                              ? styles.chatBubbleMine
                              : styles.chatBubbleOther,
                          ]}
                        >
                          <Text
                            style={[
                              styles.chatSenderLabel,
                              isMine && styles.chatSenderLabelMine,
                            ]}
                          >
                            {msg.senderRole === "admin"
                              ? "Admin"
                              : msg.senderName}
                          </Text>
                          <Text
                            style={[
                              styles.chatBubbleText,
                              isMine && styles.chatBubbleTextMine,
                            ]}
                          >
                            {msg.message}
                          </Text>
                          <Text
                            style={[
                              styles.chatTimeText,
                              isMine && styles.chatTimeTextMine,
                            ]}
                          >
                            {msg.timeLabel}
                          </Text>
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}

              {(!isAdmin || activeAdminThread !== null) && (
                <View style={styles.chatInputBar}>
                  <TextInput
                    value={chatInput}
                    onChangeText={setChatInput}
                    placeholder={
                      isAdmin
                        ? `Balas ${activeAdminThread?.threadUserName ?? "pengguna"}...`
                        : "Tulis pesan ke Admin..."
                    }
                    placeholderTextColor="#9CA3AF"
                    style={styles.chatTextInput}
                    multiline
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Kirim pesan"
                    disabled={!chatInput.trim() || isSendingChat}
                    onPress={() => void handleSendChat()}
                    style={({ pressed }) => [
                      styles.chatSendBtn,
                      (!chatInput.trim() || isSendingChat) &&
                        styles.buttonDisabled,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Ionicons name="send" size={16} color="#FFFFFF" />
                  </Pressable>
                </View>
              )}
            </View>
          )}
        </ScrollView>

        {!isAdmin && (
          <View
            style={[
              styles.floatingBar,
              { bottom: bottomBarOffset },
            ]}
          >
            <Text style={styles.floatingDailyPrice} numberOfLines={1}>
              Rp {alat.hargaSewa.toLocaleString("id-ID")}/hr
            </Text>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                alat.stok > 0
                  ? `Sewa sekarang seharga Rp ${alat.hargaSewa.toLocaleString("id-ID")} per hari`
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
        )}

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

                <Text style={styles.inputLabel}>Jumlah Unit</Text>
                <TextInput
                  value={jumlahText}
                  onChangeText={setJumlahText}
                  keyboardType="numeric"
                  placeholder="1"
                  style={styles.input}
                />

                <View style={styles.durationStepperCard}>
                  <View style={styles.durationStepperInfo}>
                    <Text style={styles.durationStepperTitle}>Durasi Sewa</Text>
                    <Text style={styles.durationStepperPrice}>
                      Rp {alat.hargaSewa.toLocaleString("id-ID")} / hari
                    </Text>
                  </View>

                  <View style={styles.durationStepperControls}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Kurangi durasi sewa"
                      disabled={hariCount <= 1}
                      onPress={() =>
                        setHariCount((prev) => Math.max(1, prev - 1))
                      }
                      style={({ pressed }) => [
                        styles.stepperBtnMinus,
                        hariCount <= 1 && styles.stepperBtnDisabled,
                        pressed && hariCount > 1 && styles.pressed,
                      ]}
                    >
                      <Ionicons
                        name="remove"
                        size={20}
                        color={hariCount <= 1 ? "#9CA3AF" : "#18181B"}
                      />
                    </Pressable>

                    <View style={styles.stepperValueWrap}>
                      <Text style={styles.stepperValueNumber}>{hariCount}</Text>
                      <Text style={styles.stepperValueUnit}>hari</Text>
                    </View>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Tambah durasi sewa"
                      onPress={() => setHariCount((prev) => prev + 1)}
                      style={({ pressed }) => [
                        styles.stepperBtnPlus,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Ionicons name="add" size={20} color="#FFFFFF" />
                    </Pressable>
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
                  Upload Bukti Pembayaran *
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
    backgroundColor: isWeb ? "#F4F4F5" : "#F7F7FA",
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
    borderColor: "#18181B",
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
  statusBadgePill: {
    backgroundColor: "#ECFDF5",
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  topBadgePillEmpty: {
    backgroundColor: "#FEE2E2",
  },
  topBadgeText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#15803D",
  },
  topBadgeTextEmpty: {
    color: "#B91C1C",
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
    backgroundColor: "#18181B",
  },
  detailCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 26,
    padding: 20,
    boxShadow: "0px 6px 20px rgba(17, 24, 39, 0.04)",
    elevation: 2,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  itemTitle: {
    fontSize: 21,
    fontWeight: "800",
    color: "#111827",
    letterSpacing: -0.3,
  },
  itemTitleFlex: {
    flex: 1,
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
    borderColor: "#18181B",
  },
  thumbImage: {
    width: "100%",
    height: "100%",
    borderRadius: 10,
  },
  thumbImageZoomed: {
    transform: [{ scale: 1.15 }],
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
    color: "#18181B",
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
    backgroundColor: "#18181B",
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
  adminInfoBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#F4F4F5",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.06)",
  },
  adminInfoBannerText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: "600",
    color: "#27272A",
  },
  starFilterRow: {
    gap: 8,
    paddingBottom: 14,
  },
  starFilterChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "#F4F4F5",
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.06)",
  },
  starFilterChipActive: {
    backgroundColor: "#18181B",
    borderColor: "#18181B",
  },
  starFilterText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#27272A",
  },
  starFilterTextActive: {
    color: "#FFFFFF",
  },
  emptyFilterBox: {
    alignItems: "center",
    gap: 8,
    paddingVertical: 22,
    paddingHorizontal: 16,
    backgroundColor: "#F9FAFB",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#F1F5F9",
  },
  emptyFilterText: {
    fontSize: 13,
    color: "#6B7280",
    textAlign: "center",
  },
  resetFilterPill: {
    marginTop: 4,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "#18181B",
  },
  resetFilterPillText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  adminReplyBox: {
    marginTop: 10,
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#E4E4E7",
    borderLeftWidth: 3,
    borderLeftColor: "#18181B",
  },
  adminReplyHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 4,
  },
  adminReplyBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  adminReplyBadgeText: {
    fontSize: 11.5,
    fontWeight: "800",
    color: "#18181B",
  },
  adminReplyDate: {
    fontSize: 10.5,
    color: "#9CA3AF",
  },
  adminReplyText: {
    fontSize: 13,
    lineHeight: 19,
    color: "#3F3F46",
  },
  adminReplyActionArea: {
    marginTop: 10,
  },
  replyTriggerBtn: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#D4D4D8",
  },
  replyTriggerText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#18181B",
  },
  replyComposeBox: {
    gap: 8,
    marginTop: 2,
  },
  replyComposeButtons: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: 8,
  },
  replyCancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: "#E4E4E7",
  },
  replyCancelText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#27272A",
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
    backgroundColor: "#F4F4F5",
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
    backgroundColor: "#18181B",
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
  durationStepperCard: {
    marginTop: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 20,
    backgroundColor: "#F8F8FC",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  durationStepperInfo: {
    flex: 1,
    minWidth: 0,
  },
  durationStepperTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#111827",
  },
  durationStepperPrice: {
    fontSize: 13,
    fontWeight: "700",
    color: "#4F46E5",
    marginTop: 3,
  },
  durationStepperControls: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  stepperBtnMinus: {
    width: 40,
    height: 40,
    borderRadius: 999,
    backgroundColor: "#E4E4E7",
    alignItems: "center",
    justifyContent: "center",
  },
  stepperBtnDisabled: {
    backgroundColor: "#ECEEF2",
  },
  stepperBtnPlus: {
    width: 40,
    height: 40,
    borderRadius: 999,
    backgroundColor: "#4F46E5",
    alignItems: "center",
    justifyContent: "center",
  },
  stepperValueWrap: {
    minWidth: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  stepperValueNumber: {
    fontSize: 17,
    fontWeight: "800",
    color: "#111827",
    lineHeight: 20,
  },
  stepperValueUnit: {
    fontSize: 11.5,
    fontWeight: "600",
    color: "#71717A",
  },
  totalBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: "#F4F4F5",
    borderWidth: 1,
    borderColor: "#E4E4E7",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  totalLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#27272A",
  },
  totalValue: {
    fontSize: 17,
    fontWeight: "bold",
    color: "#18181B",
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
    backgroundColor: "#18181B",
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
  chatThreadRow: {
    gap: 8,
    paddingBottom: 14,
  },
  chatMessagesWrap: {
    gap: 10,
    marginBottom: 14,
  },
  chatBubbleRow: {
    flexDirection: "row",
    width: "100%",
  },
  chatBubbleRowMine: {
    justifyContent: "flex-end",
  },
  chatBubbleRowOther: {
    justifyContent: "flex-start",
  },
  chatBubble: {
    maxWidth: "82%",
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 3,
  },
  chatBubbleMine: {
    backgroundColor: "#18181B",
    borderBottomRightRadius: 6,
  },
  chatBubbleOther: {
    backgroundColor: "#F4F4F5",
    borderBottomLeftRadius: 6,
  },
  chatSenderLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#71717A",
  },
  chatSenderLabelMine: {
    color: "#D4D4D8",
  },
  chatBubbleText: {
    fontSize: 13.5,
    lineHeight: 19,
    color: "#18181B",
  },
  chatBubbleTextMine: {
    color: "#FFFFFF",
  },
  chatTimeText: {
    fontSize: 10,
    color: "#A1A1AA",
    alignSelf: "flex-end",
    marginTop: 2,
  },
  chatTimeTextMine: {
    color: "#D4D4D8",
  },
  chatInputBar: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 10,
    marginTop: 6,
    backgroundColor: "#F8F8FC",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    paddingLeft: 14,
    paddingRight: 6,
    paddingVertical: 6,
  },
  chatTextInput: {
    flex: 1,
    fontSize: 13.5,
    color: "#111827",
    maxHeight: 96,
    paddingVertical: 6,
  },
  chatSendBtn: {
    width: 38,
    height: 38,
    borderRadius: 999,
    backgroundColor: "#18181B",
    alignItems: "center",
    justifyContent: "center",
  },
});
