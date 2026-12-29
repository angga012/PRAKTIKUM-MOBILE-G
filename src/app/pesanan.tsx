import Ionicons from "@expo/vector-icons/Ionicons";
import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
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
import { useSafeAreaInsets } from "react-native-safe-area-context";

import FloatingBottomNav from "@/components/FloatingBottomNav";
import { getApiTools, mapApiToolToAlat } from "@/Data/api";
import { useResponsive } from "@/hooks/use-responsive";
import type { ApiTool } from "@/Types/api";
import { useAuth } from "@/contexts/AuthContexts";
import {
  getToolTargetKey,
  useReviews,
  type ReviewItem,
} from "@/contexts/ReviewContext";
import {
  useSewa,
  type PesananSewa,
  type StatusSewa,
} from "@/contexts/SewaContext";

function getStatusBadgeColors(status: StatusSewa): {
  bg: string;
  text: string;
} {
  if (status === "Disewa") {
    return { bg: "#ECFDF5", text: "#15803D" };
  }
  if (status === "Selesai") {
    return { bg: "#F4F4F5", text: "#18181B" };
  }
  if (status === "Ditolak") {
    return { bg: "#FEF2F2", text: "#B91C1C" };
  }
  return { bg: "#F4F4F5", text: "#18181B" };
}

