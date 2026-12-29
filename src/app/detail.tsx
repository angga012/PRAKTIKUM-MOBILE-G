import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import {
  Alert,
  Linking,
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
import * as Location from "expo-location";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAlat } from "../contexts/AlatContext";
import { useAuth } from "../contexts/AuthContexts";
import {
  getChatPreviewText,
  useChat,
  type ChatAttachment,
  type ChatMessage,
} from "../contexts/ChatContext";
import { useFavorites } from "../contexts/FavoritesContext";
import { useNotifications } from "../contexts/NotificationContext";
import {
  getToolTargetKey,
  useReviews,
  type ReviewItem,
} from "../contexts/ReviewContext";
import { useSewa } from "../contexts/SewaContext";
import { pickDocumentFile, pickImageFile } from "../lib/imagePicker";
import { useResponsive } from "../hooks/use-responsive";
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
  const { isCompact, isMobile, paddingX, getTopPadding } = useResponsive();
  const params = useLocalSearchParams<{
    id?: string;
    source?: string;
    tab?: string;
    threadKey?: string;
    nama?: string;
    kategori?: string;
    hargaSewa?: string;
    stok?: string;
    deskripsi?: string;
    gambar?: string;
  }>();
  const { alatList, refreshAlat, adjustAlatStockLocal } = useAlat();
  const { isAdmin, profile, session } = useAuth();
  const {
    isAlatLiked,
    toggleAlatLike,
    isApiToolLiked,
    toggleApiToolLike,
    likedApiTools,
  } = useFavorites();
  const { isStockWatched, pushInAppNotification, toggleWatchStock } =
    useNotifications();
  const {
    getReviewsForTool,
    refreshReviews,
    replyToReview,
  } = useReviews();
  const {
    adminAvatarUrl,
    adminDisplayName,
    refreshChat,
    getAvatarForUser,
    getThreadsForTool,
    getMessagesForUserThread,
    sendUserMessage,
    sendAdminReply,
  } = useChat();
  const { createPesanan, pesananList, qrisImage, refreshSewa } = useSewa();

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
    if (params.nama) {
      return {
        id: numericId,
        title: params.nama,
        description: params.deskripsi ?? "",
        thumbnail: params.gambar ?? "",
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
    params.tab === "chat"
      ? "chat"
      : isAdmin && params.tab === "reviews"
        ? "reviews"
        : "detail";

  const [activeTab, setActiveTab] = useState<DetailTab>(initialTab);
  const [activeSlide, setActiveSlide] = useState(0);
  const [heroWidth, setHeroWidth] = useState(0);
  const galleryScrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    if (params.tab === "chat") {
      setActiveTab("chat");
    } else if (params.tab === "reviews") {
      setActiveTab(isAdmin ? "reviews" : "detail");
    } else if (params.tab === "detail") {
      setActiveTab("detail");
    }
  }, [isAdmin, params.tab]);

  useEffect(() => {
    if (!isAdmin && activeTab === "reviews") {
      setActiveTab("detail");
    }
  }, [activeTab, isAdmin]);

  const [selectedStarFilter, setSelectedStarFilter] = useState<number | null>(
    null,
  );
  const [showAllDetailReviews, setShowAllDetailReviews] = useState(false);

  const [replyingReviewId, setReplyingReviewId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [isSavingReply, setIsSavingReply] = useState(false);

  const [selectedThreadKey, setSelectedThreadKey] = useState<string | null>(
    null,
  );
  const [chatInput, setChatInput] = useState("");
  const [isSendingChat, setIsSendingChat] = useState(false);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [previewImageUri, setPreviewImageUri] = useState<string | null>(null);

  const [modalVisible, setModalVisible] = useState(false);
  const [jumlahText, setJumlahText] = useState("1");
  const [hariText, setHariText] = useState("1");
  const [buktiBayar, setBuktiBayar] = useState("");
  const [buktiName, setBuktiName] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const targetKey = alat ? getToolTargetKey(alat.id, isApiItem) : "";
  const currentUserEmail = session?.user.email ?? "pengguna@local";
  const currentUserId = session?.user.id ?? null;

  const reviews = useMemo(
    () => (alat ? getReviewsForTool(targetKey, alat.id, alat.nama) : []),
    [alat, getReviewsForTool, targetKey],
  );

  const matchingOrdersForTool = useMemo(() => {
    if (!alat) return [];
    return pesananList.filter((order) =>
      isApiItem
        ? order.alatId === null &&
        order.alatNama.toLowerCase() === alat.nama.toLowerCase()
        : order.alatId === alat.id,
    );
  }, [alat, isApiItem, pesananList]);

  const userOrdersForTool = useMemo(() => {
    if (isAdmin) return [];
    const normalizedEmail = currentUserEmail.trim().toLowerCase();
    return matchingOrdersForTool.filter(
      (order) =>
        (currentUserId && order.userId === currentUserId) ||
        order.penyewaEmail.trim().toLowerCase() === normalizedEmail,
    );
  }, [currentUserEmail, currentUserId, isAdmin, matchingOrdersForTool]);

  useEffect(() => {
    setSelectedThreadKey(params.threadKey ? String(params.threadKey) : null);
    setAttachMenuOpen(false);
    setShowAllDetailReviews(false);
  }, [params.threadKey, targetKey]);

  const chatThreads = useMemo(
    () => (alat ? getThreadsForTool(targetKey) : []),
    [alat, getThreadsForTool, targetKey],
  );

  const activeAdminThread = useMemo(() => {
    if (!selectedThreadKey || chatThreads.length === 0) return null;
    return (
      chatThreads.find((t) => t.threadKey === selectedThreadKey) ?? null
    );
  }, [chatThreads, selectedThreadKey]);

  const activeThreadOrder = useMemo(() => {
    if (isAdmin) {
      if (!activeAdminThread) return null;
      const targetEmail = activeAdminThread.threadUserEmail
        .trim()
        .toLowerCase();
      return (
        matchingOrdersForTool.find(
          (order) =>
            (activeAdminThread.threadUserId &&
              order.userId === activeAdminThread.threadUserId) ||
            order.penyewaEmail.trim().toLowerCase() === targetEmail,
        ) ?? null
      );
    }
    return userOrdersForTool[0] ?? null;
  }, [activeAdminThread, isAdmin, matchingOrdersForTool, userOrdersForTool]);

  const userChatMessages = useMemo(
    () =>
      alat && !isAdmin
        ? getMessagesForUserThread(targetKey, currentUserEmail, currentUserId)
        : [],
    [
      alat,
      currentUserEmail,
      currentUserId,
      getMessagesForUserThread,
      isAdmin,
      targetKey,
    ],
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
              { paddingTop: getTopPadding(insets.top, 18, 16), paddingHorizontal: paddingX },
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
  const stockWatched = !isAdmin && alat.stok <= 0 ? isStockWatched(alat.id) : false;
  const jumlahNum = Math.max(0, Number(jumlahText) || 0);
  const hariNum = Math.max(1, Number(hariText) || 1);
  const totalHarga = alat.hargaSewa * jumlahNum * hariNum;
  const activeView = GALLERY_VIEWS[activeSlide] ?? GALLERY_VIEWS[0];

  function selectSlide(idx: number) {
    setActiveSlide(idx);
    if (heroWidth > 0) {
      galleryScrollRef.current?.scrollTo({
        x: idx * heroWidth,
        animated: true,
      });
    }
  }
  const topReview = reviews[0];

  const penyewaNama =
    profile.name || session?.user.email?.split("@")[0] || "Pengguna";
  const penyewaEmail = session?.user.email ?? "-";

  const topPadding = getTopPadding(insets.top, 18, 16);
  const bottomBarOffset =
    isWeb && !isMobile ? 20 : Math.max(insets.bottom + 12, 16);
  const showFloatingRentBar = !isAdmin && activeTab === "detail";
  const scrollBottomPadding = showFloatingRentBar
    ? bottomBarOffset + 94
    : isWeb && !isMobile
      ? 36
      : Math.max(insets.bottom + 24, 30);
  const heroHeight = isCompact ? 220 : isMobile ? 264 : 320;

  async function handleToggleStockReminder() {
    if (!alat || isAdmin) return;
    const active = await toggleWatchStock(alat.id, alat.nama);
    if (active) {
      setSuccessMsg(
        `Pengingat aktif! Anda akan menerima notifikasi saat ${alat.nama} sudah ready.`,
      );
    } else {
      setSuccessMsg(null);
    }
  }

  function openRentModal() {
    setJumlahText("1");
    setHariText("1");
    setBuktiBayar("");
    setBuktiName("");
    setFormError(null);
    setModalVisible(true);
  }

  async function handlePickBukti() {
    try {
      const picked = await pickImageFile({ maxDimension: 600, quality: 0.65 });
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
        adjustAlatStockLocal(alat.id, -qty);
      } else {
        setApiStockOverride(Math.max(0, alat.stok - qty));
      }

      void pushInAppNotification({
        type: "rent",
        title: "Barang Berhasil Disewa",
        body: `${alat.nama} (${qty} unit, ${days} hari) berhasil diajukan untuk disewa.`,
        route: "/pesanan",
        persistRemote: true,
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

  async function dispatchChatPayload(text: string, attachment?: ChatAttachment) {
    if (!alat) return;
    const trimmed = text.trim();
    if (!trimmed && !attachment) return;
    if (attachment && isSendingChat) return;

    if (!attachment) {
      setChatInput("");
    }
    setAttachMenuOpen(false);
    if (attachment) {
      setIsSendingChat(true);
    }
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
          attachment,
        });
      } else {
        await sendUserMessage({
          targetKey,
          alatId: alat.id,
          alatNama: alat.nama,
          message: trimmed,
          attachment,
        });
      }
    } catch (error) {
      if (!attachment && !chatInput) {
        setChatInput(text);
      }
      showActionError("Pesan gagal dikirim", error);
    } finally {
      if (attachment) {
        setIsSendingChat(false);
      }
    }
  }

  async function handleSendChat() {
    await dispatchChatPayload(chatInput);
  }

  async function handleSendChatImage() {
    if (isSendingChat) return;
    try {
      const picked = await pickImageFile({ maxDimension: 1024, quality: 0.78 });
      if (!picked) return;
      await dispatchChatPayload("", {
        type: "image",
        url: picked.uri,
        name: picked.name,
      });
    } catch (error) {
      showActionError("Gagal mengirim gambar", error);
    }
  }

  async function handleSendChatFile() {
    if (isSendingChat) return;
    try {
      const picked = await pickDocumentFile();
      if (!picked) return;
      await dispatchChatPayload("", {
        type: "file",
        url: picked.uri,
        name: picked.name,
      });
    } catch (error) {
      showActionError("Gagal mengirim file", error);
    }
  }

  async function handleShareChatLocation() {
    if (isSendingChat) return;
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        throw new Error("Izin lokasi tidak diberikan.");
      }
      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const lat = loc.coords.latitude;
      const lng = loc.coords.longitude;
      const mapsUrl = `https://maps.google.com/?q=${lat},${lng}`;
      await dispatchChatPayload(`Lokasi Terkini (${lat.toFixed(5)}, ${lng.toFixed(5)})`, {
        type: "location",
        url: mapsUrl,
        name: "Lokasi Terkini",
        latitude: lat,
        longitude: lng,
      });
    } catch (error) {
      showActionError("Gagal membagikan lokasi", error);
    }
  }

  async function handleOpenChatAttachment(msg: ChatMessage) {
    if (msg.attachmentType === "image" && msg.attachmentUrl) {
      setPreviewImageUri(msg.attachmentUrl);
      return;
    }

    if (msg.attachmentType === "location") {
      const mapsUrl =
        msg.attachmentUrl ||
        (typeof msg.latitude === "number" && typeof msg.longitude === "number"
          ? `https://maps.google.com/?q=${msg.latitude},${msg.longitude}`
          : null);
      if (mapsUrl) {
        try {
          await Linking.openURL(mapsUrl);
        } catch (error) {
          showActionError("Tidak dapat membuka peta", error);
        }
      }
      return;
    }

    if (msg.attachmentType === "file" && msg.attachmentUrl) {
      if (Platform.OS === "web" && typeof document !== "undefined") {
        const anchor = document.createElement("a");
        anchor.href = msg.attachmentUrl;
        anchor.download = msg.attachmentName || "lampiran";
        anchor.target = "_blank";
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        return;
      }
      try {
        await Linking.openURL(msg.attachmentUrl);
      } catch {
        showActionError(
          "Buka File",
          new Error(`File "${msg.attachmentName || "Lampiran"}" tidak dapat dibuka langsung di perangkat ini.`),
        );
      }
    }
  }

  return (
    <View style={styles.outerContainer}>
      <StatusBar style="dark" />
      <View style={styles.container}>
        <View style={[styles.header, { paddingTop: topPadding, paddingHorizontal: paddingX }]}>
          <View style={!isAdmin ? styles.headerSideWide : styles.headerSide}>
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
          </View>

          <Text style={styles.headerTitle}>
            {!isAdmin && activeTab === "chat" ? "Chat Admin" : "Detail"}
          </Text>

          {!isAdmin ? (
            <View style={styles.headerActionsRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  activeTab === "chat" ? "Kembali ke Detail" : "Chat Admin"
                }
                accessibilityState={{ selected: activeTab === "chat" }}
                onPress={() =>
                  setActiveTab((prev) => (prev === "chat" ? "detail" : "chat"))
                }
                style={({ pressed }) => [
                  styles.circleIconBtn,
                  activeTab === "chat" && styles.circleIconBtnActive,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons
                  name={
                    activeTab === "chat"
                      ? "chatbubble-ellipses"
                      : "chatbubble-ellipses-outline"
                  }
                  size={20}
                  color={activeTab === "chat" ? "#FFFFFF" : "#18181B"}
                />
              </Pressable>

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
            </View>
          ) : (
            <View style={styles.headerSpacer} />
          )}
        </View>

        {isAdmin && (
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
                  label: "Chat User",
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
        )}

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingHorizontal: paddingX, paddingBottom: scrollBottomPadding },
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
              <View
                style={[styles.heroCard, { height: heroHeight }]}
                onLayout={(e) => {
                  const nextW = e.nativeEvent.layout.width;
                  if (nextW > 0 && nextW !== heroWidth) {
                    setHeroWidth(nextW);
                  }
                }}
              >
                <ScrollView
                  ref={galleryScrollRef}
                  horizontal
                  pagingEnabled
                  showsHorizontalScrollIndicator={false}
                  scrollEventThrottle={16}
                  onMomentumScrollEnd={(e) => {
                    if (heroWidth <= 0) return;
                    const idx = Math.round(
                      e.nativeEvent.contentOffset.x / heroWidth,
                    );
                    if (idx >= 0 && idx < GALLERY_VIEWS.length) {
                      setActiveSlide(idx);
                    }
                  }}
                >
                  {GALLERY_VIEWS.map((view, idx) => (
                    <View
                      key={view.key}
                      style={[
                        styles.heroSlide,
                        heroWidth > 0 && { width: heroWidth },
                      ]}
                    >
                      <Image
                        source={{ uri: alat.gambar }}
                        style={[
                          styles.heroImage,
                          idx === 2 && styles.heroImageZoomed,
                        ]}
                        contentFit={view.contentFit}
                        transition={200}
                      />
                    </View>
                  ))}
                </ScrollView>

                <View style={styles.dotsOverlay}>
                  {GALLERY_VIEWS.map((view, idx) => {
                    const active = idx === activeSlide;
                    return (
                      <Pressable
                        key={view.key}
                        accessibilityRole="button"
                        accessibilityLabel={`Tampilan ${view.label}`}
                        onPress={() => selectSlide(idx)}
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
                        onPress={() => selectSlide(idx)}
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
                    <Text style={styles.sectionLabel}>
                      Ulasan ({reviews.length})
                    </Text>
                    {isAdmin ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => setActiveTab("reviews")}
                      >
                        <Text style={styles.seeAllText}>
                          Lihat semua ({reviews.length})
                        </Text>
                      </Pressable>
                    ) : (
                      reviews.length > 0 && (
                        <View style={styles.ratingSummaryPill}>
                          <Ionicons name="star" size={14} color="#FACC15" />
                          <Text style={styles.ratingSummaryText}>
                            {ratingSummary.average}
                          </Text>
                        </View>
                      )
                    )}
                  </View>

                  {isAdmin ? (
                    topReview ? (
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
                            <Text
                              style={styles.adminReplyText}
                              numberOfLines={2}
                            >
                              {topReview.adminReply}
                            </Text>
                          </View>
                        )}
                      </View>
                    ) : (
                      <Text style={styles.reviewSnippet}>
                        Belum ada ulasan dari pengguna.
                      </Text>
                    )
                  ) : reviews.length === 0 ? (
                    <Text style={styles.reviewSnippet}>
                      Belum ada ulasan dari pengguna.
                    </Text>
                  ) : (
                    <>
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
                            selectedStarFilter === null &&
                            styles.starFilterChipActive,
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
                            <Ionicons
                              name="star-outline"
                              size={24}
                              color="#9CA3AF"
                            />
                            <Text style={styles.emptyFilterText}>
                              Belum ada ulasan dengan {selectedStarFilter}{" "}
                              bintang.
                            </Text>
                            <Pressable
                              onPress={() => setSelectedStarFilter(null)}
                              style={styles.resetFilterPill}
                            >
                              <Text style={styles.resetFilterPillText}>
                                Tampilkan Semua
                              </Text>
                            </Pressable>
                          </View>
                        ) : (
                          <>
                            {(showAllDetailReviews ||
                              selectedStarFilter !== null
                              ? filteredReviews
                              : filteredReviews.slice(0, 3)
                            ).map((rev) => (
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
                                      <Text style={styles.reviewDate}>
                                        {rev.date}
                                      </Text>
                                    </View>
                                  </View>
                                  <View style={styles.ratingInline}>
                                    <Text style={styles.ratingText}>
                                      {rev.rating}/5
                                    </Text>
                                    <Ionicons
                                      name="star"
                                      size={14}
                                      color="#FACC15"
                                    />
                                  </View>
                                </View>
                                <Text style={styles.reviewBody}>
                                  {rev.comment}
                                </Text>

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
                              </View>
                            ))}

                            {selectedStarFilter === null &&
                              filteredReviews.length > 3 && (
                                <Pressable
                                  accessibilityRole="button"
                                  onPress={() =>
                                    setShowAllDetailReviews((prev) => !prev)
                                  }
                                  style={({ pressed }) => [
                                    styles.toggleReviewsBtn,
                                    pressed && styles.pressed,
                                  ]}
                                >
                                  <Text style={styles.toggleReviewsBtnText}>
                                    {showAllDetailReviews
                                      ? "Tampilkan lebih sedikit"
                                      : `Lihat semua ulasan (${filteredReviews.length})`}
                                  </Text>
                                </Pressable>
                              )}
                          </>
                        )}
                      </View>
                    </>
                  )}
                </View>
              </View>
            </>
          )}

          {isAdmin && activeTab === "reviews" && (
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
            <View style={styles.waContainer}>
              {isAdmin && activeAdminThread === null ? (
                <View style={styles.waListCard}>
                  <View style={styles.waListHeader}>
                    <View style={styles.waHeaderAvatar}>
                      <Ionicons name="chatbubbles" size={18} color="#FFFFFF" />
                    </View>
                    <View style={styles.waHeaderTextCol}>
                      <Text style={styles.waHeaderName}>
                        Chat User — {alat.nama}
                      </Text>
                      <Text style={styles.waHeaderSub}>
                        Pilih pengguna untuk membalas di ruang chat terpisah
                      </Text>
                    </View>
                  </View>

                  {chatThreads.length === 0 ? (
                    <View style={styles.emptyFilterBox}>
                      <Ionicons
                        name="chatbubbles-outline"
                        size={30}
                        color="#9CA3AF"
                      />
                      <Text style={styles.emptyFilterText}>
                        Belum ada pesan chat dari pengguna untuk alat ini.
                      </Text>
                    </View>
                  ) : (
                    <View style={styles.waThreadList}>
                      {chatThreads.map((thread) => {
                        const threadAvatar = getAvatarForUser(
                          thread.threadUserId,
                          thread.threadUserEmail,
                        );
                        return (
                          <Pressable
                            key={thread.threadKey}
                            accessibilityRole="button"
                            onPress={() => {
                              setSelectedThreadKey(thread.threadKey);
                              setAttachMenuOpen(false);
                            }}
                            style={({ pressed }) => [
                              styles.waThreadItem,
                              pressed && styles.pressed,
                            ]}
                          >
                            <View style={styles.waThreadAvatar}>
                              {threadAvatar ? (
                                <Image
                                  source={{ uri: threadAvatar }}
                                  style={styles.waAvatarImage}
                                  contentFit="cover"
                                />
                              ) : (
                                <Text style={styles.waThreadAvatarText}>
                                  {getInitials(thread.threadUserName)}
                                </Text>
                              )}
                            </View>

                            <View style={styles.waThreadBody}>
                              <View style={styles.waThreadTopRow}>
                                <Text
                                  numberOfLines={1}
                                  style={styles.waThreadName}
                                >
                                  {thread.threadUserName}
                                </Text>
                                <Text style={styles.waThreadTime}>
                                  {thread.lastMessage.timeLabel}
                                </Text>
                              </View>
                              <Text
                                numberOfLines={1}
                                style={styles.waThreadEmail}
                              >
                                {thread.threadUserEmail}
                              </Text>
                              <View style={styles.waThreadBottomRow}>
                                <Text
                                  numberOfLines={1}
                                  style={styles.waThreadPreview}
                                >
                                  {thread.lastMessage.senderRole === "admin"
                                    ? `Anda: ${getChatPreviewText(thread.lastMessage)}`
                                    : getChatPreviewText(thread.lastMessage)}
                                </Text>
                                <View style={styles.waThreadCountBadge}>
                                  <Text style={styles.waThreadCountText}>
                                    {thread.messages.length}
                                  </Text>
                                </View>
                              </View>
                            </View>
                          </Pressable>
                        );
                      })}
                    </View>
                  )}
                </View>
              ) : (
                <View style={styles.waRoomCard}>
                  <View style={styles.waRoomHeader}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={
                        isAdmin
                          ? "Kembali ke daftar chat user"
                          : "Kembali ke detail barang"
                      }
                      onPress={() => {
                        if (isAdmin) {
                          setSelectedThreadKey(null);
                        } else {
                          setActiveTab("detail");
                        }
                        setAttachMenuOpen(false);
                      }}
                      style={styles.waBackBtn}
                    >
                      <Ionicons
                        name="arrow-back"
                        size={20}
                        color="#18181B"
                      />
                    </Pressable>

                    {(() => {
                      const roomAvatar = isAdmin
                        ? getAvatarForUser(
                          activeAdminThread?.threadUserId,
                          activeAdminThread?.threadUserEmail,
                        )
                        : adminAvatarUrl;
                      return (
                        <View style={styles.waHeaderAvatar}>
                          {roomAvatar ? (
                            <Image
                              source={{ uri: roomAvatar }}
                              style={styles.waAvatarImage}
                              contentFit="cover"
                            />
                          ) : (
                            <Text style={styles.waHeaderAvatarText}>
                              {isAdmin
                                ? getInitials(
                                  activeAdminThread?.threadUserName ?? "U",
                                )
                                : getInitials(adminDisplayName || "Admin Toko")}
                            </Text>
                          )}
                        </View>
                      );
                    })()}

                    <View style={styles.waHeaderTextCol}>
                      <Text numberOfLines={1} style={styles.waHeaderName}>
                        {isAdmin
                          ? activeAdminThread?.threadUserName
                          : adminDisplayName || "Admin Toko"}
                      </Text>
                      <View style={styles.waOnlineRow}>
                        <View style={styles.waOnlineDot} />
                        <Text numberOfLines={1} style={styles.waHeaderSub}>
                          {isAdmin
                            ? `Online • ${activeAdminThread?.threadUserEmail ?? ""}`
                            : `Online • ${alat.nama}`}
                        </Text>
                      </View>
                    </View>
                  </View>

                  <View style={styles.waCanvas}>
                    <View style={styles.waContextCard}>
                      <Text style={styles.waContextHeading}>
                        {isAdmin
                          ? "Pelanggan menanyakan alat ini"
                          : "Kamu menanyakan alat ini"}
                      </Text>
                      <View style={styles.waContextBody}>
                        <Image
                          source={{ uri: alat.gambar }}
                          style={styles.waContextThumb}
                          contentFit="cover"
                        />
                        <View style={styles.waContextInfo}>
                          <Text numberOfLines={1} style={styles.waContextTitle}>
                            {alat.nama}
                          </Text>
                          <Text style={styles.waContextPrice}>
                            Rp {alat.hargaSewa.toLocaleString("id-ID")} / hari
                          </Text>
                          <Text
                            style={[
                              styles.waContextStatus,
                              alat.stok <= 0 && styles.waContextStatusEmpty,
                            ]}
                          >
                            {alat.stok > 0
                              ? `Tersedia (${alat.stok} unit)`
                              : "Stok habis"}
                          </Text>
                        </View>
                      </View>

                      {activeThreadOrder && (
                        <View style={styles.waContextOrderMeta}>
                          <View style={styles.waContextMetaRow}>
                            <Text style={styles.waContextMetaLabel}>
                              No. Pesanan
                            </Text>
                            <Text style={styles.waContextMetaValue}>
                              #{activeThreadOrder.id} •{" "}
                              {activeThreadOrder.status}
                            </Text>
                          </View>
                          <View style={styles.waContextMetaRow}>
                            <Text style={styles.waContextMetaLabel}>
                              Total Sewa
                            </Text>
                            <Text style={styles.waContextMetaValue}>
                              {activeThreadOrder.jumlah} unit ×{" "}
                              {activeThreadOrder.hari} hari (Rp{" "}
                              {activeThreadOrder.totalHarga.toLocaleString(
                                "id-ID",
                              )}
                              )
                            </Text>
                          </View>
                        </View>
                      )}
                    </View>

                    {displayedChatMessages.length === 0 ? (
                      <View style={styles.waEmptyBubble}>
                        <Text style={styles.waEmptyText}>
                          {isAdmin
                            ? "Belum ada pesan dari pengguna ini."
                            : "Belum ada pesan. Mulai percakapan dengan Admin sekarang."}
                        </Text>
                      </View>
                    ) : (
                      <View style={styles.chatMessagesWrap}>
                        {displayedChatMessages.map((msg) => {
                          const isMine = isAdmin
                            ? msg.senderRole === "admin"
                            : msg.senderRole === "user";
                          const msgAvatar =
                            msg.senderRole === "admin"
                              ? adminAvatarUrl
                              : getAvatarForUser(
                                msg.threadUserId,
                                msg.threadUserEmail,
                              );
                          const msgInitials = getInitials(
                            msg.senderRole === "admin"
                              ? adminDisplayName || "Admin"
                              : msg.senderName,
                          );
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
                              {!isMine && (
                                <View style={styles.chatBubbleAvatar}>
                                  {msgAvatar ? (
                                    <Image
                                      source={{ uri: msgAvatar }}
                                      style={styles.waAvatarImage}
                                      contentFit="cover"
                                    />
                                  ) : (
                                    <Text style={styles.chatBubbleAvatarText}>
                                      {msgInitials}
                                    </Text>
                                  )}
                                </View>
                              )}

                              <View
                                style={[
                                  styles.chatBubble,
                                  isMine
                                    ? styles.chatBubbleMine
                                    : styles.chatBubbleOther,
                                  (msg.attachmentType === "file" ||
                                    msg.attachmentType === "location") &&
                                    styles.chatBubbleAttachment,
                                ]}
                              >
                                {!isMine && (
                                  <Text style={styles.chatSenderLabel}>
                                    {msg.senderRole === "admin"
                                      ? adminDisplayName || "Admin Toko"
                                      : msg.senderName}
                                  </Text>
                                )}

                                {msg.attachmentType === "image" &&
                                  msg.attachmentUrl && (
                                    <Pressable
                                      onPress={() =>
                                        void handleOpenChatAttachment(msg)
                                      }
                                      style={styles.waAttachmentImageWrap}
                                    >
                                      <Image
                                        source={{ uri: msg.attachmentUrl }}
                                        style={styles.waAttachmentImage}
                                        contentFit="cover"
                                      />
                                    </Pressable>
                                  )}

                                {msg.attachmentType === "file" && (
                                  <Pressable
                                    onPress={() =>
                                      void handleOpenChatAttachment(msg)
                                    }
                                    style={[
                                      styles.waFileCard,
                                      isMine && styles.waFileCardMine,
                                    ]}
                                  >
                                    <View
                                      style={[
                                        styles.waFileIconBox,
                                        isMine && styles.waFileIconBoxMine,
                                      ]}
                                    >
                                      <Ionicons
                                        name="document-text-outline"
                                        size={20}
                                        color={isMine ? "#FFFFFF" : "#18181B"}
                                      />
                                    </View>
                                    <View style={styles.waFileMeta}>
                                      <Text
                                        numberOfLines={1}
                                        style={[
                                          styles.waFileName,
                                          isMine && styles.waFileNameMine,
                                        ]}
                                      >
                                        {msg.attachmentName || "Dokumen"}
                                      </Text>
                                      <Text
                                        style={[
                                          styles.waFileHint,
                                          isMine && styles.waFileHintMine,
                                        ]}
                                      >
                                        Ketuk untuk membuka / unduh
                                      </Text>
                                    </View>
                                  </Pressable>
                                )}

                                {msg.attachmentType === "location" && (
                                  <Pressable
                                    onPress={() =>
                                      void handleOpenChatAttachment(msg)
                                    }
                                    style={[
                                      styles.waLocationCard,
                                      isMine && styles.waFileCardMine,
                                    ]}
                                  >
                                    <View
                                      style={[
                                        styles.waLocationIconBox,
                                        isMine && styles.waFileIconBoxMine,
                                      ]}
                                    >
                                      <Ionicons
                                        name="location"
                                        size={20}
                                        color={isMine ? "#FFFFFF" : "#18181B"}
                                      />
                                    </View>
                                    <View style={styles.waFileMeta}>
                                      <Text
                                        style={[
                                          styles.waFileName,
                                          isMine && styles.waFileNameMine,
                                        ]}
                                      >
                                        Lokasi Terkini
                                      </Text>
                                      <Text
                                        style={[
                                          styles.waFileHint,
                                          isMine && styles.waFileHintMine,
                                        ]}
                                      >
                                        {typeof msg.latitude === "number" &&
                                          typeof msg.longitude === "number"
                                          ? `${msg.latitude.toFixed(5)}, ${msg.longitude.toFixed(5)} • Buka Maps`
                                          : "Ketuk untuk buka Maps"}
                                      </Text>
                                    </View>
                                  </Pressable>
                                )}

                                {msg.message.trim().length > 0 &&
                                  !msg.attachmentType && (
                                    <Text
                                      style={[
                                        styles.chatBubbleText,
                                        isMine && styles.chatBubbleTextMine,
                                      ]}
                                    >
                                      {msg.message}
                                    </Text>
                                  )}

                                <View style={styles.waTimeRow}>
                                  <Text
                                    style={[
                                      styles.chatTimeText,
                                      isMine && styles.chatTimeTextMine,
                                    ]}
                                  >
                                    {msg.timeLabel}
                                  </Text>
                                  {isMine && (
                                    <Ionicons
                                      name="checkmark-done"
                                      size={14}
                                      color="#D4D4D8"
                                    />
                                  )}
                                </View>
                              </View>

                              {isMine && (
                                <View style={styles.chatBubbleAvatar}>
                                  {msgAvatar ? (
                                    <Image
                                      source={{ uri: msgAvatar }}
                                      style={styles.waAvatarImage}
                                      contentFit="cover"
                                    />
                                  ) : (
                                    <Text style={styles.chatBubbleAvatarText}>
                                      {msgInitials}
                                    </Text>
                                  )}
                                </View>
                              )}
                            </View>
                          );
                        })}
                      </View>
                    )}
                  </View>

                  {attachMenuOpen && (
                    <View style={styles.waAttachDrawer}>
                      <Pressable
                        disabled={isSendingChat}
                        onPress={() => void handleSendChatImage()}
                        style={({ pressed }) => [
                          styles.waAttachItem,
                          pressed && styles.pressed,
                        ]}
                      >
                        <View style={styles.waAttachIconCircle}>
                          <Ionicons
                            name="image-outline"
                            size={18}
                            color="#18181B"
                          />
                        </View>
                        <Text style={styles.waAttachLabel}>Gambar</Text>
                      </Pressable>

                      <Pressable
                        disabled={isSendingChat}
                        onPress={() => void handleSendChatFile()}
                        style={({ pressed }) => [
                          styles.waAttachItem,
                          pressed && styles.pressed,
                        ]}
                      >
                        <View style={styles.waAttachIconCircle}>
                          <Ionicons
                            name="document-attach-outline"
                            size={18}
                            color="#18181B"
                          />
                        </View>
                        <Text style={styles.waAttachLabel}>File</Text>
                      </Pressable>

                      <Pressable
                        disabled={isSendingChat}
                        onPress={() => void handleShareChatLocation()}
                        style={({ pressed }) => [
                          styles.waAttachItem,
                          pressed && styles.pressed,
                        ]}
                      >
                        <View style={styles.waAttachIconCircle}>
                          <Ionicons
                            name="location-outline"
                            size={18}
                            color="#18181B"
                          />
                        </View>
                        <Text style={styles.waAttachLabel}>Lokasi</Text>
                      </Pressable>
                    </View>
                  )}

                  <View style={styles.chatInputBar}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Lampiran chat"
                      disabled={isSendingChat}
                      onPress={() => setAttachMenuOpen((prev) => !prev)}
                      style={({ pressed }) => [
                        styles.waPlusBtn,
                        attachMenuOpen && styles.waPlusBtnActive,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Ionicons
                        name={attachMenuOpen ? "close" : "add"}
                        size={20}
                        color={attachMenuOpen ? "#FFFFFF" : "#18181B"}
                      />
                    </Pressable>

                    <TextInput
                      value={chatInput}
                      onChangeText={setChatInput}
                      placeholder={
                        isAdmin
                          ? `Balas ${activeAdminThread?.threadUserName ?? "pengguna"}...`
                          : "Tulis Pesan..."
                      }
                      placeholderTextColor="#71717A"
                      style={styles.chatTextInput}
                      multiline
                    />

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Kirim pesan"
                      disabled={!chatInput.trim()}
                      onPress={() => void handleSendChat()}
                      style={({ pressed }) => [
                        styles.chatSendBtn,
                        !chatInput.trim() && styles.buttonDisabled,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Ionicons name="send" size={16} color="#FFFFFF" />
                    </Pressable>
                  </View>
                </View>
              )}
            </View>
          )}
        </ScrollView>

        {showFloatingRentBar && (
          <View
            style={[
              styles.floatingBar,
              { bottom: bottomBarOffset },
            ]}
          >
            {alat.stok > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Sewa ${alat.nama}`}
                onPress={openRentModal}
                style={({ pressed }) => [
                  styles.floatingCtaButton,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.floatingCtaText} numberOfLines={1}>
                  Sewa
                </Text>
              </Pressable>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  stockWatched
                    ? `Nonaktifkan pengingat stok ${alat.nama}`
                    : `Aktifkan pengingat stok ${alat.nama}`
                }
                accessibilityState={{ selected: stockWatched }}
                onPress={() => void handleToggleStockReminder()}
                style={({ pressed }) => [
                  styles.floatingCtaButton,
                  styles.floatingReminderButton,
                  stockWatched && styles.floatingReminderActiveButton,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons
                  name={stockWatched ? "notifications" : "notifications-outline"}
                  size={18}
                  color={stockWatched ? "#15803D" : "#FFFFFF"}
                />
                <Text
                  style={[
                    styles.floatingCtaText,
                    stockWatched && styles.floatingReminderActiveText,
                  ]}
                  numberOfLines={1}
                >
                  {stockWatched ? "Pengingat Aktif" : "Aktifkan Pengingat"}
                </Text>
              </Pressable>
            )}
          </View>
        )}

        <Modal
          visible={previewImageUri !== null}
          transparent
          animationType="fade"
          onRequestClose={() => setPreviewImageUri(null)}
        >
          <View style={styles.imagePreviewBackdrop}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Tutup pratinjau gambar"
              onPress={() => setPreviewImageUri(null)}
              style={styles.imagePreviewCloseBtn}
            >
              <Ionicons name="close" size={24} color="#FFFFFF" />
            </Pressable>
            {previewImageUri && (
              <Image
                source={{ uri: previewImageUri }}
                style={styles.imagePreviewFull}
                contentFit="contain"
              />
            )}
          </View>
        </Modal>

        <Modal
          visible={modalVisible}
          animationType="slide"
          transparent
          onRequestClose={() => setModalVisible(false)}
        >
          <View style={[styles.modalBackdrop, isCompact && { padding: 12 }]}>
            <View
              style={[
                styles.modalCard,
                isCompact && { padding: 16, borderRadius: 18 },
              ]}
            >
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Sewa & Bayar QRIS</Text>
                <Pressable onPress={() => setModalVisible(false)}>
                  <Ionicons name="close" size={24} color="#64748B" />
                </Pressable>
              </View>

              <ScrollView
                style={styles.modalScroll}
                contentContainerStyle={styles.modalScrollContent}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                <Text style={styles.modalItemTitle}>{alat.nama}</Text>
                <Text style={styles.modalItemSub}>
                  Rp {alat.hargaSewa.toLocaleString("id-ID")} / hari • Stok:{" "}
                  {alat.stok} unit
                </Text>

                <View
                  style={[
                    styles.durationStepperCard,
                    isCompact && styles.durationStepperCardCompact,
                  ]}
                >
                  <View style={styles.durationStepperInfo}>
                    <Text style={styles.durationStepperTitle}>Jumlah Unit</Text>
                    <Text style={styles.durationStepperPrice}>
                      Tersedia {alat.stok} unit
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.durationStepperControls,
                      isCompact && styles.durationStepperControlsCompact,
                    ]}
                  >
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Kurangi jumlah unit"
                      disabled={jumlahNum <= 1}
                      onPress={() => {
                        const current = Number(jumlahText) || 1;
                        setJumlahText(String(Math.max(1, current - 1)));
                      }}
                      style={({ pressed }) => [
                        styles.stepperBtnMinus,
                        jumlahNum <= 1 && styles.stepperBtnDisabled,
                        pressed && jumlahNum > 1 && styles.pressed,
                      ]}
                    >
                      <Ionicons
                        name="remove"
                        size={20}
                        color={jumlahNum <= 1 ? "#9CA3AF" : "#18181B"}
                      />
                    </Pressable>

                    <View style={styles.stepperValueWrap}>
                      <TextInput
                        accessibilityLabel="Jumlah unit sewa"
                        value={jumlahText}
                        onChangeText={(text) =>
                          setJumlahText(text.replace(/[^0-9]/g, ""))
                        }
                        onBlur={() => {
                          const parsed = Number(jumlahText);
                          if (!jumlahText.trim() || parsed < 1) {
                            setJumlahText("1");
                          } else if (alat.stok > 0 && parsed > alat.stok) {
                            setJumlahText(String(alat.stok));
                          }
                        }}
                        keyboardType="numeric"
                        placeholder="1"
                        placeholderTextColor="#9CA3AF"
                        selectTextOnFocus
                        style={styles.stepperValueInput}
                      />
                      <Text style={styles.stepperValueUnit}>unit</Text>
                    </View>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Tambah jumlah unit"
                      disabled={alat.stok > 0 && jumlahNum >= alat.stok}
                      onPress={() => {
                        const current = Number(jumlahText) || 0;
                        const next =
                          alat.stok > 0
                            ? Math.min(alat.stok, current + 1)
                            : current + 1;
                        setJumlahText(String(next));
                      }}
                      style={({ pressed }) => [
                        styles.stepperBtnPlus,
                        alat.stok > 0 &&
                        jumlahNum >= alat.stok &&
                        styles.stepperBtnPlusDisabled,
                        pressed &&
                        !(alat.stok > 0 && jumlahNum >= alat.stok) &&
                        styles.pressed,
                      ]}
                    >
                      <Ionicons name="add" size={20} color="#FFFFFF" />
                    </Pressable>
                  </View>
                </View>

                <View
                  style={[
                    styles.durationStepperCard,
                    isCompact && styles.durationStepperCardCompact,
                  ]}
                >
                  <View style={styles.durationStepperInfo}>
                    <Text style={styles.durationStepperTitle}>Durasi Sewa</Text>
                    <Text style={styles.durationStepperPrice}>
                      Rp {alat.hargaSewa.toLocaleString("id-ID")} / hari
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.durationStepperControls,
                      isCompact && styles.durationStepperControlsCompact,
                    ]}
                  >
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Kurangi durasi sewa"
                      disabled={(Number(hariText) || 1) <= 1}
                      onPress={() => {
                        const current = Number(hariText) || 1;
                        setHariText(String(Math.max(1, current - 1)));
                      }}
                      style={({ pressed }) => [
                        styles.stepperBtnMinus,
                        (Number(hariText) || 1) <= 1 &&
                        styles.stepperBtnDisabled,
                        pressed &&
                        (Number(hariText) || 1) > 1 &&
                        styles.pressed,
                      ]}
                    >
                      <Ionicons
                        name="remove"
                        size={20}
                        color={
                          (Number(hariText) || 1) <= 1 ? "#9CA3AF" : "#18181B"
                        }
                      />
                    </Pressable>

                    <View style={styles.stepperValueWrap}>
                      <TextInput
                        accessibilityLabel="Durasi sewa dalam hari"
                        value={hariText}
                        onChangeText={(text) =>
                          setHariText(text.replace(/[^0-9]/g, ""))
                        }
                        onBlur={() => {
                          if (!hariText.trim() || Number(hariText) < 1) {
                            setHariText("1");
                          }
                        }}
                        keyboardType="numeric"
                        placeholder="1"
                        placeholderTextColor="#9CA3AF"
                        selectTextOnFocus
                        style={styles.stepperValueInput}
                      />
                      <Text style={styles.stepperValueUnit}>hari</Text>
                    </View>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Tambah durasi sewa"
                      onPress={() => {
                        const current = Number(hariText) || 0;
                        setHariText(String(current + 1));
                      }}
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
                      style={[styles.qrisImage, isCompact && { height: 170 }]}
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
                      : "Konfirmasi Pembayarana"}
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
    backgroundColor: "#F7F5F4",
    alignItems: "center",
  },
  container: {
    flex: 1,
    width: "100%",
    maxWidth: 680,
    backgroundColor: "#F7F5F4",
    position: "relative",
    overflow: "hidden",
  },
  header: {
    paddingHorizontal: 18,
    paddingBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#F7F5F4",
  },
  circleIconBtn: {
    width: 44,
    height: 44,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    justifyContent: "center",
    alignItems: "center",
    boxShadow: "0px 4px 12px rgba(24, 24, 27, 0.06)",
    elevation: 2,
  },
  circleIconBtnActive: {
    backgroundColor: "#18181B",
  },
  headerSide: {
    width: 44,
    alignItems: "flex-start",
  },
  headerSideWide: {
    width: 96,
    alignItems: "flex-start",
  },
  headerActionsRow: {
    width: 96,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 8,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#18181B",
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
    height: 264,
    borderRadius: 24,
    backgroundColor: "#E5E7EB",
    overflow: "hidden",
    position: "relative",
    marginBottom: 14,
  },
  heroSlide: {
    width: "100%",
    height: "100%",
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
  toggleReviewsBtn: {
    alignSelf: "center",
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: "#F4F4F5",
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.08)",
    marginTop: 4,
  },
  toggleReviewsBtnText: {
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
    backgroundColor: "transparent",
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  floatingCtaButton: {
    backgroundColor: "#18181B",
    borderRadius: 999,
    paddingHorizontal: 32,
    paddingVertical: 14,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "0px 10px 28px rgba(17, 24, 39, 0.22)",
    elevation: 8,
  },
  floatingReminderButton: {
    paddingHorizontal: 24,
  },
  floatingReminderActiveButton: {
    backgroundColor: "#ECFDF5",
    borderWidth: 1.5,
    borderColor: "#15803D",
  },
  floatingReminderActiveText: {
    color: "#15803D",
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
    overflow: "hidden",
  },
  modalScroll: {
    flexShrink: 1,
  },
  modalScrollContent: {
    paddingBottom: 6,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
    marginBottom: 10,
  },
  modalTitle: {
    flex: 1,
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
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 20,
    backgroundColor: "#F8F8FC",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  durationStepperCardCompact: {
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 16,
    gap: 8,
  },
  durationStepperInfo: {
    flex: 1,
    minWidth: 110,
  },
  durationStepperTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#111827",
  },
  durationStepperPrice: {
    fontSize: 13,
    fontWeight: "700",
    color: "#52525B",
    marginTop: 3,
  },
  durationStepperControls: {
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 0,
    gap: 10,
  },
  durationStepperControlsCompact: {
    gap: 8,
  },
  stepperBtnMinus: {
    width: 38,
    height: 38,
    borderRadius: 999,
    backgroundColor: "#E4E4E7",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  stepperBtnDisabled: {
    backgroundColor: "#ECEEF2",
  },
  stepperBtnPlus: {
    width: 38,
    height: 38,
    borderRadius: 999,
    backgroundColor: "#18181B",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  stepperBtnPlusDisabled: {
    backgroundColor: "#9CA3AF",
  },
  stepperValueWrap: {
    width: 48,
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  stepperValueInput: {
    width: 44,
    maxWidth: 44,
    minWidth: 0,
    fontSize: 17,
    fontWeight: "800",
    color: "#18181B",
    lineHeight: 20,
    textAlign: "center",
    paddingVertical: 0,
    paddingHorizontal: 2,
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
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 6,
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
    flexShrink: 1,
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
    flexWrap: "wrap",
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
    flexShrink: 0,
  },
  uploadBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#18181B",
  },
  uploadFileName: {
    flex: 1,
    minWidth: 120,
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
    minHeight: 48,
    backgroundColor: "#18181B",
    borderRadius: 999,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 20,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  buttonDisabled: {
    opacity: 0.55,
  },
  submitButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "bold",
    textAlign: "center",
  },
  waContainer: {
    width: "100%",
  },
  waListCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.06)",
    boxShadow: "0px 8px 20px rgba(24, 24, 27, 0.05)",
    elevation: 2,
  },
  waListHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#F4F4F5",
  },
  waThreadList: {
    paddingVertical: 4,
  },
  waThreadItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#F4F4F5",
  },
  waThreadAvatar: {
    width: 46,
    height: 46,
    borderRadius: 999,
    backgroundColor: "#18181B",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  waAvatarImage: {
    width: "100%",
    height: "100%",
  },
  waThreadAvatarText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
  },
  waThreadBody: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  waThreadTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  waThreadName: {
    fontSize: 14.5,
    fontWeight: "800",
    color: "#18181B",
    flex: 1,
  },
  waThreadTime: {
    fontSize: 11,
    color: "#71717A",
  },
  waThreadEmail: {
    fontSize: 11.5,
    color: "#71717A",
  },
  waThreadBottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginTop: 2,
  },
  waThreadPreview: {
    flex: 1,
    fontSize: 12.5,
    color: "#52525B",
  },
  waThreadCountBadge: {
    minWidth: 22,
    height: 22,
    borderRadius: 999,
    paddingHorizontal: 6,
    backgroundColor: "#18181B",
    alignItems: "center",
    justifyContent: "center",
  },
  waThreadCountText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
  },
  waRoomCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.06)",
    boxShadow: "0px 8px 20px rgba(24, 24, 27, 0.05)",
    elevation: 2,
  },
  waRoomHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#F4F4F5",
  },
  waBackBtn: {
    width: 34,
    height: 34,
    borderRadius: 999,
    backgroundColor: "#F4F4F5",
    alignItems: "center",
    justifyContent: "center",
  },
  waHeaderAvatar: {
    width: 40,
    height: 40,
    borderRadius: 999,
    backgroundColor: "#18181B",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  waHeaderAvatarText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
  },
  waHeaderTextCol: {
    flex: 1,
    minWidth: 0,
  },
  waHeaderName: {
    fontSize: 15,
    fontWeight: "800",
    color: "#18181B",
  },
  waOnlineRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 2,
  },
  waOnlineDot: {
    width: 7,
    height: 7,
    borderRadius: 999,
    backgroundColor: "#15803D",
  },
  waHeaderSub: {
    fontSize: 11.5,
    color: "#52525B",
    flex: 1,
  },
  waCanvas: {
    backgroundColor: "#F7F5F4",
    padding: 14,
    gap: 12,
    minHeight: 240,
  },
  waContextCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.06)",
    gap: 10,
  },
  waContextHeading: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#18181B",
  },
  waContextBody: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#F9F9FB",
    borderRadius: 12,
    padding: 8,
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.05)",
  },
  waContextThumb: {
    width: 52,
    height: 52,
    borderRadius: 10,
    backgroundColor: "#F4F4F5",
  },
  waContextInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  waContextTitle: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#18181B",
  },
  waContextPrice: {
    fontSize: 12,
    color: "#52525B",
    fontWeight: "600",
  },
  waContextStatus: {
    fontSize: 12,
    fontWeight: "700",
    color: "#15803D",
  },
  waContextStatusEmpty: {
    color: "#B91C1C",
  },
  waContextOrderMeta: {
    borderTopWidth: 1,
    borderTopColor: "#F4F4F5",
    paddingTop: 8,
    gap: 4,
  },
  waContextMetaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
  },
  waContextMetaLabel: {
    fontSize: 11.5,
    color: "#71717A",
  },
  waContextMetaValue: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#18181B",
    flexShrink: 1,
    textAlign: "right",
  },
  waEmptyBubble: {
    alignSelf: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.06)",
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  waEmptyText: {
    fontSize: 12.5,
    color: "#52525B",
    textAlign: "center",
  },
  chatMessagesWrap: {
    gap: 8,
  },
  chatBubbleRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 6,
    width: "100%",
  },
  chatBubbleRowMine: {
    justifyContent: "flex-end",
  },
  chatBubbleRowOther: {
    justifyContent: "flex-start",
  },
  chatBubbleAvatar: {
    width: 26,
    height: 26,
    borderRadius: 999,
    backgroundColor: "#18181B",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  chatBubbleAvatarText: {
    color: "#FFFFFF",
    fontSize: 9.5,
    fontWeight: "800",
  },
  chatBubble: {
    maxWidth: "76%",
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 4,
    boxShadow: "0px 2px 6px rgba(24, 24, 27, 0.06)",
    elevation: 1,
  },
  chatBubbleAttachment: {
    width: 250,
  },
  chatBubbleMine: {
    backgroundColor: "#18181B",
    borderTopRightRadius: 4,
  },
  chatBubbleOther: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.06)",
    borderTopLeftRadius: 4,
  },
  chatSenderLabel: {
    fontSize: 11,
    fontWeight: "800",
    color: "#52525B",
  },
  chatBubbleText: {
    fontSize: 13.5,
    lineHeight: 19,
    color: "#18181B",
  },
  chatBubbleTextMine: {
    color: "#FFFFFF",
  },
  waTimeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 4,
    marginTop: 2,
  },
  chatTimeText: {
    fontSize: 10,
    color: "#71717A",
  },
  chatTimeTextMine: {
    color: "#D4D4D8",
  },
  waAttachmentImageWrap: {
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: "#F4F4F5",
  },
  waAttachmentImage: {
    width: 148,
    height: 112,
    borderRadius: 12,
  },
  waFileCard: {
    flexDirection: "row",
    alignItems: "center",
    width: "100%",
    gap: 8,
    backgroundColor: "#F7F5F4",
    borderRadius: 12,
    padding: 7,
    minWidth: 0,
    maxWidth: "100%",
  },
  waFileCardMine: {
    backgroundColor: "rgba(255, 255, 255, 0.14)",
  },
  waFileIconBox: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  waFileIconBoxMine: {
    backgroundColor: "rgba(255, 255, 255, 0.18)",
  },
  waLocationCard: {
    flexDirection: "row",
    alignItems: "center",
    width: "100%",
    gap: 8,
    backgroundColor: "#F7F5F4",
    borderRadius: 12,
    padding: 7,
    minWidth: 0,
    maxWidth: "100%",
  },
  waLocationIconBox: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  waFileMeta: {
    flex: 1,
    minWidth: 0,
  },
  waFileName: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#18181B",
  },
  waFileNameMine: {
    color: "#FFFFFF",
  },
  waFileHint: {
    fontSize: 11,
    color: "#52525B",
    marginTop: 1,
  },
  waFileHintMine: {
    color: "#D4D4D8",
  },
  waAttachDrawer: {
    flexDirection: "row",
    justifyContent: "space-around",
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: "#F9F9FB",
    borderTopWidth: 1,
    borderTopColor: "#F4F4F5",
  },
  waAttachItem: {
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
  },
  waAttachIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  waAttachLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#18181B",
  },
  chatInputBar: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    backgroundColor: "#FFFFFF",
    borderTopWidth: 1,
    borderTopColor: "#F4F4F5",
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  waPlusBtn: {
    width: 38,
    height: 38,
    borderRadius: 999,
    backgroundColor: "#F4F4F5",
    alignItems: "center",
    justifyContent: "center",
  },
  waPlusBtnActive: {
    backgroundColor: "#18181B",
  },
  chatTextInput: {
    flex: 1,
    fontSize: 13.5,
    color: "#18181B",
    backgroundColor: "#F7F5F4",
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.08)",
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    maxHeight: 96,
  },
  chatSendBtn: {
    width: 38,
    height: 38,
    borderRadius: 999,
    backgroundColor: "#18181B",
    alignItems: "center",
    justifyContent: "center",
  },
  imagePreviewBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.9)",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
  },
  imagePreviewCloseBtn: {
    position: "absolute",
    top: 40,
    right: 20,
    width: 42,
    height: 42,
    borderRadius: 999,
    backgroundColor: "rgba(255, 255, 255, 0.16)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 10,
  },
  imagePreviewFull: {
    width: "100%",
    height: "80%",
  },
});
