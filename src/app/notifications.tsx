import Ionicons from "@expo/vector-icons/Ionicons";
import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAlat } from "@/contexts/AlatContext";
import { useAuth } from "@/contexts/AuthContexts";
import { useFavorites } from "@/contexts/FavoritesContext";
import {
  useNotifications,
  type AppNotificationItem,
} from "@/contexts/NotificationContext";
import { useSewa } from "@/contexts/SewaContext";
import {
  computeOrderDueDateMs,
  DAILY_ID,
  formatDueCountdownLabel,
  getScheduledNotificationsAsync,
  resolveNotificationRoute,
  scheduleLocalNotification,
  sendRemotePushTestNotification,
  toggleDailyReminder,
} from "@/lib/notifications";

const isWeb = Platform.OS === "web";
const DAILY_STORAGE_KEY = "daily_reminder_enabled_v1";

async function readDailyFlag(): Promise<boolean> {
  try {
    const val = isWeb
      ? typeof localStorage !== "undefined"
        ? localStorage.getItem(DAILY_STORAGE_KEY)
        : null
      : await SecureStore.getItemAsync(DAILY_STORAGE_KEY);
    return val === "1";
  } catch {
    return false;
  }
}

async function saveDailyFlag(enabled: boolean): Promise<void> {
  try {
    if (isWeb) {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(DAILY_STORAGE_KEY, enabled ? "1" : "0");
      }
      return;
    }
    await SecureStore.setItemAsync(DAILY_STORAGE_KEY, enabled ? "1" : "0");
  } catch {
    // Abaikan error storage
  }
}