export default function PesananScreen() {
  const insets = useSafeAreaInsets();
  const { paddingX, getTopPadding, getBottomPadding } = useResponsive();
  const { session } = useAuth();
  const { pesananList, refreshSewa } = useSewa();
  const { reviews, refreshReviews, addReview } = useReviews();

  const [apiTools, setApiTools] = useState<ApiTool[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<PesananSewa | null>(null);
  const [selectedExistingReview, setSelectedExistingReview] =
    useState<ReviewItem | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void refreshSewa();
      void refreshReviews();
    }, [refreshReviews, refreshSewa]),
  );

  useEffect(() => {
    let active = true;
    getApiTools()
      .then((tools) => {
        if (active) setApiTools(tools);
      })
      .catch(() => {
        // Abaikan jika gagal mengambil daftar alat API
      });
    return () => {
      active = false;
    };
  }, []);

  const userEmail = session?.user.email ?? "-";
  const userId = session?.user.id;
  const myOrders = pesananList.filter(
    (order) =>
      (userId && order.userId === userId) || order.penyewaEmail === userEmail,
  );

  const resolveOrderTarget = useCallback(
    (order: PesananSewa, toolsList: ApiTool[] = apiTools) => {
      if (order.alatId !== null) {
        return {
          isApiItem: false,
          alatId: order.alatId,
          targetKey: getToolTargetKey(order.alatId, false),
          apiTool: undefined as ApiTool | undefined,
        };
      }
      const matchedApi = toolsList.find(
        (t) => t.title.toLowerCase() === order.alatNama.toLowerCase(),
      );
      if (matchedApi) {
        return {
          isApiItem: true,
          alatId: matchedApi.id,
          targetKey: getToolTargetKey(matchedApi.id, true),
          apiTool: matchedApi,
        };
      }
      const existingApiReview = reviews.find(
        (r) =>
          r.targetKey.startsWith("api-") &&
          r.alatNama.toLowerCase() === order.alatNama.toLowerCase(),
      );
      if (existingApiReview) {
        return {
          isApiItem: true,
          alatId: existingApiReview.alatId,
          targetKey: existingApiReview.targetKey,
          apiTool: undefined as ApiTool | undefined,
        };
      }
      return {
        isApiItem: true,
        alatId: 0,
        targetKey: "api-0",
        apiTool: undefined as ApiTool | undefined,
      };
    },
    [apiTools, reviews],
  );

  const findUserReviewForOrder = useCallback(
    (order: PesananSewa): ReviewItem | null => {
      const target = resolveOrderTarget(order);
      const normalizedEmail = userEmail.trim().toLowerCase();
      return (
        reviews.find((r) => {
          if (r.id.startsWith("rev-1-") || r.id.startsWith("rev-2-")) {
            return false;
          }
          const sameTool =
            r.targetKey === target.targetKey ||
            (target.isApiItem &&
              r.targetKey.startsWith("api-") &&
              r.alatNama.toLowerCase() === order.alatNama.toLowerCase());
          if (!sameTool) return false;
          if (userId && r.userId) return r.userId === userId;
          return r.authorEmail.trim().toLowerCase() === normalizedEmail;
        }) ?? null
      );
    },
    [resolveOrderTarget, reviews, userEmail, userId],
  );

  function openUlasanModal(order: PesananSewa) {
    const existing = findUserReviewForOrder(order);
    setSelectedOrder(order);
    setSelectedExistingReview(existing);
    setReviewRating(existing?.rating ?? 5);
    setReviewComment(existing?.comment ?? "");
    setReviewError(null);
  }

  function closeUlasanModal() {
    if (isSubmittingReview) return;
    setSelectedOrder(null);
    setSelectedExistingReview(null);
    setReviewError(null);
  }

  async function handleSubmitReview() {
    if (!selectedOrder || isSubmittingReview) return;
    const trimmed = reviewComment.trim();
    if (!trimmed) {
      setReviewError("Tulis komentar ulasan terlebih dahulu.");
      return;
    }

    setIsSubmittingReview(true);
    setReviewError(null);
    try {
      let currentTools = apiTools;
      if (selectedOrder.alatId === null && currentTools.length === 0) {
        try {
          currentTools = await getApiTools();
          setApiTools(currentTools);
        } catch {
          // Gunakan fallback jika gagal memuat API
        }
      }
      const target = resolveOrderTarget(selectedOrder, currentTools);
      await addReview({
        targetKey: target.targetKey,
        alatId: target.alatId,
        alatNama: selectedOrder.alatNama,
        rating: reviewRating,
        comment: trimmed,
      });
      setSelectedOrder(null);
      setSelectedExistingReview(null);
      setReviewComment("");
      setReviewRating(5);
    } catch (error) {
      setReviewError(
        error instanceof Error
          ? error.message
          : "Ulasan tidak berhasil dikirim.",
      );
    } finally {
      setIsSubmittingReview(false);
    }
  }

  function handleOpenDetailFromReview(order: PesananSewa) {
    const target = resolveOrderTarget(order);
    closeUlasanModal();
    if (target.isApiItem) {
      if (target.apiTool) {
        const mapped = mapApiToolToAlat(target.apiTool);
        router.push({
          pathname: "/detail",
          params: {
            id: String(mapped.id),
            source: "api",
            nama: mapped.nama,
            kategori: mapped.kategori,
            hargaSewa: String(mapped.hargaSewa),
            stok: String(mapped.stok),
            deskripsi: mapped.deskripsi,
            gambar: mapped.gambar,
          },
        });
        return;
      }
      router.push({
        pathname: "/detail",
        params: {
          id: String(target.alatId),
          source: "api",
          nama: order.alatNama,
          gambar: order.alatGambar,
        },
      });
      return;
    }
    router.push({
      pathname: "/detail",
      params: { id: String(target.alatId) },
    });
  }

  const topPadding = getTopPadding(insets.top, 18, 16);
  const bottomPadding = getBottomPadding(insets.bottom, 110, 108);

  const handleKembali = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace("/");
  };

  return (
    <View style={styles.outerContainer}>
      <StatusBar style="dark" />
      <View style={styles.container}>
        <View
          style={[
            styles.headerBar,
            { paddingTop: topPadding, paddingHorizontal: paddingX },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Kembali"
            onPress={handleKembali}
            style={({ pressed }) => [
              styles.circleIconBtn,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="arrow-back" size={20} color="#18181B" />
          </Pressable>

          <Text style={styles.headerBarTitle}>Riwayat Sewa Saya</Text>

          <View style={styles.headerSpacer} />
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.content,
            { paddingTop: 12, paddingHorizontal: paddingX, paddingBottom: bottomPadding },
          ]}
        >
          <View pointerEvents="none" style={styles.topBackdrop} />

          <View style={styles.header}>
            <Text style={styles.eyebrow}>Transaksi & Status QRIS</Text>
          </View>

          {myOrders.length === 0 ? (
            <View style={styles.emptyCard}>
              <View style={styles.emptyIconCircle}>
                <Ionicons name="cube-outline" size={34} color="#18181B" />
              </View>
              <Text style={styles.emptyTitle}>Belum ada pengajuan sewa</Text>
              <Text style={styles.emptySubtitle}>
                Pilih alat yang kamu butuhkan di Beranda dan ajukan penyewaan
                langsung dengan pembayaran QRIS.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.replace("/")}
                style={({ pressed }) => [
                  styles.exploreBtn,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.exploreBtnText}>Cari Alat</Text>
                <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
              </Pressable>
            </View>
          ) : (
            <View style={styles.list}>
              {myOrders.map((order) => {
                const badge = getStatusBadgeColors(order.status);
                const userReview =
                  order.status === "Selesai"
                    ? findUserReviewForOrder(order)
                    : null;
                return (
                  <View key={order.id} style={styles.orderCard}>
                    <View style={styles.orderTopRow}>
                      <Image
                        key={`${order.id}-${order.alatGambar}`}
                        source={{ uri: order.alatGambar }}
                        style={styles.orderImage}
                        contentFit="contain"
                      />
                      <View style={styles.orderMainInfo}>
                        <Text numberOfLines={1} style={styles.orderTitle}>
                          {order.alatNama}
                        </Text>
                        <Text style={styles.orderMeta}>
                          {order.jumlah} unit × {order.hari} hari
                        </Text>
                        <Text style={styles.orderDate}>{order.createdAt}</Text>
                      </View>
                    </View>

                    <View style={styles.orderDivider} />

                    <View style={styles.orderBottomRow}>
                      <View>
                        <Text style={styles.totalLabel}>Total Bayar</Text>
                        <Text style={styles.totalPrice}>
                          Rp {order.totalHarga.toLocaleString("id-ID")}
                        </Text>
                      </View>

                      <View style={styles.statusActionsRow}>
                        {order.status === "Selesai" && (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={
                              userReview
                                ? `Lihat ulasan ${order.alatNama}`
                                : `Beri ulasan ${order.alatNama}`
                            }
                            onPress={() => openUlasanModal(order)}
                            style={({ pressed }) => [
                              styles.ulasanBtn,
                              userReview && styles.ulasanBtnDone,
                              pressed && styles.pressed,
                            ]}
                          >
                            <Ionicons
                              name={
                                userReview
                                  ? "checkmark-circle"
                                  : "star-outline"
                              }
                              size={14}
                              color={userReview ? "#15803D" : "#FFFFFF"}
                            />
                            <Text
                              style={[
                                styles.ulasanBtnText,
                                userReview && styles.ulasanBtnTextDone,
                              ]}
                            >
                              {userReview ? "Sudah Diulas" : "Ulasan"}
                            </Text>
                          </Pressable>
                        )}

                        <View
                          style={[
                            styles.statusBadge,
                            { backgroundColor: badge.bg },
                          ]}
                        >
                          <Text
                            style={[styles.statusText, { color: badge.text }]}
                          >
                            {order.status}
                          </Text>
                        </View>
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </ScrollView>

        <Modal
          visible={selectedOrder !== null}
          transparent
          animationType="slide"
          onRequestClose={closeUlasanModal}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>
                  {selectedExistingReview ? "Ulasan Anda" : "Beri Ulasan"}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Tutup modal ulasan"
                  onPress={closeUlasanModal}
                >
                  <Ionicons name="close" size={24} color="#64748B" />
                </Pressable>
              </View>

              {selectedOrder && (
                <ScrollView showsVerticalScrollIndicator={false}>
                  <View style={styles.modalToolRow}>
                    <Image
                      key={`${selectedOrder.id}-${selectedOrder.alatGambar}`}
                      source={{ uri: selectedOrder.alatGambar }}
                      style={styles.modalToolImage}
                      contentFit="contain"
                    />
                    <View style={styles.modalToolInfo}>
                      <Text numberOfLines={2} style={styles.modalToolTitle}>
                        {selectedOrder.alatNama}
                      </Text>
                      <Text style={styles.modalToolMeta}>
                        {selectedOrder.jumlah} unit × {selectedOrder.hari} hari
                      </Text>
                    </View>
                  </View>

                  {selectedExistingReview ? (
                    <View style={styles.existingReviewBox}>
                      <View style={styles.existingReviewTop}>
                        <View style={styles.starRow}>
                          {[1, 2, 3, 4, 5].map((star) => (
                            <Ionicons
                              key={star}
                              name={
                                star <= selectedExistingReview.rating
                                  ? "star"
                                  : "star-outline"
                              }
                              size={18}
                              color="#FACC15"
                            />
                          ))}
                        </View>
                        <Text style={styles.existingReviewDate}>
                          {selectedExistingReview.date}
                        </Text>
                      </View>
                      <Text style={styles.existingReviewComment}>
                        {selectedExistingReview.comment}
                      </Text>

                      {selectedExistingReview.adminReply && (
                        <View style={styles.modalAdminReplyBox}>
                          <Text style={styles.modalAdminReplyLabel}>
                            Balasan Admin
                          </Text>
                          <Text style={styles.modalAdminReplyText}>
                            {selectedExistingReview.adminReply}
                          </Text>
                        </View>
                      )}

                      <Pressable
                        accessibilityRole="button"
                        onPress={() =>
                          handleOpenDetailFromReview(selectedOrder)
                        }
                        style={({ pressed }) => [
                          styles.submitReviewBtn,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text style={styles.submitReviewBtnText}>
                          Lihat di Detail Barang
                        </Text>
                      </Pressable>
                    </View>
                  ) : (
                    <>
                      <Text style={styles.modalLabel}>Penilaian Bintang</Text>
                      <View style={styles.starRow}>
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Pressable
                            key={star}
                            accessibilityRole="button"
                            accessibilityLabel={`Beri ${star} bintang`}
                            onPress={() => setReviewRating(star)}
                            hitSlop={4}
                          >
                            <Ionicons
                              name={
                                star <= reviewRating ? "star" : "star-outline"
                              }
                              size={28}
                              color="#FACC15"
                            />
                          </Pressable>
                        ))}
                      </View>

                      <Text style={styles.modalLabel}>Tulis Ulasan</Text>
                      <TextInput
                        value={reviewComment}
                        onChangeText={(text) => {
                          setReviewComment(text);
                          if (reviewError) setReviewError(null);
                        }}
                        placeholder="Bagikan pengalaman Anda menggunakan alat ini..."
                        placeholderTextColor="#9CA3AF"
                        multiline
                        style={styles.reviewInput}
                      />

                      {reviewError && (
                        <Text style={styles.reviewErrorText}>
                          {reviewError}
                        </Text>
                      )}

                      <Pressable
                        accessibilityRole="button"
                        disabled={!reviewComment.trim() || isSubmittingReview}
                        onPress={() => void handleSubmitReview()}
                        style={({ pressed }) => [
                          styles.submitReviewBtn,
                          (!reviewComment.trim() || isSubmittingReview) &&
                            styles.buttonDisabled,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text style={styles.submitReviewBtnText}>
                          {isSubmittingReview ? "Mengirim..." : "Kirim Ulasan"}
                        </Text>
                      </Pressable>
                    </>
                  )}
                </ScrollView>
              )}
            </View>
          </View>
        </Modal>

        <FloatingBottomNav activeTab="pesanan" />
      </View>
    </View>
  );
}

const isWeb = Platform.OS === "web";

const styles = StyleSheet.create({
  outerContainer: {
    flex: 1,
    backgroundColor: "#F7F5F4",
    alignItems: "center",
  },
  container: {
    flex: 1,
    width: "100%",
    maxWidth: 1600,
    backgroundColor: "#F7F5F4",
    alignSelf: "center",
    overflow: "hidden",
  },
  content: {
    width: "100%",
    maxWidth: 1450,
    alignSelf: "center",
    paddingHorizontal: 16,
  },
  topBackdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 240,
    backgroundImage:
      "radial-gradient(ellipse 95% 85% at 82% 10%, rgba(24, 24, 27, 0.14) 0%, rgba(24, 24, 27, 0.06) 48%, rgba(247, 245, 244, 0) 88%)",
  },
  headerBar: {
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
  headerBarTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#18181B",
  },
  headerSpacer: {
    width: 44,
  },
  header: {
    marginBottom: 12,
  },
  eyebrow: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#71717A",
  },
  emptyCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    paddingVertical: 36,
    paddingHorizontal: 22,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.06)",
    boxShadow: "0px 10px 26px rgba(24, 24, 27, 0.05)",
  },
  emptyIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 999,
    backgroundColor: "#F4F4F5",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#18181B",
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: "#71717A",
    textAlign: "center",
    maxWidth: 320,
    marginBottom: 20,
  },
  exploreBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#18181B",
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 12,
    boxShadow: "0px 8px 18px rgba(24, 24, 27, 0.22)",
  },
  exploreBtnText: {
    color: "#FFFFFF",
    fontSize: 13.5,
    fontWeight: "700",
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
  list: {
    gap: 12,
  },
  orderCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 14,
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.06)",
    boxShadow: "0px 8px 20px rgba(24, 24, 27, 0.05)",
  },
  orderTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  orderImage: {
    width: 64,
    height: 64,
    borderRadius: 14,
    backgroundColor: "#F7F5F4",
  },
  orderMainInfo: {
    flex: 1,
    minWidth: 0,
  },
  orderTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#18181B",
  },
  orderMeta: {
    fontSize: 12.5,
    color: "#52525B",
    marginTop: 3,
  },
  orderDate: {
    fontSize: 11,
    color: "#A1A1AA",
    marginTop: 2,
  },
  orderDivider: {
    height: 1,
    backgroundColor: "#F4F4F5",
    marginVertical: 12,
  },
  orderBottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  totalLabel: {
    fontSize: 11,
    color: "#71717A",
  },
  totalPrice: {
    fontSize: 15,
    fontWeight: "800",
    color: "#18181B",
    marginTop: 1,
  },
  statusActionsRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    gap: 8,
  },
  ulasanBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#18181B",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  ulasanBtnDone: {
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#A7F3D0",
  },
  ulasanBtnText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  ulasanBtnTextDone: {
    color: "#15803D",
  },
  statusBadge: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  statusText: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.55)",
    justifyContent: "center",
    padding: 16,
  },
  modalCard: {
    width: "100%",
    maxWidth: 460,
    maxHeight: "88%",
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
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#111827",
  },
  modalToolRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#F8F8FC",
    borderRadius: 14,
    padding: 10,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "#ECEEF2",
  },
  modalToolImage: {
    width: 52,
    height: 52,
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
  },
  modalToolInfo: {
    flex: 1,
    minWidth: 0,
  },
  modalToolTitle: {
    fontSize: 14.5,
    fontWeight: "700",
    color: "#18181B",
  },
  modalToolMeta: {
    fontSize: 12,
    color: "#71717A",
    marginTop: 2,
  },
  modalLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: "#18181B",
    marginBottom: 8,
    marginTop: 4,
  },
  starRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 14,
  },
  reviewInput: {
    backgroundColor: "#F9FAFB",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 13.5,
    color: "#111827",
    minHeight: 96,
    textAlignVertical: "top",
  },
  reviewErrorText: {
    marginTop: 10,
    color: "#B91C1C",
    fontSize: 12.5,
    fontWeight: "600",
  },
  submitReviewBtn: {
    height: 46,
    backgroundColor: "#18181B",
    borderRadius: 999,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 16,
    paddingHorizontal: 16,
  },
  submitReviewBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  existingReviewBox: {
    gap: 10,
  },
  existingReviewTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  existingReviewDate: {
    fontSize: 11.5,
    color: "#9CA3AF",
  },
  existingReviewComment: {
    fontSize: 13.5,
    lineHeight: 20,
    color: "#374151",
    backgroundColor: "#F9FAFB",
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: "#F1F5F9",
  },
  modalAdminReplyBox: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#E4E4E7",
    borderLeftWidth: 3,
    borderLeftColor: "#18181B",
    gap: 4,
  },
  modalAdminReplyLabel: {
    fontSize: 11.5,
    fontWeight: "800",
    color: "#18181B",
  },
  modalAdminReplyText: {
    fontSize: 13,
    lineHeight: 19,
    color: "#3F3F46",
  },
});
