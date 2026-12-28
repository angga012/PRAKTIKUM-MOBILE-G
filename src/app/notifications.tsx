import Ionicons from "@expo/vector-icons/Ionicons";
import type * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { useNotifications } from "@/contexts/NotificationContext";
import {
  cancelAllScheduledNotifications,
  DAILY_ID,
  getScheduledNotificationsAsync,
  scheduleLocalNotification,
  sendImmediateLocalNotification,
  sendRemotePushTestNotification,
  toggleDailyReminder
} from "@/lib/notifications";

const isWeb = Platform.OS === "web";

type RoutePreset = {
  label: string;
  data: Record<string, unknown>;
};

const ROUTE_PRESETS: RoutePreset[] = [
  { label: "Detail Alat", data: { route: "/detail", id: "1" } },
  { label: "Profil", data: { route: "/profil" } },
  { label: "Beranda", data: { route: "/" } },
];

export default function NotificationsScreen() {
  const {
    expoPushToken,
    permissionStatus,
    isRegistering,
    tokenError,
    lastNotification,
    lastResponseData,
    registerPushToken,
  } = useNotifications();

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSendingRemote, setIsSendingRemote] = useState(false);
  const [selectedPresetIndex, setSelectedPresetIndex] = useState(0);
  const [customTitle, setCustomTitle] = useState("");
  const [customBody, setCustomBody] = useState("",
  );
  const [manualPushToken, setManualPushToken] = useState("");
  const [lastTicketId, setLastTicketId] = useState<string | null>(null);
  const [scheduledItems, setScheduledItems] = useState<
    Notifications.NotificationRequest[]
  >([]);

  const selectedPreset = ROUTE_PRESETS[selectedPresetIndex];
  const effectivePushToken = manualPushToken.trim() || expoPushToken || "";
  const isDailyOn = scheduledItems.some(i => i.identifier === DAILY_ID);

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

  return (
    <View style={styles.outerContainer}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Pressable style={styles.backButton} onPress={handleKembali}>
            <Ionicons name="arrow-back" size={23} color="#172033" />
          </Pressable>
          <Text style={styles.headerTitle}>Pemberitahuan & Push</Text>
          <View style={styles.headerSpace} />
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          <View style={styles.content}>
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
                <Text style={styles.buttonText}>
                  Kirim Notifikasi
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                onPress={() => void handleScheduleLocal(5)}
                style={({ pressed }) => [
                  styles.secondaryButton,
                  pressed && styles.buttonMuted,
                ]}
              >
                <Ionicons name="time-outline" size={18} color="#2563EB" />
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
                <Ionicons name="close-circle-outline" size={18} color="#DC2626" />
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
                    <Ionicons name="sync-outline" size={15} color="#2563EB" />
                    <Text style={styles.refreshLinkText}>Muat Ulang</Text>
                  </Pressable>
                </View>

                {scheduledItems.length === 0 ? (
                  <Text style={styles.emptyScheduledText}>
                    Tidak ada notifikasi.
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
              <Text style={styles.cardTitle}>
                Pengujian Push Jarak Jauh
              </Text>
              <Text style={styles.description}>
                Kirim push notification melalui Expo Push API.
              </Text>

              <Text style={styles.inputLabel}>
                Token Tujuan
              </Text>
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
              <Text style={styles.cardTitle}>
                Penerima Pemberitahuan & Perutean
              </Text>
              <View style={styles.infoRow}>
                <Text style={styles.label}>
                  Notifikasi Terakhir Diterima
                </Text>
                <Text style={styles.value}>
                  {lastNotification
                    ? `${lastNotification.request.content.title ?? "-"}: ${lastNotification.request.content.body ?? "-"}`
                    : "Belum ada notifikasi diterima"}
                </Text>
                {lastNotification && (
                  <Text style={styles.codeText}>
                    Data:{" "}
                    {JSON.stringify(lastNotification.request.content.data ?? {})}
                  </Text>
                )}
              </View>

              <View style={[styles.infoRow, { borderBottomWidth: 0 }]}>
                <Text style={styles.label}>
                  Respon Ketukan Terakhir
                </Text>
                <Text style={styles.codeText}>
                  {lastResponseData
                    ? JSON.stringify(lastResponseData)
                    : "Belum ada notifikasi"}
                </Text>
              </View>
            </View>

            <Pressable
              onPress={() => void toggleDailyReminder(!isDailyOn).then(refreshScheduled)}
              style={styles.primaryButton}
            >
              <Text style={styles.buttonText}>
                {isDailyOn ? "OFF" : "NO"}
              </Text>

            </Pressable>

          </View>
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outerContainer: {
    flex: 1,
    backgroundColor: isWeb ? "#F1F5F9" : "#FFFFFF",
    alignItems: "center",
  },
  container: {
    flex: 1,
    width: "100%",
    maxWidth: isWeb ? 1600 : 900,
    backgroundColor: "#FFFFFF",
  },
  header: {
    height: 68,
    width: "100%",
    paddingHorizontal: isWeb ? 40 : 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#CBD5E1",
  },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: "#F8FAFC",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#CBD5E1",
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#172033",
  },
  headerSpace: {
    width: 42,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  content: {
    width: "100%",
    maxWidth: 900,
    alignSelf: "center",
    paddingHorizontal: isWeb ? 40 : 16,
    paddingTop: 20,
    gap: 16,
  },
  card: {
    backgroundColor: "#F8FAFC",
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: "#CBD5E1",
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#172033",
    marginBottom: 8,
  },
  description: {
    fontSize: 12,
    color: "#64748B",
    lineHeight: 18,
    marginBottom: 10,
  },
  infoRow: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  label: {
    fontSize: 11,
    color: "#64748B",
    marginBottom: 4,
  },
  value: {
    fontSize: 14,
    fontWeight: "600",
    color: "#172033",
  },
  tokenText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#1E40AF",
    backgroundColor: "#EFF6FF",
    padding: 10,
    borderRadius: 8,
  },
  codeText: {
    marginTop: 4,
    fontSize: 12,
    color: "#334155",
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
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
  },
  presetChipActive: {
    borderColor: "#2563EB",
    backgroundColor: "#EFF6FF",
  },
  presetChipText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#475569",
  },
  presetChipTextActive: {
    color: "#2563EB",
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#334155",
    marginBottom: 4,
    marginTop: 6,
  },
  input: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: "#172033",
    marginBottom: 6,
  },
  scheduledBox: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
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
    color: "#172033",
  },
  refreshLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  refreshLinkText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#2563EB",
  },
  emptyScheduledText: {
    fontSize: 12,
    color: "#64748B",
  },
  scheduledItem: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 10,
    padding: 10,
    marginTop: 6,
  },
  scheduledItemTitle: {
    fontSize: 13,
    fontWeight: "600",
    color: "#172033",
  },
  primaryButton: {
    minHeight: 44,
    marginTop: 12,
    borderRadius: 10,
    backgroundColor: "#2563EB",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 14,
  },
  secondaryButton: {
    minHeight: 44,
    marginTop: 10,
    borderRadius: 10,
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#2563EB",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 14,
  },
  dangerOutlineButton: {
    minHeight: 44,
    marginTop: 10,
    borderRadius: 10,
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
    color: "#2563EB",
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
