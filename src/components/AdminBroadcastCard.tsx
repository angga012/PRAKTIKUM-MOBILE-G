import Ionicons from "@expo/vector-icons/Ionicons";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { useAlat } from "@/contexts/AlatContext";
import { useAuth } from "@/contexts/AuthContexts";
import { useNotifications } from "@/contexts/NotificationContext";

type BroadcastRouteTarget = "home" | "pesanan" | "detail";

const BROADCAST_TEMPLATES: Array<{
  key: string;
  label: string;
  title: string;
  body: string;
  target: BroadcastRouteTarget;
}> = [
  {
    key: "promo",
    label: "Promo Sewa",
    title: "Promo Sewa Akhir Pekan",
    body: "Nikmati harga spesial sewa alat pilihan akhir pekan ini. Cek katalog sekarang sebelum kehabisan!",
    target: "home",
  },
  {
    key: "baru",
    label: "Barang Baru",
    title: "Barang Baru Telah Hadir",
    body: "Admin baru saja menambahkan peralatan baru ke katalog. Yuk lihat detail dan ajukan sewa sekarang.",
    target: "home",
  },
  {
    key: "stok",
    label: "Stok Ready",
    title: "Stok Alat Sudah Ready",
    body: "Beberapa peralatan yang sempat habis stok kini tersedia kembali. Segera sewa sekarang!",
    target: "home",
  },
  {
    key: "jam",
    label: "Jam Operasional",
    title: "Info Layanan & Pengambilan Alat",
    body: "Layanan pengambilan dan pengembalian alat buka sesuai jadwal hari ini. Chat Admin bila ada pertanyaan.",
    target: "pesanan",
  },
];

type AdminBroadcastCardProps = {
  /** Sembunyikan header kartu saat ditampilkan di dalam accordion Profil. */
  embedded?: boolean;
  onSuccessFeedback?: (message: string) => void;
};

/**
 * Form khusus Admin untuk mengirim pengumuman / promo ke Kotak Masuk & Push Notification seluruh user.
 */
