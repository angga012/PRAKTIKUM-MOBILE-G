import { useState } from "react";
import {
  Image,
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
import { router, useLocalSearchParams } from "expo-router";

import { useAlat } from "../contexts/AlatContext";
import { useAuth } from "../contexts/AuthContexts";
import { useFavorites } from "../contexts/FavoritesContext";
import { useNotifications } from "../contexts/NotificationContext";
import { useSewa } from "../contexts/SewaContext";
import { pickImageFile } from "../lib/imagePicker";

const isWeb = Platform.OS === "web";

export default function DetailScreen() {
  const { id } = useLocalSearchParams();
  const { alatList, updateAlat } = useAlat();
  const { session } = useAuth();
  const { isAlatLiked, toggleAlatLike } = useFavorites();
  const { pushInAppNotification } = useNotifications();
  const { createPesanan, qrisImage } = useSewa();

  const alat = alatList.find((item) => item.id === Number(id));

  const [modalVisible, setModalVisible] = useState(false);
  const [jumlahText, setJumlahText] = useState("1");
  const [hariText, setHariText] = useState("1");
  const [buktiBayar, setBuktiBayar] = useState("");
  const [buktiName, setBuktiName] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleKembali = () => {
    router.replace("/");
  };

  if (!alat) {
    return (
      <View style={styles.outerContainer}>
        <View style={styles.container}>
          <Text style={styles.error}>Data alat tidak ditemukan.</Text>
        </View>
      </View>
    );
  }

  const jumlahNum = Math.max(0, Number(jumlahText) || 0);
  const hariNum = Math.max(0, Number(hariText) || 0);
  const totalHarga = alat.hargaSewa * jumlahNum * hariNum;

  const penyewaNama =
    (typeof session?.user.user_metadata?.name === "string" &&
      session.user.user_metadata.name.trim()) ||
    session?.user.email?.split("@")[0] ||
    "Pengguna";
  const penyewaEmail = session?.user.email ?? "-";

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

      await updateAlat(alat.id, {
        nama: alat.nama,
        kategori: alat.kategori,
        hargaSewa: alat.hargaSewa,
        stok: alat.stok - qty,
        deskripsi: alat.deskripsi,
        gambar: alat.gambar,
      });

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

  return (
    <View style={styles.outerContainer}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Pressable style={styles.backButton} onPress={handleKembali}>
            <Ionicons name="arrow-back" size={23} color="#172033" />
          </Pressable>

          <Text style={styles.headerTitle}>Detail Alat</Text>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              isAlatLiked(alat.id)
                ? `Hapus ${alat.nama} dari disukai`
                : `Sukai ${alat.nama}`
            }
            onPress={() => void toggleAlatLike(alat.id)}
            style={styles.likeHeaderButton}
          >
            <Ionicons
              name={isAlatLiked(alat.id) ? "heart" : "heart-outline"}
              size={22}
              color="#7B6EF6"
            />
          </Pressable>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          <View style={styles.detailLayout}>
            <View style={styles.hero}>
              <Image
                source={{ uri: alat.gambar }}
                style={styles.gambar}
                resizeMode="contain"
              />

              <Text style={styles.title}>{alat.nama}</Text>

              <View style={styles.categoryBox}>
                <Text style={styles.category}>{alat.kategori}</Text>
              </View>
            </View>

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

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Informasi Alat</Text>

              <View style={styles.infoItem}>
                <View style={styles.infoIcon}>
                  <Ionicons name="cash-outline" size={20} color="#18181B" />
                </View>

                <View>
                  <Text style={styles.label}>Harga Sewa</Text>

                  <Text style={styles.price}>
                    Rp {alat.hargaSewa.toLocaleString("id-ID")}
                    <Text style={styles.perHari}> / hari</Text>
                  </Text>
                </View>
              </View>

              <View style={styles.divider} />

              <View style={styles.infoItem}>
                <View style={styles.infoIcon}>
                  <Ionicons name="cube-outline" size={20} color="#18181B" />
                </View>

                <View>
                  <Text style={styles.label}>Stok Tersedia</Text>

                  <Text style={styles.value}>{alat.stok} unit</Text>
                </View>
              </View>

              <View style={styles.divider} />

              <Text style={styles.label}>Deskripsi</Text>

              <Text style={styles.description}>{alat.deskripsi}</Text>

              <Pressable
                accessibilityRole="button"
                disabled={alat.stok <= 0}
                onPress={openRentModal}
                style={[
                  styles.button,
                  alat.stok <= 0 && styles.buttonDisabled,
                ]}
              >
                <Text style={styles.buttonText}>
                  {alat.stok > 0 ? "Sewa Sekarang" : "Stok Habis"}
                </Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>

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
                      resizeMode="contain"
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
                  style={[styles.button, isSubmitting && styles.buttonDisabled]}
                >
                  <Text style={styles.buttonText}>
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
    backgroundColor: isWeb ? "#F1F5F9" : "#FFFFFF",
    alignItems: "center",
  },
  container: {
    flex: 1,
    width: "100%",
    maxWidth: isWeb ? 1500 : 900,
    backgroundColor: "#FFFFFF",
    overflow: "hidden",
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
  likeHeaderButton: {
    width: 42,
    height: 42,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  scrollContent: {
    width: "100%",
    paddingHorizontal: isWeb ? 40 : 16,
    paddingTop: isWeb ? 30 : 18,
    paddingBottom: 40,
  },
  detailLayout: {
    width: "100%",
    maxWidth: 1000,
    alignSelf: "center",
  },
  hero: {
    backgroundColor: "#18181B",
    borderRadius: 20,
    padding: isWeb ? 25 : 14,
    alignItems: "center",
    marginBottom: 18,
  },
  gambar: {
    width: "100%",
    height: isWeb ? 330 : 220,
    borderRadius: 16,
    marginBottom: 15,
    backgroundColor: "#F1F5F9",
  },
  title: {
    fontSize: isWeb ? 28 : 22,
    fontWeight: "bold",
    color: "#FFFFFF",
    textAlign: "center",
  },
  categoryBox: {
    backgroundColor: "#27272A",
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 5,
    marginTop: 7,
  },
  category: {
    fontSize: 11,
    color: "#E4E4E7",
  },
  successBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#6EE7B7",
    borderRadius: 14,
    padding: 14,
    marginBottom: 16,
  },
  successBannerText: {
    flex: 1,
    color: "#065F46",
    fontSize: 13,
    fontWeight: "600",
    lineHeight: 19,
  },
  card: {
    backgroundColor: "#F8FAFC",
    borderRadius: 18,
    padding: isWeb ? 25 : 18,
    borderWidth: 1,
    borderColor: "#CBD5E1",
  },
  cardTitle: {
    fontSize: isWeb ? 22 : 18,
    fontWeight: "bold",
    color: "#172033",
    marginBottom: 18,
  },
  infoItem: {
    flexDirection: "row",
    alignItems: "center",
  },
  infoIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 11,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  label: {
    fontSize: 11,
    color: "#64748B",
    marginBottom: 4,
  },
  price: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#18181B",
  },
  perHari: {
    fontSize: 11,
    fontWeight: "normal",
    color: "#64748B",
  },
  value: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#172033",
  },
  divider: {
    height: 1,
    backgroundColor: "#E2E8F0",
    marginVertical: 15,
  },
  description: {
    fontSize: 14,
    lineHeight: 21,
    color: "#475569",
  },
  button: {
    height: 48,
    backgroundColor: "#18181B",
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 20,
    paddingHorizontal: 14,
  },
  buttonDisabled: {
    opacity: 0.55,
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "bold",
  },
  error: {
    fontSize: 16,
    color: "#475569",
    textAlign: "center",
    marginTop: 50,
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
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: "#CBD5E1",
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
    color: "#172033",
  },
  modalItemTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#172033",
  },
  modalItemSub: {
    fontSize: 12,
    color: "#64748B",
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
    color: "#172033",
  },
  totalBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: "#F4F4F5",
    borderWidth: 1,
    borderColor: "#D4D4D8",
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
});