export default function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const { isAdmin, session } = useAuth();
  const { alatList, refreshAlat } = useAlat();
  const { isAlatLiked } = useFavorites();
  const { pesananList, refreshSewa } = useSewa();
  const {
    inbox,
    unreadCount,
    reminderPrefs,
    isStockWatched,
    updateReminderPref,
    expoPushToken,
    permissionStatus,
    isRegistering,
    tokenError,
    registerPushToken,
    markAsRead,
    markAllAsRead,
    clearInbox,
  } = useNotifications();

  const [activeTab, setActiveTab] = useState<"inbox" | "push">("inbox");
  const [isDailyOn, setIsDailyOn] = useState(reminderPrefs.dailyReminder);
  const [isSendingRemote, setIsSendingRemote] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      void refreshAlat();
      void refreshSewa();
    }, [refreshAlat, refreshSewa]),
  );

  const userEmail = (session?.user.email ?? "-").trim().toLowerCase();
  const userId = session?.user.id;

  const myOrders = useMemo(
    () =>
      pesananList.filter(
        (order) =>
          (userId && order.userId === userId) ||
          order.penyewaEmail.trim().toLowerCase() === userEmail,
      ),
    [pesananList, userEmail, userId],
  );

  const activeUserRentals = useMemo(
    () => myOrders.filter((order) => order.status === "Disewa"),
    [myOrders],
  );

  const pendingApprovalOrders = useMemo(
    () =>
      isAdmin
        ? pesananList.filter((order) => order.status === "Menunggu Verifikasi")
        : myOrders.filter((order) => order.status === "Menunggu Verifikasi"),
    [isAdmin, myOrders, pesananList],
  );

  const outOfStockAlat = useMemo(
    () => alatList.filter((item) => item.stok <= 0),
    [alatList],
  );

  const newestAlatList = useMemo(
    () => [...alatList].sort((a, b) => b.id - a.id).slice(0, 3),
    [alatList],
  );

  const refreshDailyStatus = useCallback(async () => {
    try {
      const [items, storedFlag] = await Promise.all([
        getScheduledNotificationsAsync(),
        readDailyFlag(),
      ]);
      const hasScheduled = items.some((i) => i.identifier === DAILY_ID);
      setIsDailyOn(hasScheduled || storedFlag);
    } catch {
      setIsDailyOn(await readDailyFlag());
    }
  }, []);

  useEffect(() => {
    void refreshDailyStatus();
  }, [refreshDailyStatus]);

  async function handleToggleDaily() {
    setFeedback(null);
    setErrorMsg(null);
    const nextState = !isDailyOn;
    try {
      if (!isWeb) {
        await toggleDailyReminder(nextState, isAdmin);
      }
      await saveDailyFlag(nextState);
      setIsDailyOn(nextState);
      updateReminderPref("dailyReminder", nextState);
      setFeedback(
        nextState
          ? "Pengingat harian pukul 09.00 diaktifkan."
          : "Pengingat harian pukul 09.00 dinonaktifkan.",
      );
    } catch (e: unknown) {
      setErrorMsg(
        e instanceof Error ? e.message : "Gagal mengatur pengingat harian.",
      );
    }
  }

  async function handleSchedule5s() {
    setFeedback(null);
    setErrorMsg(null);
    try {
      await scheduleLocalNotification(
        {
          title: "Pengingat Sewa Alat",
          body: "Cek status penyewaan alat Anda di aplikasi.",
          data: { route: "/pesanan" },
        },
        5,
      );
      setFeedback(
        "Notifikasi dijadwalkan 5 detik.",
      );
    } catch (e: unknown) {
      setErrorMsg(
        e instanceof Error ? e.message : "Gagal menjadwalkan notifikasi.",
      );
    }
  }

  async function handleSendRemotePush() {
    if (!expoPushToken || isSendingRemote) return;
    setFeedback(null);
    setErrorMsg(null);
    setIsSendingRemote(true);
    try {
      const res = await sendRemotePushTestNotification({
        expoPushToken,
        title: "Pembaruan Sewa Alat",
        body: "Ketuk untuk melihat riwayat dan status sewa alat Anda.",
        data: { route: "/pesanan" },
      });
      setFeedback(
        res.id
          ? `Remote push terkirim ke perangkat (Ticket: ${res.id}).`
          : "Remote push berhasil dikirim ke perangkat.",
      );
    } catch (e: unknown) {
      setErrorMsg(
        e instanceof Error ? e.message : "Gagal mengirim remote push.",
      );
    } finally {
      setIsSendingRemote(false);
    }
  }

  const handleKembali = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/");
    }
  };

  const handleOpenInboxItem = (item: AppNotificationItem) => {
    void markAsRead(item.id);
    if (item.route) {
      resolveNotificationRoute({
        route: item.route,
        ...(item.params ?? {}),
      });
    }
  };

  const topPadding = isWeb ? 18 : Math.max(insets.top + 6, 16);

  return (
    <View style={styles.outerContainer}>
      <StatusBar style="dark" />
      <View style={styles.container}>
        <View style={[styles.header, { paddingTop: topPadding }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Kembali"
            onPress={handleKembali}
            style={({ pressed }) => [
              styles.headerIconBtn,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="arrow-back" size={22} color="#18181B" />
          </Pressable>

          <Text style={styles.headerTitle}>Notifikasi</Text>

          <View style={styles.headerSpacer} />
        </View>

        <View style={styles.tabWrap}>
          <Pressable
            onPress={() => setActiveTab("inbox")}
            style={[styles.tabBtn, activeTab === "inbox" && styles.tabBtnActive]}
          >
            <Text
              style={[
                styles.tabText,
                activeTab === "inbox" && styles.tabTextActive,
              ]}
            >
              Kotak Masuk ({inbox.length})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setActiveTab("push")}
            style={[styles.tabBtn, activeTab === "push" && styles.tabBtnActive]}
          >
            <Text
              style={[
                styles.tabText,
                activeTab === "push" && styles.tabTextActive,
              ]}
            >
              Push & Pengingat
            </Text>
          </Pressable>
        </View>

        {activeTab === "push" ? (
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            <View style={styles.listContent}>
              {!isAdmin && (
                <View style={styles.pushCard}>
                  <View style={styles.featureHeaderRow}>
                    <View style={styles.featureTitleGroup}>
                      <View style={styles.featureIconCircle}>
                        <Ionicons
                          name="alarm-outline"
                          size={18}
                          color="#18181B"
                        />
                      </View>
                      <View style={styles.featureTitleWrap}>
                        <Text style={styles.pushTitle}>
                          Jatuh Tempo & Pengembalian Alat
                        </Text>
                        <Text style={styles.pushSub}>
                          Pengingat otomatis H-1 dan saat batas sewa berakhir.
                        </Text>
                      </View>
                    </View>
                    <Switch
                      value={reminderPrefs.dueDateReminder}
                      onValueChange={(val) => {
                        updateReminderPref("dueDateReminder", val);
                        setFeedback(
                          val
                            ? "Pengingat jatuh tempo & pengembalian alat diaktifkan."
                            : "Pengingat jatuh tempo & pengembalian alat dimatikan.",
                        );
                      }}
                      trackColor={{ false: "#D4D4D8", true: "#18181B" }}
                      thumbColor="#FFFFFF"
                    />
                  </View>

                  {activeUserRentals.length === 0 ? (
                    <Text style={styles.mutedInfoText}>
                      Belum ada alat yang sedang aktif disewa saat ini.
                    </Text>
                  ) : (
                    <View style={styles.featureList}>
                      {activeUserRentals.map((order) => {
                        const dueMs = computeOrderDueDateMs(order);
                        const statusInfo = dueMs
                          ? formatDueCountdownLabel(dueMs)
                          : {
                              label: `${order.hari} hari sewa`,
                              isOverdue: false,
                              isDueSoon: false,
                            };
                        const dueDateText = dueMs
                          ? new Date(dueMs).toLocaleString("id-ID", {
                              day: "2-digit",
                              month: "short",
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : "-";
                        return (
                          <Pressable
                            key={order.id}
                            onPress={() => router.push("/pesanan")}
                            style={({ pressed }) => [
                              styles.miniOrderRow,
                              pressed && styles.pressed,
                            ]}
                          >
                            <View style={styles.miniOrderInfo}>
                              <Text
                                numberOfLines={1}
                                style={styles.miniOrderTitle}
                              >
                                {order.alatNama} ({order.jumlah} unit)
                              </Text>
                              <Text style={styles.miniOrderSub}>
                                Batas kembali: {dueDateText}
                              </Text>
                            </View>
                            <View
                              style={[
                                styles.miniBadge,
                                statusInfo.isOverdue
                                  ? styles.miniBadgeDanger
                                  : statusInfo.isDueSoon
                                    ? styles.miniBadgeWarn
                                    : styles.miniBadgeOk,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.miniBadgeText,
                                  statusInfo.isOverdue
                                    ? styles.miniBadgeTextDanger
                                    : statusInfo.isDueSoon
                                      ? styles.miniBadgeTextWarn
                                      : styles.miniBadgeTextOk,
                                ]}
                              >
                                {statusInfo.label}
                              </Text>
                            </View>
                          </Pressable>
                        );
                      })}
                    </View>
                  )}
                </View>
              )}

              {!isAdmin && (
                <View style={styles.pushCard}>
                  <View style={styles.featureHeaderRow}>
                    <View style={styles.featureTitleGroup}>
                      <View style={styles.featureIconCircle}>
                        <Ionicons
                          name="cube-outline"
                          size={18}
                          color="#18181B"
                        />
                      </View>
                      <View style={styles.featureTitleWrap}>
                        <Text style={styles.pushTitle}>
                          Pengingat Stok Telah Ready
                        </Text>
                        <Text style={styles.pushSub}>
                          Notifikasi saat alat yang habis stok tersedia kembali.
                        </Text>
                      </View>
                    </View>
                    <Switch
                      value={reminderPrefs.stockReadyReminder}
                      onValueChange={(val) => {
                        updateReminderPref("stockReadyReminder", val);
                        setFeedback(
                          val
                            ? "Pengingat stok telah ready diaktifkan."
                            : "Pengingat stok telah ready dimatikan.",
                        );
                      }}
                      trackColor={{ false: "#D4D4D8", true: "#18181B" }}
                      thumbColor="#FFFFFF"
                    />
                  </View>

                  {outOfStockAlat.length === 0 ? (
                    <Text style={styles.mutedInfoText}>
                      Semua alat di katalog saat ini tersedia (stok siap sewa).
                    </Text>
                  ) : (
                    <View style={styles.featureList}>
                      <Text style={styles.sectionSubLabel}>
                        Memantau {outOfStockAlat.length} alat yang sedang habis:
                      </Text>
                      {outOfStockAlat.slice(0, 3).map((item) => (
                        <Pressable
                          key={item.id}
                          onPress={() =>
                            router.push({
                              pathname: "/detail",
                              params: { id: String(item.id) },
                            })
                          }
                          style={({ pressed }) => [
                            styles.miniOrderRow,
                            pressed && styles.pressed,
                          ]}
                        >
                          <View style={styles.miniOrderInfo}>
                            <Text
                              numberOfLines={1}
                              style={styles.miniOrderTitle}
                            >
                              {item.nama}
                            </Text>
                            <Text style={styles.miniOrderSub}>
                              {item.kategori}
                              {isAlatLiked(item.id) ? " • Disukai" : ""}
                            </Text>
                          </View>
                          <View
                            style={[
                              styles.miniBadge,
                              isStockWatched(item.id)
                                ? styles.miniBadgeOk
                                : styles.miniBadgeDanger,
                            ]}
                          >
                            <Text
                              style={[
                                styles.miniBadgeText,
                                isStockWatched(item.id)
                                  ? styles.miniBadgeTextOk
                                  : styles.miniBadgeTextDanger,
                              ]}
                            >
                              {isStockWatched(item.id)
                                ? "Pengingat Aktif"
                                : "Stok Habis"}
                            </Text>
                          </View>
                        </Pressable>
                      ))}
                    </View>
                  )}
                </View>
              )}

              <View style={styles.pushCard}>
                <View style={styles.featureHeaderRow}>
                  <View style={styles.featureTitleGroup}>
                    <View style={styles.featureIconCircle}>
                      <Ionicons
                        name="hourglass-outline"
                        size={18}
                        color="#18181B"
                      />
                    </View>
                    <View style={styles.featureTitleWrap}>
                      <Text style={styles.pushTitle}>
                        {isAdmin
                          ? "Pengingat Produk Belum Disetujui"
                          : "Pengingat Persetujuan Admin"}
                      </Text>
                      <Text style={styles.pushSub}>
                        {isAdmin
                          ? "Ingatkan Admin bila ada sewa barang yang belum disetujui."
                          : "Pantau pengajuan sewa yang masih menunggu persetujuan Admin."}
                      </Text>
                    </View>
                  </View>
                  <Switch
                    value={reminderPrefs.pendingApprovalReminder}
                    onValueChange={(val) => {
                      updateReminderPref("pendingApprovalReminder", val);
                      setFeedback(
                        val
                          ? "Pengingat persetujuan pesanan diaktifkan."
                          : "Pengingat persetujuan pesanan dimatikan.",
                      );
                    }}
                    trackColor={{ false: "#D4D4D8", true: "#18181B" }}
                    thumbColor="#FFFFFF"
                  />
                </View>

                {pendingApprovalOrders.length === 0 ? (
                  <Text style={styles.mutedInfoText}>
                    {isAdmin
                      ? "Semua pengajuan sewa barang sudah diproses."
                      : "Tidak ada pengajuan sewa yang menunggu persetujuan Admin."}
                  </Text>
                ) : (
                  <View style={styles.featureList}>
                    {pendingApprovalOrders.slice(0, 3).map((order) => (
                      <View key={order.id} style={styles.miniOrderRow}>
                        <View style={styles.miniOrderInfo}>
                          <Text numberOfLines={1} style={styles.miniOrderTitle}>
                            {order.alatNama} ({order.jumlah} unit)
                          </Text>
                          <Text style={styles.miniOrderSub}>
                            {isAdmin
                              ? `Penyewa: ${order.penyewaNama}`
                              : `Diajukan: ${order.createdAt}`}
                          </Text>
                        </View>
                        <View style={[styles.miniBadge, styles.miniBadgeWarn]}>
                          <Text
                            style={[
                              styles.miniBadgeText,
                              styles.miniBadgeTextWarn,
                            ]}
                          >
                            Belum Disetujui
                          </Text>
                        </View>
                      </View>
                    ))}

                    <Pressable
                      onPress={() =>
                        router.push(
                          isAdmin ? "/admin?tab=pesanan" : "/pesanan",
                        )
                      }
                      style={({ pressed }) => [
                        styles.outlineBtn,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Ionicons
                        name="arrow-forward-circle-outline"
                        size={18}
                        color="#18181B"
                      />
                      <Text style={styles.outlineBtnText}>
                        {isAdmin
                          ? `Kelola ${pendingApprovalOrders.length} Pesanan Belum Disetujui`
                          : "Cek Status Pengajuan"}
                      </Text>
                    </Pressable>
                  </View>
                )}
              </View>

              <View style={styles.pushCard}>
                <View style={styles.featureHeaderRow}>
                  <View style={styles.featureTitleGroup}>
                    <View style={styles.featureIconCircle}>
                      <Ionicons
                        name="sparkles-outline"
                        size={18}
                        color="#18181B"
                      />
                    </View>
                    <View style={styles.featureTitleWrap}>
                      <Text style={styles.pushTitle}>
                        Pengingat Barang Terbaru
                      </Text>
                      <Text style={styles.pushSub}>
                        {isAdmin
                          ? "Daftar barang terbaru yang tampil di katalog user."
                          : "Beri tahu saat Admin menambahkan barang baru ke katalog."}
                      </Text>
                    </View>
                  </View>
                  {!isAdmin && (
                    <Switch
                      value={reminderPrefs.newProductReminder}
                      onValueChange={(val) => {
                        updateReminderPref("newProductReminder", val);
                        setFeedback(
                          val
                            ? "Pengingat barang terbaru diaktifkan."
                            : "Pengingat barang terbaru dimatikan.",
                        );
                      }}
                      trackColor={{ false: "#D4D4D8", true: "#18181B" }}
                      thumbColor="#FFFFFF"
                    />
                  )}
                </View>

                {newestAlatList.length === 0 ? (
                  <Text style={styles.mutedInfoText}>
                    Belum ada barang di katalog.
                  </Text>
                ) : (
                  <View style={styles.featureList}>
                    {newestAlatList.map((item) => (
                      <Pressable
                        key={item.id}
                        onPress={() =>
                          router.push({
                            pathname: "/detail",
                            params: { id: String(item.id) },
                          })
                        }
                        style={({ pressed }) => [
                          styles.newItemRow,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Image
                          source={{ uri: item.gambar }}
                          style={styles.newItemThumb}
                          contentFit="cover"
                        />
                        <View style={styles.miniOrderInfo}>
                          <Text
                            numberOfLines={1}
                            style={styles.miniOrderTitle}
                          >
                            {item.nama}
                          </Text>
                          <Text style={styles.miniOrderSub}>
                            {item.kategori} • Rp{" "}
                            {item.hargaSewa.toLocaleString("id-ID")}/hari
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.miniBadge,
                            item.stok > 0
                              ? styles.miniBadgeOk
                              : styles.miniBadgeDanger,
                          ]}
                        >
                          <Text
                            style={[
                              styles.miniBadgeText,
                              item.stok > 0
                                ? styles.miniBadgeTextOk
                                : styles.miniBadgeTextDanger,
                            ]}
                          >
                            {item.stok > 0
                              ? `Stok ${item.stok}`
                              : "Stok Habis"}
                          </Text>
                        </View>
                      </Pressable>
                    ))}
                  </View>
                )}
              </View>

              <View style={styles.pushCard}>
                <Text style={styles.pushTitle}>
                  Pengingat Harian & Uji Notifikasi
                </Text>
                <Text style={styles.pushSub}>
                  Menampilkan notifikasi di status bar HP.
                </Text>

                <Pressable
                  onPress={() => void handleSchedule5s()}
                  style={styles.primaryBtn}
                >
                  <Ionicons name="time-outline" size={18} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>
                    Notifikasi 5 Detik
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => void handleToggleDaily()}
                  style={styles.outlineBtn}
                >
                  <Ionicons
                    name={
                      isDailyOn
                        ? "notifications-off-outline"
                        : "notifications-outline"
                    }
                    size={18}
                    color="#18181B"
                  />
                  <Text style={styles.outlineBtnText}>
                    {isDailyOn
                      ? "Nonaktifkan Pengingat Harian 09.00"
                      : "Aktifkan Pengingat Harian 09.00"}
                  </Text>
                </Pressable>
              </View>

              <View style={styles.pushCard}>
                <Text style={styles.pushTitle}>Token & Remote Push</Text>
                <Text style={styles.pushSub}>
                  Status Izin: {permissionStatus ?? "Memeriksa..."}
                </Text>
                <Text selectable style={styles.tokenBox}>
                  {expoPushToken ?? "Belum tersedia"}
                </Text>
                {tokenError && <Text style={styles.warnText}>{tokenError}</Text>}

                <Pressable
                  disabled={isRegistering}
                  onPress={() => void registerPushToken()}
                  style={styles.outlineBtn}
                >
                  {isRegistering ? (
                    <ActivityIndicator size="small" color="#18181B" />
                  ) : (
                    <Text style={styles.outlineBtnText}>
                      Perbarui Push Token
                    </Text>
                  )}
                </Pressable>

                <Pressable
                  disabled={!expoPushToken || isSendingRemote}
                  onPress={() => void handleSendRemotePush()}
                  style={[
                    styles.primaryBtn,
                    (!expoPushToken || isSendingRemote) && styles.btnMuted,
                  ]}
                >
                  {isSendingRemote ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <Ionicons name="send-outline" size={17} color="#FFFFFF" />
                      <Text style={styles.primaryBtnText}>
                        Kirim Remote Push
                      </Text>
                    </>
                  )}
                </Pressable>
              </View>

              {(feedback || errorMsg) && (
                <View
                  style={[
                    styles.feedbackBox,
                    errorMsg ? styles.feedbackErr : styles.feedbackOk,
                  ]}
                >
                  <Text
                    style={
                      errorMsg ? styles.feedbackErrText : styles.feedbackOkText
                    }
                  >
                    {errorMsg ?? feedback}
                  </Text>
                </View>
              )}
            </View>
          </ScrollView>
        ) : inbox.length === 0 ? (
          <View style={styles.emptyWrapper}>
            <View style={styles.mailboxIllustration}>
              <View style={styles.mailboxFlagPole}>
                <View style={styles.mailboxFlagHead} />
              </View>
              <View style={styles.mailboxBody}>
                <View style={styles.mailboxFront}>
                  <Ionicons name="checkmark" size={20} color="#FFFFFF" />
                </View>
                <View style={styles.mailboxSide} />
              </View>
              <View style={styles.mailboxPost} />
            </View>

            <Text style={styles.emptyTitle}>Belum ada notifikasi</Text>
            <Text style={styles.emptySubtitle}>
              Notifikasi akan muncul di sini setelah kamu menyukai atau berhasil
              menyewa alat.
            </Text>
          </View>
        ) : (
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            <View style={styles.listContent}>
              <View style={styles.listTopBar}>
                <Text style={styles.listTopCount}>
                  {unreadCount > 0
                    ? `${unreadCount} belum dibaca`
                    : `${inbox.length} notifikasi`}
                </Text>

                <View style={styles.listTopActions}>
                  {unreadCount > 0 && (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => void markAllAsRead()}
                      style={styles.topLinkBtn}
                    >
                      <Text style={styles.topLinkText}>Tandai Dibaca</Text>
                    </Pressable>
                  )}
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => void clearInbox()}
                    style={styles.topClearBtn}
                  >
                    <Text style={styles.topClearText}>Hapus Semua</Text>
                  </Pressable>
                </View>
              </View>

              <View style={styles.inboxList}>
                {inbox.map((item) => {
                  const iconName: keyof typeof Ionicons.glyphMap =
                    item.type === "like"
                      ? "heart"
                      : item.type === "rent"
                        ? "checkmark-circle"
                        : "notifications";
                  const iconColor =
                    item.type === "rent" ? "#16A34A" : "#18181B";
                  const iconBg = item.type === "rent" ? "#ECFDF5" : "#F4F4F5";

                  return (
                    <Pressable
                      key={item.id}
                      accessibilityRole="button"
                      onPress={() => handleOpenInboxItem(item)}
                      style={({ pressed }) => [
                        styles.inboxItem,
                        !item.read && styles.inboxItemUnread,
                        pressed && styles.pressed,
                      ]}
                    >
                      <View
                        style={[
                          styles.inboxIconCircle,
                          { backgroundColor: iconBg },
                        ]}
                      >
                        <Ionicons
                          name={iconName}
                          size={19}
                          color={iconColor}
                        />
                      </View>

                      <View style={styles.inboxItemBody}>
                        <View style={styles.inboxItemTop}>
                          <Text
                            numberOfLines={1}
                            style={styles.inboxItemTitle}
                          >
                            {item.title}
                          </Text>
                          <Text style={styles.inboxItemTime}>
                            {item.createdAt}
                          </Text>
                        </View>
                        <Text style={styles.inboxItemText}>{item.body}</Text>
                      </View>

                      {!item.read && <View style={styles.unreadDot} />}
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </ScrollView>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outerContainer: {
    flex: 1,
    backgroundColor: "#F8F8FA",
    alignItems: "center",
  },
  container: {
    flex: 1,
    width: "100%",
    maxWidth: isWeb ? 1600 : 900,
    backgroundColor: "#F8F8FA",
  },
  header: {
    paddingHorizontal: isWeb ? 32 : 16,
    paddingBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  headerSpacer: {
    width: 40,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#18181B",
  },
  pressed: {
    opacity: 0.75,
  },
  emptyWrapper: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
    paddingBottom: 60,
  },
  mailboxIllustration: {
    alignItems: "center",
    marginBottom: 24,
  },
  mailboxFlagPole: {
    width: 5,
    height: 20,
    backgroundColor: "#18181B",
    alignSelf: "center",
    marginBottom: -2,
    zIndex: 2,
    position: "relative",
  },
  mailboxFlagHead: {
    position: "absolute",
    top: 1,
    left: 4,
    width: 16,
    height: 11,
    borderRadius: 3,
    backgroundColor: "#18181B",
  },
  mailboxBody: {
    flexDirection: "row",
    alignItems: "stretch",
    borderRadius: 18,
    overflow: "hidden",
    boxShadow: "0px 10px 24px rgba(24, 24, 27, 0.14)",
    elevation: 4,
  },
  mailboxFront: {
    width: 44,
    height: 46,
    backgroundColor: "#18181B",
    alignItems: "center",
    justifyContent: "center",
    borderTopLeftRadius: 18,
  },
  mailboxSide: {
    width: 46,
    height: 46,
    backgroundColor: "#3F3F46",
    borderTopRightRadius: 16,
  },
  mailboxPost: {
    width: 12,
    height: 16,
    backgroundColor: "#27272A",
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
  },
  emptyTitle: {
    fontSize: 21,
    fontWeight: "800",
    color: "#18181B",
    textAlign: "center",
    marginBottom: 8,
    letterSpacing: -0.3,
  },
  emptySubtitle: {
    fontSize: 13.5,
    lineHeight: 20,
    color: "#71717A",
    textAlign: "center",
    maxWidth: 290,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  listContent: {
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
    paddingHorizontal: isWeb ? 32 : 16,
    paddingTop: 10,
  },
  listTopBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
    gap: 10,
    flexWrap: "wrap",
  },
  listTopCount: {
    fontSize: 13,
    fontWeight: "700",
    color: "#71717A",
  },
  listTopActions: {
    flexDirection: "row",
    gap: 8,
  },
  topLinkBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#18181B",
  },
  topLinkText: {
    color: "#FFFFFF",
    fontSize: 11.5,
    fontWeight: "700",
  },
  topClearBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E4E4E7",
  },
  topClearText: {
    color: "#DC2626",
    fontSize: 11.5,
    fontWeight: "700",
  },
  inboxList: {
    gap: 10,
  },
  inboxItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.05)",
    boxShadow: "0px 4px 14px rgba(24, 24, 27, 0.04)",
    elevation: 1,
  },
  inboxItemUnread: {
    borderColor: "#18181B",
  },
  inboxIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  inboxItemBody: {
    flex: 1,
    minWidth: 0,
  },
  inboxItemTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  inboxItemTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#18181B",
    flex: 1,
  },
  inboxItemTime: {
    fontSize: 11,
    color: "#71717A",
  },
  inboxItemText: {
    fontSize: 12.5,
    color: "#52525B",
    marginTop: 2,
    lineHeight: 18,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
    backgroundColor: "#18181B",
  },
  tabWrap: {
    flexDirection: "row",
    marginHorizontal: isWeb ? 32 : 16,
    marginBottom: 12,
    padding: 4,
    borderRadius: 12,
    backgroundColor: "#E4E4E7",
    gap: 6,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 9,
    alignItems: "center",
  },
  tabBtnActive: {
    backgroundColor: "#FFFFFF",
  },
  tabText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#52525B",
  },
  tabTextActive: {
    color: "#18181B",
    fontWeight: "700",
  },
  pushCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.08)",
    gap: 10,
    marginBottom: 14,
  },
  featureHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  featureTitleGroup: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minWidth: 0,
  },
  featureIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 999,
    backgroundColor: "#F4F4F5",
    alignItems: "center",
    justifyContent: "center",
  },
  featureTitleWrap: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  mutedInfoText: {
    fontSize: 12.5,
    color: "#71717A",
    backgroundColor: "#F9FAFB",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  sectionSubLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#52525B",
  },
  featureList: {
    gap: 8,
  },
  miniOrderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    backgroundColor: "#F9FAFB",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "#F1F5F9",
  },
  newItemRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#F9FAFB",
    borderRadius: 12,
    padding: 8,
    borderWidth: 1,
    borderColor: "#F1F5F9",
  },
  newItemThumb: {
    width: 42,
    height: 42,
    borderRadius: 10,
    backgroundColor: "#E4E4E7",
  },
  miniOrderInfo: {
    flex: 1,
    minWidth: 0,
  },
  miniOrderTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#18181B",
  },
  miniOrderSub: {
    fontSize: 11.5,
    color: "#71717A",
    marginTop: 2,
  },
  miniBadge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  miniBadgeOk: {
    backgroundColor: "#ECFDF5",
  },
  miniBadgeWarn: {
    backgroundColor: "#FEF3C7",
  },
  miniBadgeDanger: {
    backgroundColor: "#FEE2E2",
  },
  miniBadgeText: {
    fontSize: 11,
    fontWeight: "700",
  },
  miniBadgeTextOk: {
    color: "#15803D",
  },
  miniBadgeTextWarn: {
    color: "#B45309",
  },
  miniBadgeTextDanger: {
    color: "#B91C1C",
  },
  pushTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#18181B",
  },
  pushSub: {
    fontSize: 12.5,
    color: "#52525B",
    lineHeight: 18,
  },
  tokenBox: {
    fontSize: 12,
    color: "#18181B",
    backgroundColor: "#F4F4F5",
    padding: 10,
    borderRadius: 10,
  },
  warnText: {
    fontSize: 12,
    color: "#B45309",
    lineHeight: 17,
  },
  primaryBtn: {
    height: 44,
    borderRadius: 12,
    backgroundColor: "#18181B",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  primaryBtnText: {
    color: "#FFFFFF",
    fontSize: 13.5,
    fontWeight: "700",
  },
  outlineBtn: {
    height: 44,
    borderRadius: 12,
    backgroundColor: "#F4F4F5",
    borderWidth: 1,
    borderColor: "#D4D4D8",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  outlineBtnText: {
    color: "#18181B",
    fontSize: 13,
    fontWeight: "700",
  },
  btnMuted: {
    opacity: 0.5,
  },
  feedbackBox: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  feedbackOk: {
    backgroundColor: "#ECFDF5",
    borderColor: "#6EE7B7",
  },
  feedbackErr: {
    backgroundColor: "#FEF2F2",
    borderColor: "#FCA5A5",
  },
  feedbackOkText: {
    fontSize: 12.5,
    color: "#065F46",
    fontWeight: "600",
  },
  feedbackErrText: {
    fontSize: 12.5,
    color: "#B91C1C",
    fontWeight: "600",
  },
});