export default function AdminBroadcastCard({
  embedded = false,
  onSuccessFeedback,
}: AdminBroadcastCardProps) {
  const { isAdmin } = useAuth();
  const { alatList, refreshAlat } = useAlat();
  const { getBroadcastTargetSummary, sendBroadcastAnnouncement } =
    useNotifications();

  const [broadcastTitle, setBroadcastTitle] = useState("");
  const [broadcastBody, setBroadcastBody] = useState("");
  const [broadcastTarget, setBroadcastTarget] =
    useState<BroadcastRouteTarget>("home");
  const [broadcastToolId, setBroadcastToolId] = useState<number | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSendingBroadcast, setIsSendingBroadcast] = useState(false);
  const [localFeedback, setLocalFeedback] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const loadBroadcastData = useCallback(async () => {
    if (!isAdmin) return;
    setIsRefreshing(true);
    try {
      await Promise.all([refreshAlat(true), getBroadcastTargetSummary()]);
    } finally {
      setIsRefreshing(false);
    }
  }, [getBroadcastTargetSummary, isAdmin, refreshAlat]);

  useEffect(() => {
    void refreshAlat();
  }, [refreshAlat]);

  useEffect(() => {
    if (broadcastTarget !== "detail") return;
    if (alatList.length === 0) {
      if (broadcastToolId !== null) setBroadcastToolId(null);
      return;
    }
    const stillExists = alatList.some((item) => item.id === broadcastToolId);
    if (!stillExists) {
      setBroadcastToolId(alatList[0].id);
    }
  }, [alatList, broadcastTarget, broadcastToolId]);

  if (!isAdmin) return null;

  async function handleSendBroadcast() {
    if (isSendingBroadcast) return;
    const cleanTitle = broadcastTitle.trim();
    const cleanBody = broadcastBody.trim();
    if (!cleanTitle || !cleanBody) {
      setLocalError("Judul dan isi pengumuman wajib diisi.");
      setLocalFeedback(null);
      return;
    }
    if (broadcastTarget === "detail" && alatList.length === 0) {
      setLocalError("Belum ada barang di katalog untuk ditautkan.");
      setLocalFeedback(null);
      return;
    }

    setLocalFeedback(null);
    setLocalError(null);
    setIsSendingBroadcast(true);
    try {
      const selectedTool =
        broadcastTarget === "detail"
          ? alatList.find((item) => item.id === broadcastToolId) ?? alatList[0]
          : undefined;
      const route =
        broadcastTarget === "pesanan"
          ? "/pesanan"
          : broadcastTarget === "detail" && selectedTool
            ? "/detail"
            : "/";
      const params =
        broadcastTarget === "detail" && selectedTool
          ? { id: String(selectedTool.id) }
          : undefined;

      const res = await sendBroadcastAnnouncement({
        title: cleanTitle,
        body: cleanBody,
        route,
        params,
      });

      const msg =
        res.totalUsers === 0
          ? "Belum ada akun user lain yang terdaftar untuk dikirimi pengumuman."
          : res.pushedDevices > 0
            ? `Pengumuman berhasil dikirim ke Kotak Masuk ${res.inboxDelivered} user dan ${res.pushedDevices} perangkat push aktif.`
            : res.pushError
              ? `Pengumuman tersimpan di Kotak Masuk ${res.inboxDelivered} user, namun push ke perangkat gagal (${res.pushError}).`
              : `Pengumuman tersimpan di Kotak Masuk ${res.inboxDelivered} user (belum ada perangkat user dengan push token aktif).`;

      setLocalFeedback(msg);
      onSuccessFeedback?.(msg);
      setBroadcastTitle("");
      setBroadcastBody("");
    } catch (e: unknown) {
      setLocalError(
        e instanceof Error ? e.message : "Gagal mengirim pengumuman.",
      );
    } finally {
      setIsSendingBroadcast(false);
    }
  }

  return (
    <View style={embedded ? styles.embeddedWrap : styles.card}>
      {embedded ? (
        <View style={styles.embeddedHeaderRow}>
          <Text style={styles.subtitle}>
            Kirim pengumuman atau promo ke Kotak Masuk & Push Notification
            seluruh user.
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Muat ulang data pengumuman"
            disabled={isRefreshing}
            onPress={() => void loadBroadcastData()}
            style={({ pressed }) => [
              styles.refreshMiniBtn,
              pressed && styles.pressed,
            ]}
          >
            {isRefreshing ? (
              <ActivityIndicator size="small" color="#18181B" />
            ) : (
              <Ionicons name="refresh" size={15} color="#18181B" />
            )}
          </Pressable>
        </View>
      ) : (
        <View style={styles.headerRow}>
          <View style={styles.titleGroup}>
            <View style={styles.iconCircle}>
              <Ionicons name="megaphone-outline" size={18} color="#18181B" />
            </View>
            <View style={styles.titleWrap}>
              <Text style={styles.title}>Kirim Pengumuman / Promo</Text>
              <Text style={styles.subtitle}>
                Broadcast ke Kotak Masuk & Push Notification HP seluruh user.
              </Text>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Muat ulang data pengumuman"
            disabled={isRefreshing}
            onPress={() => void loadBroadcastData()}
            style={({ pressed }) => [
              styles.refreshMiniBtn,
              pressed && styles.pressed,
            ]}
          >
            {isRefreshing ? (
              <ActivityIndicator size="small" color="#18181B" />
            ) : (
              <Ionicons name="refresh" size={15} color="#18181B" />
            )}
          </Pressable>
        </View>
      )}

      <Text style={[styles.fieldLabel, styles.firstFieldLabel]}>
        Template Cepat
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.templateRow}
      >
        {BROADCAST_TEMPLATES.map((tpl) => (
          <Pressable
            key={tpl.key}
            onPress={() => {
              setBroadcastTitle(tpl.title);
              setBroadcastBody(tpl.body);
              setBroadcastTarget(tpl.target);
              setLocalError(null);
              setLocalFeedback(null);
            }}
            style={({ pressed }) => [
              styles.templateChip,
              pressed && styles.pressed,
            ]}
          >
            {tpl.key === "promo" && (
              <Ionicons name="pencil-outline" size={14} color="#18181B" />
            )}
            <Text style={styles.templateChipText}>{tpl.label}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <Text style={styles.fieldLabel}>Judul Pengumuman</Text>
      <TextInput
        value={broadcastTitle}
        onChangeText={(text) => {
          setBroadcastTitle(text);
          if (localError) setLocalError(null);
          if (localFeedback) setLocalFeedback(null);
        }}
        maxLength={100}
        placeholder="Contoh: Promo Sewa Akhir Pekan"
        placeholderTextColor="#9CA3AF"
        style={styles.input}
      />

      <Text style={styles.fieldLabel}>Isi Pesan</Text>
      <TextInput
        value={broadcastBody}
        onChangeText={(text) => {
          setBroadcastBody(text);
          if (localError) setLocalError(null);
          if (localFeedback) setLocalFeedback(null);
        }}
        maxLength={500}
        placeholder="Tulis pengumuman atau promo untuk semua penyewa..."
        placeholderTextColor="#9CA3AF"
        multiline
        style={[styles.input, styles.textArea]}
      />

      <Text style={styles.fieldLabel}>Tujuan Saat Notifikasi Diketuk</Text>
      <View style={styles.targetOptionRow}>
        {(
          [
            { key: "home", label: "Beranda" },
            { key: "pesanan", label: "Riwayat Sewa" },
            { key: "detail", label: "Detail Barang" },
          ] as const
        ).map((opt) => {
          const active = broadcastTarget === opt.key;
          return (
            <Pressable
              key={opt.key}
              onPress={() => {
                setBroadcastTarget(opt.key);
                if (localError) setLocalError(null);
              }}
              style={[styles.targetPill, active && styles.targetPillActive]}
            >
              <Text
                style={[
                  styles.targetPillText,
                  active && styles.targetPillTextActive,
                ]}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {broadcastTarget === "detail" &&
        (alatList.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.templateRow}
          >
            {alatList.map((item) => {
              const selected =
                (broadcastToolId ?? alatList[0]?.id) === item.id;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => setBroadcastToolId(item.id)}
                  style={[
                    styles.targetPill,
                    selected && styles.targetPillActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.targetPillText,
                      selected && styles.targetPillTextActive,
                    ]}
                  >
                    {item.nama}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : (
          <Text style={styles.warnText}>
            Belum ada barang di katalog untuk ditautkan.
          </Text>
        ))}

      {localError && <Text style={styles.errorText}>{localError}</Text>}
      {localFeedback && <Text style={styles.successText}>{localFeedback}</Text>}

      <Pressable
        disabled={
          !broadcastTitle.trim() ||
          !broadcastBody.trim() ||
          (broadcastTarget === "detail" && alatList.length === 0) ||
          isSendingBroadcast
        }
        onPress={() => void handleSendBroadcast()}
        style={({ pressed }) => [
          styles.primaryBtn,
          (!broadcastTitle.trim() ||
            !broadcastBody.trim() ||
            (broadcastTarget === "detail" && alatList.length === 0) ||
            isSendingBroadcast) &&
            styles.btnMuted,
          pressed && styles.pressed,
        ]}
      >
        {isSendingBroadcast ? (
          <ActivityIndicator size="small" color="#FFFFFF" />
        ) : (
          <>
            <Ionicons name="megaphone-outline" size={17} color="#FFFFFF" />
            <Text style={styles.primaryBtnText}>Kirim Pengumuman ke User</Text>
          </>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.08)",
    gap: 10,
    marginBottom: 14,
  },
  embeddedWrap: {
    gap: 10,
    paddingTop: 14,
  },
  embeddedHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  titleGroup: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minWidth: 0,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 999,
    backgroundColor: "#F4F4F5",
    alignItems: "center",
    justifyContent: "center",
  },
  titleWrap: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    fontSize: 15,
    fontWeight: "700",
    color: "#18181B",
  },
  subtitle: {
    flex: 1,
    fontSize: 12.5,
    color: "#52525B",
    lineHeight: 18,
  },
  refreshMiniBtn: {
    width: 32,
    height: 32,
    borderRadius: 999,
    backgroundColor: "#F4F4F5",
    alignItems: "center",
    justifyContent: "center",
  },
  fieldLabel: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#18181B",
    marginTop: 4,
  },
  firstFieldLabel: {
    marginTop: 14,
  },
  templateRow: {
    gap: 8,
    paddingVertical: 2,
  },
  templateChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#E4E4E7",
  },
  templateChipText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#18181B",
  },
  input: {
    backgroundColor: "#F9FAFB",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#ECEEF2",
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 13.5,
    color: "#18181B",
  },
  textArea: {
    minHeight: 100,
    textAlignVertical: "top",
  },
  targetOptionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  targetPill: {
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#E4E4E7",
  },
  targetPillActive: {
    backgroundColor: "#18181B",
    borderColor: "#18181B",
  },
  targetPillText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#3F3F46",
  },
  targetPillTextActive: {
    color: "#FFFFFF",
    fontWeight: "700",
  },
  primaryBtn: {
    height: 48,
    borderRadius: 999,
    backgroundColor: "#18181B",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 10,
  },
  primaryBtnText: {
    color: "#FFFFFF",
    fontSize: 13.5,
    fontWeight: "700",
  },
  btnMuted: {
    opacity: 0.5,
  },
  pressed: {
    opacity: 0.78,
  },
  errorText: {
    fontSize: 12.5,
    color: "#B91C1C",
    fontWeight: "600",
  },
  warnText: {
    fontSize: 12,
    color: "#B45309",
    fontWeight: "600",
  },
  successText: {
    fontSize: 12.5,
    color: "#15803D",
    fontWeight: "600",
  },
});
