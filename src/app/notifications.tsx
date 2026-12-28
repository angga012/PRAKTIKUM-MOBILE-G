import Ionicons from "@expo/vector-icons/Ionicons";
import type * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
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

import {
  useNotifications,
  type AppNotificationItem,
} from "@/contexts/NotificationContext";
import {
  cancelAllScheduledNotifications,
  DAILY_ID,
  getScheduledNotificationsAsync,
  resolveNotificationRoute,
  scheduleLocalNotification,
  sendImmediateLocalNotification,
  sendRemotePushTestNotification,
  toggleDailyReminder,
} from "@/lib/notifications";

const isWeb = Platform.OS === "web";

type RoutePreset = {
  label: string;
  data: Record<string, unknown>;
};

const ROUTE_PRESETS: RoutePreset[] = [
  { label: "Detail Alat", data: { route: "/detail", id: "1" } },
  { label: "Disukai", data: { route: "/disukai" } },
  { label: "Sewa", data: { route: "/pesanan" } },
  { label: "Profil", data: { route: "/profil" } },
  { label: "Beranda", data: { route: "/" } },
];

export default function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const {
    expoPushToken,
    permissionStatus,
    isRegistering,
    tokenError,
    lastNotification,
    lastResponseData,
    inbox,
    unreadCount,
    registerPushToken,
    markAsRead,
    markAllAsRead,
    clearInbox,
  } = useNotifications();

  const [settingsVisible, setSettingsVisible] = useState(false);
  const [showTooltip, setShowTooltip] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSendingRemote, setIsSendingRemote] = useState(false);
  const [selectedPresetIndex, setSelectedPresetIndex] = useState(0);
  const [customTitle, setCustomTitle] = useState("");
  const [customBody, setCustomBody] = useState("");
  const [manualPushToken, setManualPushToken] = useState("");
  const [lastTicketId, setLastTicketId] = useState<string | null>(null);
  const [scheduledItems, setScheduledItems] = useState<
    Notifications.NotificationRequest[]
  >([]);

  const selectedPreset = ROUTE_PRESETS[selectedPresetIndex];
  const effectivePushToken = manualPushToken.trim() || expoPushToken || "";
  const isDailyOn = scheduledItems.some((i) => i.identifier === DAILY_ID);

  const refreshScheduled = useCallback(async () => {
    try {
      const items = await getScheduledNotificationsAsync();
      setScheduledItems(items);
    } catch {
      setScheduledItems([]);
    }
  }, []);

  useEffect(() => {
    void refreshScheduled();
  }, [refreshScheduled]);

  const handleKembali = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/");
    }
  };

  const handleOpenSettings = () => {
    setShowTooltip(false);
    setSettingsVisible(true);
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

  async function handleSendImmediateLocal() {
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      await sendImmediateLocalNotification({
        title: customTitle.trim() || "Notifikasi Lokal",
        body:
          customBody.trim() ||
          "Ini adalah pemberitahuan lokal langsung dari aplikasi.",
        data: selectedPreset.data,
      });
      setStatusMessage(
        `Notifikasi lokal dikirim (target rute: ${selectedPreset.label}).`,
      );
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Gagal mengirim notifikasi lokal.",
      );
    }
  }

  async function handleScheduleLocal(seconds: number) {
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      await scheduleLocalNotification(
        {
          title: `Notifikasi Terjadwal (${seconds} detik)`,
          body:
            customBody.trim() ||
            `Jadwal pengingat sewa alat. Ketuk untuk menuju ${selectedPreset.label}.`,
          data: selectedPreset.data,
        },
        seconds,
      );
      await refreshScheduled();
      setStatusMessage(
        `Notifikasi dijadwalkan untuk ${seconds} detik ke depan (target: ${selectedPreset.label}).`,
      );
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Gagal menjadwalkan notifikasi.",
      );
    }
  }

  async function handleCancelScheduled() {
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      await cancelAllScheduledNotifications();
      await refreshScheduled();
      setStatusMessage("Semua notifikasi terjadwal telah dibatalkan.");
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Gagal membatalkan notifikasi terjadwal.",
      );
    }
  }

  async function handleSendRemotePush() {
    if (!effectivePushToken || isSendingRemote) return;
    setStatusMessage(null);
    setErrorMessage(null);
    setLastTicketId(null);
    setIsSendingRemote(true);

    try {
      const result = await sendRemotePushTestNotification({
        expoPushToken: effectivePushToken,
        title: customTitle.trim() || "Uji Push Jarak Jauh",
        body:
          customBody.trim() ||
          `Push dari Expo Push API -> buka ${selectedPreset.label}`,
        data: selectedPreset.data,
      });
      setLastTicketId(result.id);
      setStatusMessage(
        result.id
          ? `Remote push diterima Expo Push API (Ticket ID: ${result.id}).`
          : "Remote push diterima Expo Push API.",
      );
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Gagal mengirim uji remote push.",
      );
    } finally {
      setIsSendingRemote(false);
    }
  }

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

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Pengaturan notifikasi"
            onPress={handleOpenSettings}
            style={({ pressed }) => [
              styles.headerIconBtn,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="settings-outline" size={22} color="#18181B" />
          </Pressable>
        </View>

        {showTooltip && (
          <View style={styles.tooltipAnchorWrap}>
            <View style={styles.tooltipCaret} />
            <Pressable
              accessibilityRole="button"
              onPress={handleOpenSettings}
              style={styles.tooltipBox}
            >
              <Text style={styles.tooltipText}>
                Atur preferensi notifikasimu!
              </Text>
            </Pressable>
          </View>
        )}

        {inbox.length === 0 ? (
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

            <View style={styles.emptyHintWrap}>
              <Text style={styles.emptyHintLabel}>
                Ingin uji atau atur notifikasi?
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={handleOpenSettings}
              >
                <Text style={styles.emptyHintLink}>
                  Buka pengaturan & riwayat push.
                </Text>
              </Pressable>
            </View>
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
                  const iconBg =
                    item.type === "rent" ? "#ECFDF5" : "#F4F4F5";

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

      <Modal
        visible={settingsVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setSettingsVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Pengaturan & Push</Text>
              <Pressable onPress={() => setSettingsVisible(false)}>
                <Ionicons name="close" size={24} color="#52525B" />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Pendaftaran Token Push</Text>
                <View style={styles.infoRow}>
                  <Text style={styles.label}>Status Izin</Text>
                  <Text style={styles.value}>
                    {permissionStatus ?? "Memeriksa..."}
                  </Text>
                </View>

                <View style={styles.infoRow}>
                  <Text style={styles.label}>Expo Push Token</Text>
                  <Text selectable style={styles.tokenText}>
                    {expoPushToken ?? "Belum tersedia"}
                  </Text>
                </View>

                {tokenError && (
                  <Text style={styles.warningText}>{tokenError}</Text>
                )}

                <Pressable
                  accessibilityRole="button"
                  disabled={isRegistering}
                  onPress={() => void registerPushToken()}
                  style={({ pressed }) => [
                    styles.primaryButton,
                    (pressed || isRegistering) && styles.buttonMuted,
                  ]}
                >
                  {isRegistering ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <>
                      <Ionicons
                        name="refresh-outline"
                        size={18}
                        color="#FFFFFF"
                      />
                      <Text style={styles.buttonText}>
                        Daftar / Perbarui Token Push
                      </Text>
                    </>
                  )}
                </Pressable>
              </View>

              <View style={styles.card}>
                <Text style={styles.cardTitle}>
                  Pemberitahuan Lokal & Terjadwal
                </Text>
                <Text style={styles.description}>
                  Pilih rute tujuan saat notifikasi diketuk
                </Text>

                <View style={styles.presetRow}>
                  {ROUTE_PRESETS.map((preset, index) => {
                    const isActive = index === selectedPresetIndex;
                    return (
                      <Pressable
                        key={preset.label}
                        onPress={() => setSelectedPresetIndex(index)}
                        style={[
                          styles.presetChip,
                          isActive && styles.presetChipActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.presetChipText,
                            isActive && styles.presetChipTextActive,
                          ]}
                        >
                          {preset.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={styles.inputLabel}>Judul Notifikasi</Text>
                <TextInput
                  value={customTitle}
                  onChangeText={setCustomTitle}
                  placeholder="Judul notifikasi"
                  style={styles.input}
                />

                <Text style={styles.inputLabel}>Isi Pesan</Text>
                <TextInput
                  value={customBody}
                  onChangeText={setCustomBody}
                  placeholder="Isi pesan notifikasi"
                  style={styles.input}
                />

                <Pressable
                  accessibilityRole="button"
                  onPress={() => void handleSendImmediateLocal()}
                  style={({ pressed }) => [
                    styles.primaryButton,
                    pressed && styles.buttonMuted,
                  ]}
                >
                  <Ionicons
                    name="notifications-outline"
                    size={18}
                    color="#FFFFFF"
                  />
                  <Text style={styles.buttonText}>Kirim Notifikasi</Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => void handleScheduleLocal(5)}
                  style={({ pressed }) => [
                    styles.secondaryButton,
                    pressed && styles.buttonMuted,
                  ]}
                >
                  <Ionicons name="time-outline" size={18} color="#18181B" />
                  <Text style={styles.secondaryButtonText}>
                    Notifikasi 5 Detik
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => void handleCancelScheduled()}
                  style={({ pressed }) => [
                    styles.dangerOutlineButton,
                    pressed && styles.buttonMuted,
                  ]}
                >
                  <Ionicons
                    name="close-circle-outline"
                    size={18}
                    color="#DC2626"
                  />
                  <Text style={styles.dangerOutlineText}>
                    Batal Semua Jadwal
                  </Text>
                </Pressable>

                <View style={styles.scheduledBox}>
                  <View style={styles.scheduledHeader}>
                    <Text style={styles.scheduledTitle}>
                      Jadwal Aktif ({scheduledItems.length})
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => void refreshScheduled()}
                      style={styles.refreshLink}
                    >
                      <Ionicons
                        name="sync-outline"
                        size={15}
                        color="#18181B"
                      />
                      <Text style={styles.refreshLinkText}>Muat Ulang</Text>
                    </Pressable>
                  </View>

                  {scheduledItems.length === 0 ? (
                    <Text style={styles.emptyScheduledText}>
                      Tidak ada notifikasi terjadwal.
                    </Text>
                  ) : (
                    scheduledItems.map((item) => (
                      <View key={item.identifier} style={styles.scheduledItem}>
                        <Text style={styles.scheduledItemTitle}>
                          {item.content.title ?? "Tanpa Judul"}
                        </Text>
                        <Text style={styles.codeText}>
                          ID: {item.identifier}
                        </Text>
                      </View>
                    ))
                  )}
                </View>
              </View>

              <View style={styles.card}>
                <Text style={styles.cardTitle}>Pengujian Push Jarak Jauh</Text>
                <Text style={styles.description}>
                  Kirim push notification melalui Expo Push API.
                </Text>

                <Text style={styles.inputLabel}>Token Tujuan</Text>
                <TextInput
                  value={manualPushToken}
                  onChangeText={setManualPushToken}
                  placeholder={
                    expoPushToken ?? "ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]"
                  }
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={styles.input}
                />

                {lastTicketId && (
                  <Text selectable style={styles.codeText}>
                    Ticket ID terakhir: {lastTicketId}
                  </Text>
                )}

                <Pressable
                  accessibilityRole="button"
                  disabled={!effectivePushToken || isSendingRemote}
                  onPress={() => void handleSendRemotePush()}
                  style={({ pressed }) => [
                    styles.primaryButton,
                    (!effectivePushToken || isSendingRemote || pressed) &&
                      styles.buttonMuted,
                  ]}
                >
                  {isSendingRemote ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <>
                      <Ionicons name="send-outline" size={18} color="#FFFFFF" />
                      <Text style={styles.buttonText}>
                        Kirim Uji Remote Push
                      </Text>
                    </>
                  )}
                </Pressable>
              </View>

              {(statusMessage || errorMessage) && (
                <View
                  style={[
                    styles.feedbackCard,
                    errorMessage ? styles.feedbackError : styles.feedbackSuccess,
                  ]}
                >
                  <Text
                    style={
                      errorMessage
                        ? styles.feedbackErrorText
                        : styles.feedbackSuccessText
                    }
                  >
                    {errorMessage ?? statusMessage}
                  </Text>
                </View>
              )}

              <View style={styles.card}>
                <Text style={styles.cardTitle}>Riwayat Push Sistem</Text>
                <View style={styles.infoRow}>
                  <Text style={styles.label}>Notifikasi Terakhir Diterima</Text>
                  <Text style={styles.value}>
                    {lastNotification
                      ? `${lastNotification.request.content.title ?? "-"}: ${lastNotification.request.content.body ?? "-"}`
                      : "Belum ada notifikasi diterima"}
                  </Text>
                  {lastNotification && (
                    <Text style={styles.codeText}>
                      Data:{" "}
                      {JSON.stringify(
                        lastNotification.request.content.data ?? {},
                      )}
                    </Text>
                  )}
                </View>

                <View style={[styles.infoRow, { borderBottomWidth: 0 }]}>
                  <Text style={styles.label}>Respon Ketukan Terakhir</Text>
                  <Text style={styles.codeText}>
                    {lastResponseData
                      ? JSON.stringify(lastResponseData)
                      : "Belum ada notifikasi"}
                  </Text>
                </View>
              </View>

              <Pressable
                onPress={() =>
                  void toggleDailyReminder(!isDailyOn).then(refreshScheduled)
                }
                style={styles.primaryButton}
              >
                <Text style={styles.buttonText}>
                  {isDailyOn
                    ? "Nonaktifkan Pengingat Harian"
                    : "Aktifkan Pengingat Harian"}
                </Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>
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
  headerTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#18181B",
  },
  pressed: {
    opacity: 0.75,
  },
  tooltipAnchorWrap: {
    alignSelf: "flex-end",
    marginRight: isWeb ? 36 : 20,
    marginTop: -2,
    alignItems: "flex-end",
    zIndex: 10,
  },
  tooltipCaret: {
    width: 0,
    height: 0,
    marginRight: 11,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderBottomWidth: 7,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderBottomColor: "#18181B",
  },
  tooltipBox: {
    backgroundColor: "#18181B",
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    boxShadow: "0px 8px 20px rgba(24, 24, 27, 0.16)",
    elevation: 4,
  },
  tooltipText: {
    color: "#FFFFFF",
    fontSize: 12.5,
    fontWeight: "600",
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
    backgroundColor: "#F04426",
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
  emptyHintWrap: {
    marginTop: 22,
    alignItems: "center",
    gap: 3,
  },
  emptyHintLabel: {
    fontSize: 12.5,
    color: "#71717A",
  },
  emptyHintLink: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#18181B",
    textDecorationLine: "underline",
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
    backgroundColor: "#F04426",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(24, 24, 27, 0.45)",
    justifyContent: "flex-end",
  },
  modalCard: {
    width: "100%",
    maxWidth: 640,
    maxHeight: "88%",
    alignSelf: "center",
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    gap: 12,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#18181B",
  },
  card: {
    backgroundColor: "#F8FAFC",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E4E4E7",
    marginBottom: 14,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#18181B",
    marginBottom: 8,
  },
  description: {
    fontSize: 12,
    color: "#71717A",
    lineHeight: 18,
    marginBottom: 10,
  },
  infoRow: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#E4E4E7",
  },
  label: {
    fontSize: 11,
    color: "#71717A",
    marginBottom: 4,
  },
  value: {
    fontSize: 14,
    fontWeight: "600",
    color: "#18181B",
  },
  tokenText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#18181B",
    backgroundColor: "#F4F4F5",
    padding: 10,
    borderRadius: 8,
  },
  codeText: {
    marginTop: 4,
    fontSize: 12,
    color: "#3F3F46",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  warningText: {
    marginTop: 10,
    fontSize: 12,
    color: "#B45309",
    lineHeight: 18,
  },
  presetRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 12,
  },
  presetChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#D4D4D8",
    backgroundColor: "#FFFFFF",
  },
  presetChipActive: {
    borderColor: "#18181B",
    backgroundColor: "#F4F4F5",
  },
  presetChipText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#52525B",
  },
  presetChipTextActive: {
    color: "#18181B",
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#3F3F46",
    marginBottom: 4,
    marginTop: 6,
  },
  input: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#D4D4D8",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: "#18181B",
    marginBottom: 6,
  },
  scheduledBox: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#E4E4E7",
  },
  scheduledHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  scheduledTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#18181B",
  },
  refreshLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  refreshLinkText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#18181B",
  },
  emptyScheduledText: {
    fontSize: 12,
    color: "#71717A",
  },
  scheduledItem: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E4E4E7",
    borderRadius: 10,
    padding: 10,
    marginTop: 6,
  },
  scheduledItemTitle: {
    fontSize: 13,
    fontWeight: "600",
    color: "#18181B",
  },
  primaryButton: {
    minHeight: 44,
    marginTop: 10,
    borderRadius: 999,
    backgroundColor: "#18181B",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 14,
  },
  secondaryButton: {
    minHeight: 44,
    marginTop: 10,
    borderRadius: 999,
    backgroundColor: "#F4F4F5",
    borderWidth: 1,
    borderColor: "#18181B",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 14,
  },
  dangerOutlineButton: {
    minHeight: 44,
    marginTop: 10,
    borderRadius: 999,
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FCA5A5",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 14,
  },
  buttonMuted: {
    opacity: 0.65,
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  secondaryButtonText: {
    color: "#18181B",
    fontSize: 14,
    fontWeight: "700",
  },
  dangerOutlineText: {
    color: "#DC2626",
    fontSize: 14,
    fontWeight: "700",
  },
  feedbackCard: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 14,
  },
  feedbackSuccess: {
    backgroundColor: "#ECFDF5",
    borderColor: "#6EE7B7",
  },
  feedbackError: {
    backgroundColor: "#FEF2F2",
    borderColor: "#FCA5A5",
  },
  feedbackSuccessText: {
    color: "#065F46",
    fontSize: 13,
    fontWeight: "600",
  },
  feedbackErrorText: {
    color: "#B91C1C",
    fontSize: 13,
    fontWeight: "600",
  },
});
