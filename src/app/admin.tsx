import Ionicons from "@expo/vector-icons/Ionicons";
import { Image } from "expo-image";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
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
import { useAlat } from "@/contexts/AlatContext";
import { useAuth } from "@/contexts/AuthContexts";
import {
  useSewa,
  type PesananSewa,
  type StatusSewa,
} from "@/contexts/SewaContext";
import { pickImageFile } from "@/lib/imagePicker";
import { useResponsive } from "@/hooks/use-responsive";
import type { Alat } from "@/Types/alat";

const isWeb = Platform.OS === "web";

function formatRibuan(value: string): string {
  const digits = value.replace(/[^0-9]/g, "").replace(/^0+(?=\d)/, "");
  if (!digits) return "";
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}
const KATEGORI_LIST = [
  "Semua",
  "Peralatan Listrik",
  "Peralatan Kerja",
  "Peralatan Masak",
];
const ORDER_STATUS_FILTERS: ("Semua" | StatusSewa)[] = [
  "Semua",
  "Menunggu Verifikasi",
  "Disewa",
  "Selesai",
  "Ditolak",
];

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
  return { bg: "#FEF3C7", text: "#92400E" };
}

export default function AdminScreen() {
  const insets = useSafeAreaInsets();
  const { paddingX, getTopPadding, getBottomPadding } = useResponsive();
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const { isAdmin } = useAuth();
  const {
    alatList,
    refreshAlat,
    adjustAlatStockLocal,
    addAlat,
    updateAlat,
    deleteAlat,
    resetAlat,
  } = useAlat();
  const {
    qrisImage,
    setQrisImage,
    pesananList,
    refreshSewa,
    updateStatusPesanan,
    deletePesanan,
  } = useSewa();

  useFocusEffect(
    useCallback(() => {
      void refreshAlat();
      void refreshSewa();
    }, [refreshAlat, refreshSewa]),
  );

  const [activeTab, setActiveTab] = useState<"katalog" | "posting" | "pesanan">(
    tab === "posting" ? "posting" : tab === "pesanan" ? "pesanan" : "katalog",
  );

  useEffect(() => {
    if (tab === "posting" || tab === "katalog" || tab === "pesanan") {
      setActiveTab(tab);
    }
  }, [tab]);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedKategori, setSelectedKategori] = useState("Semua");
  const [selectedOrderFilter, setSelectedOrderFilter] = useState<
    "Semua" | StatusSewa
  >("Semua");
  const [modalVisible, setModalVisible] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [confirmDeleteOrderId, setConfirmDeleteOrderId] = useState<
    number | null
  >(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [updatingOrderId, setUpdatingOrderId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // State form Posting Barang
  const [postNama, setPostNama] = useState("");
  const [postKategori, setPostKategori] = useState("Peralatan Listrik");
  const [postHargaSewa, setPostHargaSewa] = useState("");
  const [postStokText, setPostStokText] = useState("1");
  const [postDeskripsi, setPostDeskripsi] = useState("");
  const [postGambar, setPostGambar] = useState("");
  const [postGambarName, setPostGambarName] = useState("");
  const [postError, setPostError] = useState<string | null>(null);
  const [isPosting, setIsPosting] = useState(false);

  // State modal Edit Alat
  const [nama, setNama] = useState("");
  const [kategori, setKategori] = useState("Peralatan Listrik");
  const [hargaSewa, setHargaSewa] = useState("");
  const [stok, setStok] = useState("");
  const [deskripsi, setDeskripsi] = useState("");
  const [gambar, setGambar] = useState("");
  const [gambarName, setGambarName] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => {
      setFeedback(null);
    }, 3200);
    return () => clearTimeout(timer);
  }, [feedback]);

  const categories = useMemo(() => {
    const extra = alatList
      .map((item) => item.kategori.trim())
      .filter((cat) => cat.length > 0 && !KATEGORI_LIST.includes(cat));
    return [...KATEGORI_LIST, ...Array.from(new Set(extra))];
  }, [alatList]);

  const filteredAlat = useMemo(
    () =>
      alatList.filter((item) => {
        const matchCategory =
          selectedKategori === "Semua" || item.kategori === selectedKategori;
        const q = searchQuery.trim().toLowerCase();
        const matchSearch =
          !q ||
          item.nama.toLowerCase().includes(q) ||
          item.kategori.toLowerCase().includes(q);
        return matchCategory && matchSearch;
      }),
    [alatList, searchQuery, selectedKategori],
  );

  const pendingOrdersCount = useMemo(
    () =>
      pesananList.filter((order) => order.status === "Menunggu Verifikasi")
        .length,
    [pesananList],
  );

  const filteredOrders = useMemo(() => {
    if (selectedOrderFilter === "Semua") return pesananList;
    return pesananList.filter((o) => o.status === selectedOrderFilter);
  }, [pesananList, selectedOrderFilter]);

  if (!isAdmin) {
    return (
      <View style={styles.deniedContainer}>
        <StatusBar style="dark" />
        <View style={styles.deniedIconCircle}>
          <Ionicons name="lock-closed-outline" size={34} color="#DC2626" />
        </View>
        <Text style={styles.deniedTitle}>Akses Ditolak</Text>
        <Text style={styles.deniedSubtitle}>
          Halaman ini hanya dapat diakses oleh akun Admin.
        </Text>
        <Pressable
          onPress={() => router.replace("/")}
          style={({ pressed }) => [
            styles.primaryPillBtn,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.primaryPillBtnText}>Kembali ke Beranda</Text>
        </Pressable>
      </View>
    );
  }

  function openEditModal(item: Alat) {
    setEditingId(item.id);
    setNama(item.nama);
    setKategori(item.kategori);
    setHargaSewa(formatRibuan(String(item.hargaSewa)));
    setStok(String(item.stok));
    setDeskripsi(item.deskripsi);
    setGambar(item.gambar);
    setGambarName(item.gambar ? "Gambar tersimpan" : "");
    setFormError(null);
    setModalVisible(true);
  }

  async function handlePickPostImage() {
    try {
      const picked = await pickImageFile();
      if (!picked) return;
      setPostGambarName(picked.name);
      setPostGambar(picked.uri);
      setPostError(null);
    } catch {
      setPostError("Gagal memilih file gambar.");
    }
  }

  function resetPostForm() {
    setPostNama("");
    setPostKategori("Peralatan Listrik");
    setPostHargaSewa("");
    setPostStokText("1");
    setPostDeskripsi("");
    setPostGambar("");
    setPostGambarName("");
    setPostError(null);
  }

  const parsedPostStok = Number(postStokText);

  async function handlePostBarang() {
    if (isPosting) return;
    setPostError(null);

    const cleanNama = postNama.trim();
    const cleanKategori = postKategori.trim();
    const parsedHarga = Number(postHargaSewa.replace(/[^0-9]/g, ""));
    const parsedStok = Number(postStokText.replace(/[^0-9]/g, ""));
    const cleanDeskripsi =
      postDeskripsi.trim() || "Alat berkualitas dan siap disewa.";
    const cleanGambar = postGambar.trim();

    if (!cleanNama) {
      setPostError("Nama barang wajib diisi.");
      return;
    }
    if (!cleanKategori) {
      setPostError("Kategori barang wajib diisi.");
      return;
    }
    if (!Number.isFinite(parsedHarga) || parsedHarga <= 0) {
      setPostError("Harga sewa per hari harus lebih dari 0.");
      return;
    }
    if (!Number.isInteger(parsedStok) || parsedStok < 1) {
      setPostError("Stok barang minimal 1 unit untuk diposting.");
      return;
    }
    if (!cleanGambar) {
      setPostError("Silakan pilih foto barang atau masukkan URL gambar.");
      return;
    }

    setIsPosting(true);
    try {
      await addAlat({
        nama: cleanNama,
        kategori: cleanKategori,
        hargaSewa: parsedHarga,
        stok: parsedStok,
        deskripsi: cleanDeskripsi,
        gambar: cleanGambar,
      });

      resetPostForm();
      setActiveTab("katalog");
      setFeedback(`Barang "${cleanNama}" berhasil diposting ke katalog!`);
    } catch (error: unknown) {
      setPostError(
        error instanceof Error ? error.message : "Gagal memposting barang.",
      );
    } finally {
      setIsPosting(false);
    }
  }

  async function handlePickImage() {
    try {
      const picked = await pickImageFile();
      if (!picked) return;
      setGambarName(picked.name);
      setGambar(picked.uri);
    } catch {
      setFormError("Gagal memilih file gambar.");
    }
  }

  async function handlePickQris() {
    try {
      const picked = await pickImageFile();
      if (!picked) return;
      await setQrisImage(picked.uri);
      setFeedback("Foto QRIS pembayaran berhasil diperbarui.");
    } catch (error: unknown) {
      setFeedback(
        error instanceof Error ? error.message : "Gagal memperbarui foto QRIS.",
      );
    }
  }

  async function handleOrderStatus(order: PesananSewa, nextStatus: StatusSewa) {
    if (updatingOrderId !== null) return;
    setUpdatingOrderId(order.id);
    try {
      await updateStatusPesanan(order.id, nextStatus);
      if (
        order.alatId !== null &&
        (order.status === "Menunggu Verifikasi" || order.status === "Disewa") &&
        (nextStatus === "Ditolak" || nextStatus === "Selesai")
      ) {
        adjustAlatStockLocal(order.alatId, order.jumlah);
      }
      setFeedback(`Pesanan ${order.alatNama} diubah menjadi "${nextStatus}".`);
    } catch (error: unknown) {
      setFeedback(
        error instanceof Error
          ? error.message
          : "Gagal memperbarui status pesanan.",
      );
    } finally {
      setUpdatingOrderId(null);
    }
  }

  async function performDeleteOrder(order: PesananSewa) {
    if (updatingOrderId !== null) return;
    setUpdatingOrderId(order.id);
    try {
      await deletePesanan(order.id);
      if (
        order.alatId !== null &&
        (order.status === "Menunggu Verifikasi" || order.status === "Disewa")
      ) {
        adjustAlatStockLocal(order.alatId, order.jumlah);
      }
      setConfirmDeleteOrderId(null);
      setFeedback(`Pesanan ${order.alatNama} telah dihapus.`);
    } catch (error: unknown) {
      setFeedback(
        error instanceof Error ? error.message : "Gagal menghapus pesanan.",
      );
    } finally {
      setUpdatingOrderId(null);
    }
  }

  function requestDeleteOrder(order: PesananSewa) {
    if (isWeb) {
      setConfirmDeleteOrderId(order.id);
      return;
    }

    Alert.alert(
      "Hapus Pesanan",
      `Yakin ingin menghapus pesanan "${order.alatNama}" dari ${order.penyewaNama}?`,
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Hapus",
          style: "destructive",
          onPress: () => {
            void performDeleteOrder(order);
          },
        },
      ],
    );
  }

  async function handleSave() {
    const cleanNama = nama.trim();
    const cleanKategori = kategori.trim() || "Peralatan Kerja";
    const parsedHarga = Number(hargaSewa.replace(/[^0-9]/g, ""));
    const parsedStok = Number(stok);
    const cleanDeskripsi = deskripsi.trim() || "Tidak ada deskripsi.";
    const cleanGambar = gambar.trim();

    if (!cleanNama) {
      setFormError("Nama alat wajib diisi.");
      return;
    }
    if (!Number.isFinite(parsedHarga) || parsedHarga <= 0) {
      setFormError("Harga sewa harus berupa angka lebih dari 0.");
      return;
    }
    if (!Number.isInteger(parsedStok) || parsedStok < 0) {
      setFormError("Stok harus berupa angka bulat minimal 0.");
      return;
    }
    if (!cleanGambar) {
      setFormError("Gambar alat wajib diunggah.");
      return;
    }

    const payload = {
      nama: cleanNama,
      kategori: cleanKategori,
      hargaSewa: parsedHarga,
      stok: parsedStok,
      deskripsi: cleanDeskripsi,
      gambar: cleanGambar,
    };

    try {
      if (editingId !== null) {
        await updateAlat(editingId, payload);
        setFeedback(`Data "${cleanNama}" berhasil diperbarui.`);
      } else {
        await addAlat(payload);
        setFeedback(`Alat baru "${cleanNama}" berhasil ditambahkan.`);
      }

      setModalVisible(false);
    } catch (error: unknown) {
      setFormError(
        error instanceof Error ? error.message : "Gagal menyimpan data alat.",
      );
    }
  }

  function requestDelete(item: Alat) {
    if (isWeb) {
      setConfirmDeleteId(item.id);
      return;
    }

    Alert.alert(
      "Hapus Alat",
      `Yakin ingin menghapus "${item.nama}" dari katalog?`,
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Hapus",
          style: "destructive",
          onPress: () => {
            void deleteAlat(item.id).then(() =>
              setFeedback(`Alat "${item.nama}" telah dihapus.`),
            );
          },
        },
      ],
    );
  }

  async function handleReset() {
    if (isWeb && !confirmReset) {
      setConfirmReset(true);
      return;
    }

    if (!isWeb) {
      Alert.alert(
        "Kosongkan Katalog",
        "Yakin ingin menghapus semua alat dari katalog?",
        [
          { text: "Batal", style: "cancel" },
          {
            text: "Kosongkan",
            style: "destructive",
            onPress: () => {
              void performReset();
            },
          },
        ],
      );
      return;
    }

    await performReset();
  }

  async function performReset() {
    try {
      await resetAlat();
      setConfirmDeleteId(null);
      setConfirmReset(false);
      setFeedback("Semua data alat berhasil dikosongkan.");
    } catch (error: unknown) {
      setFeedback(
        error instanceof Error
          ? error.message
          : "Gagal mengosongkan data alat.",
      );
    }
  }

  const isKonfirmasiView = activeTab === "pesanan";
  const headerTopPadding = getTopPadding(insets.top, 18, 16);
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
            { paddingTop: headerTopPadding, paddingHorizontal: paddingX },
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
            <Ionicons name="arrow-back" size={20} color="#111827" />
          </Pressable>

          <Text style={styles.headerBarTitle}>
            {isKonfirmasiView
              ? "Konfirmasi Pesanan"
              : activeTab === "katalog"
                ? "Kelola Katalog"
                : "Posting Barang"}
          </Text>

          <View style={styles.headerSpacer} />
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingTop: 12, paddingBottom: bottomPadding },
          ]}
        >
          <View pointerEvents="none" style={styles.topBackdrop} />

          <View style={[styles.content, { paddingHorizontal: paddingX }]}>
            {feedback && (
              <View style={styles.feedbackBox}>
                <Ionicons
                  name="checkmark-circle-outline"
                  size={18}
                  color="#065F46"
                />
                <Text style={styles.feedbackText}>{feedback}</Text>
                <Pressable onPress={() => setFeedback(null)}>
                  <Ionicons name="close" size={18} color="#065F46" />
                </Pressable>
              </View>
            )}

            {activeTab === "posting" ? (
              <View style={styles.surfaceCard}>
                <View style={styles.cardHeaderRow}>
                  <View style={styles.cardIconCircle}>
                    <Ionicons
                      name="pricetag-outline"
                      size={20}
                      color="#18181B"
                    />
                  </View>
                  <View style={styles.cardHeaderText}>
                    <Text style={styles.cardTitle}>
                      Posting Barang untuk Disewa
                    </Text>
                    <Text style={styles.cardSub}>
                      Barang yang diposting langsung tampil di Beranda pengguna.
                    </Text>
                  </View>
                </View>

                <Text style={styles.inputLabel}>Nama Barang</Text>
                <TextInput
                  value={postNama}
                  onChangeText={setPostNama}
                  placeholder="Nama Barang "
                  placeholderTextColor="#9CA3AF"
                  style={styles.input}
                />

                <Text style={styles.inputLabel}>Kategori Barang</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chipScrollRow}
                >
                  {categories
                    .filter((kat) => kat !== "Semua")
                    .map((kat) => {
                      const selected =
                        postKategori.trim().toLowerCase() === kat.toLowerCase();
                      return (
                        <Pressable
                          key={kat}
                          onPress={() => setPostKategori(kat)}
                          style={({ pressed }) => [
                            styles.pillChip,
                            selected && styles.pillChipActive,
                            pressed && styles.pressed,
                          ]}
                        >
                          <Text
                            style={[
                              styles.pillChipText,
                              selected && styles.pillChipTextActive,
                            ]}
                          >
                            {kat}
                          </Text>
                        </Pressable>
                      );
                    })}
                </ScrollView>

                <TextInput
                  value={postKategori}
                  onChangeText={setPostKategori}
                  placeholder="Ketik kategori barang sendiri..."
                  placeholderTextColor="#9CA3AF"
                  style={[styles.input, styles.categoryCustomInput]}
                />

                <View style={styles.rowTwo}>
                  <View style={styles.halfCol}>
                    <Text style={styles.inputLabel}>Harga Sewa</Text>
                    <View style={styles.priceInputWrap}>
                      <Text
                        style={[
                          styles.pricePrefix,
                          postHargaSewa.length > 0 && styles.pricePrefixFilled,
                        ]}
                      >
                        Rp.
                      </Text>
                      <TextInput
                        value={postHargaSewa}
                        onChangeText={(text) =>
                          setPostHargaSewa(formatRibuan(text))
                        }
                        keyboardType="numeric"
                        placeholder="50.000"
                        placeholderTextColor="#9CA3AF"
                        style={styles.priceInputInner}
                      />
                    </View>
                  </View>

                  <View style={styles.halfCol}>
                    <Text style={styles.inputLabel}>Stok Unit</Text>
                    <View style={styles.stockStepperBox}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Kurangi stok unit"
                        disabled={!Number.isFinite(parsedPostStok) || parsedPostStok <= 1}
                        onPress={() => {
                          const current = Number(postStokText) || 1;
                          setPostStokText(String(Math.max(1, current - 1)));
                        }}
                        style={({ pressed }) => [
                          styles.stockStepperBtnMinus,
                          (!Number.isFinite(parsedPostStok) || parsedPostStok <= 1) &&
                          styles.stockStepperBtnDisabled,
                          pressed && parsedPostStok > 1 && styles.pressed,
                        ]}
                      >
                        <Ionicons
                          name="remove"
                          size={18}
                          color={
                            !Number.isFinite(parsedPostStok) || parsedPostStok <= 1
                              ? "#9CA3AF"
                              : "#18181B"
                          }
                        />
                      </Pressable>

                      <View style={styles.stockStepperValueWrap}>
                        <TextInput
                          accessibilityLabel="Jumlah stok unit"
                          value={postStokText}
                          onChangeText={(text) =>
                            setPostStokText(text.replace(/[^0-9]/g, ""))
                          }
                          onBlur={() => {
                            if (!postStokText.trim() || Number(postStokText) < 1) {
                              setPostStokText("1");
                            }
                          }}
                          keyboardType="numeric"
                          placeholder="1"
                          placeholderTextColor="#9CA3AF"
                          selectTextOnFocus
                          style={styles.stockStepperNumberInput}
                        />
                        <Text style={styles.stockStepperUnit}>unit</Text>
                      </View>

                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Tambah stok unit"
                        onPress={() => {
                          const current = Number(postStokText) || 0;
                          setPostStokText(String(current + 1));
                        }}
                        style={({ pressed }) => [
                          styles.stockStepperBtnPlus,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Ionicons name="add" size={18} color="#FFFFFF" />
                      </Pressable>
                    </View>
                  </View>
                </View>

                <Text style={styles.inputLabel}>Foto Barang</Text>
                <View style={styles.uploadBox}>
                  {postGambar ? (
                    <Image
                      source={{ uri: postGambar }}
                      style={styles.uploadPreview}
                      contentFit="cover"
                    />
                  ) : (
                    <View style={styles.uploadPlaceholder}>
                      <Ionicons
                        name="image-outline"
                        size={26}
                        color="#71717A"
                      />
                    </View>
                  )}

                  <View style={styles.uploadInfo}>
                    <Text numberOfLines={1} style={styles.uploadFileName}>
                      {postGambarName ||
                        (postGambar ? "URL gambar terisi" : "Belum ada foto")}
                    </Text>
                    <View style={styles.uploadActions}>
                      <Pressable
                        onPress={() => void handlePickPostImage()}
                        style={({ pressed }) => [
                          styles.uploadPillBtn,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Ionicons
                          name="cloud-upload-outline"
                          size={15}
                          color="#18181B"
                        />
                        <Text style={styles.uploadPillBtnText}>
                          {postGambar ? "Ganti Foto" : "Pilih Foto"}
                        </Text>
                      </Pressable>
                      {!!postGambar && (
                        <Pressable
                          onPress={() => {
                            setPostGambar("");
                            setPostGambarName("");
                          }}
                          style={({ pressed }) => [
                            styles.clearUploadPillBtn,
                            pressed && styles.pressed,
                          ]}
                        >
                          <Text style={styles.clearUploadText}>Hapus</Text>
                        </Pressable>
                      )}
                    </View>
                  </View>
                </View>

                <Text style={styles.inputLabel}>
                  Atau Masukkan URL Gambar (Opsional)
                </Text>
                <TextInput
                  value={postGambar}
                  onChangeText={(text) => {
                    setPostGambar(text);
                    if (!text) setPostGambarName("");
                  }}
                  placeholder="https://..."
                  placeholderTextColor="#9CA3AF"
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={styles.input}
                />

                <Text style={styles.inputLabel}>Deskripsi Barang</Text>
                <TextInput
                  value={postDeskripsi}
                  onChangeText={setPostDeskripsi}
                  multiline
                  numberOfLines={3}
                  placeholder="Jelaskan kondisi, spesifikasi, dan kelengkapan barang..."
                  placeholderTextColor="#9CA3AF"
                  style={[styles.input, styles.textArea]}
                />

                {postError && <Text style={styles.errorText}>{postError}</Text>}

                <View style={styles.postActions}>
                  <Pressable
                    onPress={resetPostForm}
                    style={({ pressed }) => [
                      styles.secondaryPillBtn,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={styles.secondaryPillBtnText}>Reset</Text>
                  </Pressable>

                  <Pressable
                    disabled={isPosting}
                    onPress={() => void handlePostBarang()}
                    style={({ pressed }) => [
                      styles.primaryPillBtnFlex,
                      (isPosting || pressed) && styles.pressed,
                    ]}
                  >
                    <Ionicons
                      name="checkmark-circle-outline"
                      size={18}
                      color="#FFFFFF"
                    />
                    <Text style={styles.primaryPillBtnText}>
                      {isPosting ? "Memposting..." : "Posting Barang"}
                    </Text>
                  </Pressable>
                </View>
              </View>
            ) : activeTab === "katalog" ? (
              <>
                <View style={styles.searchBar}>
                  <Ionicons name="search-outline" size={20} color="#27272A" />
                  <TextInput
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    placeholder="Cari nama alat atau kategori..."
                    placeholderTextColor="#71717A"
                    style={styles.searchInput}
                  />
                  {searchQuery.length > 0 && (
                    <Pressable
                      onPress={() => setSearchQuery("")}
                      style={styles.clearSearchBtn}
                    >
                      <Ionicons
                        name="close-circle"
                        size={18}
                        color="#71717A"
                      />
                    </Pressable>
                  )}
                </View>

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.filterRow}
                >
                  {categories.map((kat) => {
                    const active = selectedKategori === kat;
                    return (
                      <Pressable
                        key={kat}
                        onPress={() => setSelectedKategori(kat)}
                        style={({ pressed }) => [
                          styles.filterPillChip,
                          active && styles.filterPillChipActive,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text
                          style={[
                            styles.filterPillText,
                            active && styles.filterPillTextActive,
                          ]}
                        >
                          {kat}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                <View style={styles.listHeader}>
                  <View>
                    <Text style={styles.sectionTitle}>Daftar Inventaris</Text>
                    <Text style={styles.countText}>
                      {filteredAlat.length} item
                    </Text>
                  </View>

                  {alatList.length > 0 &&
                    (confirmReset ? (
                      <View style={styles.confirmInlineRow}>
                        <Pressable
                          onPress={() => setConfirmReset(false)}
                          style={styles.cancelSmallBtn}
                        >
                          <Text style={styles.cancelSmallText}>Batal</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => void performReset()}
                          style={styles.confirmDeleteBtn}
                        >
                          <Text style={styles.confirmDeleteText}>
                            Ya, Hapus
                          </Text>
                        </Pressable>
                      </View>
                    ) : (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => void handleReset()}
                        style={({ pressed }) => [
                          styles.clearButton,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Ionicons
                          name="trash-outline"
                          size={15}
                          color="#18181B"
                        />
                        <Text style={styles.clearButtonText}>Kosongkan</Text>
                      </Pressable>
                    ))}
                </View>

                {filteredAlat.length === 0 ? (
                  <View style={styles.emptyCard}>
                    <View style={styles.emptyIconCircle}>
                      <Ionicons
                        name="albums-outline"
                        size={30}
                        color="#18181B"
                      />
                    </View>
                    <Text style={styles.emptyTitle}>Katalog masih kosong</Text>
                    <Text style={styles.emptySubtitle}>
                      {searchQuery.trim()
                        ? "Tidak ada alat yang cocok dengan pencarian."
                        : "Tekan Posting Barang untuk menambahkan alat sewa baru."}
                    </Text>
                  </View>
                ) : (
                  filteredAlat.map((item) => (
                    <View key={item.id} style={styles.itemCard}>
                      <View style={styles.itemTop}>
                        <Image
                          source={{ uri: item.gambar }}
                          style={styles.itemImage}
                          contentFit="cover"
                        />
                        <View style={styles.itemInfo}>
                          <View style={styles.categoryBadge}>
                            <Text style={styles.categoryText}>
                              {item.kategori}
                            </Text>
                          </View>
                          <Text numberOfLines={1} style={styles.itemName}>
                            {item.nama}
                          </Text>
                          <Text style={styles.itemPrice}>
                            Rp {item.hargaSewa.toLocaleString("id-ID")} / hari
                          </Text>
                          <Text style={styles.itemStock}>
                            Stok tersedia: {item.stok} unit
                          </Text>
                        </View>
                      </View>

                      <Text numberOfLines={2} style={styles.itemDesc}>
                        {item.deskripsi}
                      </Text>

                      <View style={styles.cardDivider} />

                      {confirmDeleteId === item.id ? (
                        <View style={styles.confirmRow}>
                          <Text style={styles.confirmText}>
                            Hapus "{item.nama}"?
                          </Text>
                          <View style={styles.confirmActions}>
                            <Pressable
                              onPress={() => setConfirmDeleteId(null)}
                              style={styles.cancelSmallBtn}
                            >
                              <Text style={styles.cancelSmallText}>Batal</Text>
                            </Pressable>
                            <Pressable
                              onPress={() => {
                                void deleteAlat(item.id).then(() => {
                                  setConfirmDeleteId(null);
                                  setFeedback(
                                    `Alat "${item.nama}" telah dihapus.`,
                                  );
                                });
                              }}
                              style={styles.confirmDeleteBtn}
                            >
                              <Text style={styles.confirmDeleteText}>
                                Ya, Hapus
                              </Text>
                            </Pressable>
                          </View>
                        </View>
                      ) : (
                        <View style={styles.itemActions}>
                          <Pressable
                            onPress={() =>
                              router.push({
                                pathname: "/detail",
                                params: {
                                  id: String(item.id),
                                  tab: "reviews",
                                },
                              })
                            }
                            style={({ pressed }) => [
                              styles.pillActionNeutral,
                              pressed && styles.pressed,
                            ]}
                          >
                            <Ionicons
                              name="chatbubble-outline"
                              size={15}
                              color="#18181B"
                            />
                            <Text style={styles.pillActionNeutralText}>
                              Ulasan
                            </Text>
                          </Pressable>

                          <Pressable
                            onPress={() => openEditModal(item)}
                            style={({ pressed }) => [
                              styles.pillActionNeutral,
                              pressed && styles.pressed,
                            ]}
                          >
                            <Ionicons
                              name="create-outline"
                              size={15}
                              color="#18181B"
                            />
                            <Text style={styles.pillActionNeutralText}>
                              Edit
                            </Text>
                          </Pressable>

                          <Pressable
                            onPress={() => requestDelete(item)}
                            style={({ pressed }) => [
                              styles.pillActionDanger,
                              pressed && styles.pressed,
                            ]}
                          >
                            <Ionicons
                              name="trash-outline"
                              size={15}
                              color="#B91C1C"
                            />
                            <Text style={styles.pillActionDangerText}>
                              Hapus
                            </Text>
                          </Pressable>
                        </View>
                      )}
                    </View>
                  ))
                )}
              </>
            ) : (
              <View style={styles.ordersSection}>
                <View style={styles.surfaceCard}>
                  <View style={styles.cardHeaderRow}>
                    <View style={styles.cardIconCircle}>
                      <Ionicons
                        name="qr-code-outline"
                        size={20}
                        color="#18181B"
                      />
                    </View>
                    <View style={styles.cardHeaderText}>
                      <Text style={styles.cardTitle}>
                        Foto QRIS Pembayaran
                      </Text>
                      <Text style={styles.cardSub}>
                        Ditampilkan ke penyewa saat mengajukan sewa alat.
                      </Text>
                    </View>
                  </View>

                  {qrisImage ? (
                    <Image
                      source={{ uri: qrisImage }}
                      style={styles.qrisPreview}
                      contentFit="contain"
                    />
                  ) : (
                    <View style={styles.qrisPlaceholder}>
                      <Ionicons
                        name="qr-code-outline"
                        size={34}
                        color="#71717A"
                      />
                      <Text style={styles.emptySubtitle}>
                        Belum ada foto QRIS diunggah.
                      </Text>
                    </View>
                  )}

                  <View style={styles.qrisActionsRow}>
                    <Pressable
                      onPress={() => void handlePickQris()}
                      style={({ pressed }) => [
                        styles.primaryPillBtnFlex,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Ionicons
                        name="cloud-upload-outline"
                        size={18}
                        color="#FFFFFF"
                      />
                      <Text style={styles.primaryPillBtnText}>
                        {qrisImage ? "Ganti Foto QRIS" : "Upload Foto QRIS"}
                      </Text>
                    </Pressable>
                    {qrisImage && (
                      <Pressable
                        onPress={() => {
                          void setQrisImage(null);
                          setFeedback("Foto QRIS dihapus.");
                        }}
                        style={({ pressed }) => [
                          styles.pillActionDangerFixed,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text style={styles.pillActionDangerText}>Hapus</Text>
                      </Pressable>
                    )}
                  </View>
                </View>

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.filterRow}
                >
                  {ORDER_STATUS_FILTERS.map((statusFilter) => {
                    const active = selectedOrderFilter === statusFilter;
                    const count =
                      statusFilter === "Semua"
                        ? pesananList.length
                        : pesananList.filter((o) => o.status === statusFilter)
                          .length;
                    return (
                      <Pressable
                        key={statusFilter}
                        onPress={() => setSelectedOrderFilter(statusFilter)}
                        style={({ pressed }) => [
                          styles.filterPillChip,
                          active && styles.filterPillChipActive,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text
                          style={[
                            styles.filterPillText,
                            active && styles.filterPillTextActive,
                          ]}
                        >
                          {statusFilter} ({count})
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                <View style={styles.listHeader}>
                  <Text style={styles.sectionTitle}>Pesanan Sewa Masuk</Text>
                  <Text style={styles.countText}>
                    {filteredOrders.length} pesanan
                  </Text>
                </View>

                {filteredOrders.length === 0 ? (
                  <View style={styles.emptyCard}>
                    <View style={styles.emptyIconCircle}>
                      <Ionicons
                        name="receipt-outline"
                        size={30}
                        color="#18181B"
                      />
                    </View>
                    <Text style={styles.emptyTitle}>
                      {selectedOrderFilter === "Semua"
                        ? "Belum ada pengajuan sewa"
                        : `Tidak ada pesanan "${selectedOrderFilter}"`}
                    </Text>
                    <Text style={styles.emptySubtitle}>
                      Pengajuan sewa baru dari pengguna akan muncul di sini
                      secara real-time.
                    </Text>
                  </View>
                ) : (
                  filteredOrders.map((order) => {
                    const badge = getStatusBadgeColors(order.status);
                    const isUpdating = updatingOrderId === order.id;

                    return (
                      <View key={order.id} style={styles.orderCard}>
                        <View style={styles.orderTopRow}>
                          <Image
                            key={`${order.id}-${order.alatGambar}`}
                            source={{ uri: order.alatGambar }}
                            style={styles.orderImage}
                            contentFit="cover"
                          />
                          <View style={styles.orderMainInfo}>
                            <Text numberOfLines={1} style={styles.orderTitle}>
                              {order.alatNama}
                            </Text>
                            <Text numberOfLines={1} style={styles.orderMeta}>
                              {order.penyewaNama} ({order.penyewaEmail})
                            </Text>
                            <Text style={styles.orderMeta}>
                              {order.jumlah} unit × {order.hari} hari
                            </Text>
                            <Text style={styles.orderDate}>
                              {order.createdAt}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.cardDivider} />

                        <View style={styles.orderBottomRow}>
                          <View>
                            <Text style={styles.totalLabel}>Total Bayar</Text>
                            <Text style={styles.totalPrice}>
                              Rp {order.totalHarga.toLocaleString("id-ID")}
                            </Text>
                          </View>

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

                        {order.buktiBayar && (
                          <View style={styles.buktiWrap}>
                            <Text style={styles.buktiLabel}>
                              Bukti Pembayaran
                            </Text>
                            <Image
                              source={{ uri: order.buktiBayar }}
                              style={styles.buktiImage}
                              contentFit="contain"
                            />
                          </View>
                        )}

                        {order.status === "Menunggu Verifikasi" && (
                          <View style={styles.orderActionsRow}>
                            <Pressable
                              disabled={isUpdating}
                              onPress={() =>
                                void handleOrderStatus(order, "Disewa")
                              }
                              style={({ pressed }) => [
                                styles.approvePillBtn,
                                (isUpdating || pressed) && styles.pressed,
                              ]}
                            >
                              <Ionicons
                                name="checkmark-outline"
                                size={16}
                                color="#15803D"
                              />
                              <Text style={styles.approvePillText}>
                                {isUpdating ? "Memproses..." : "Setujui"}
                              </Text>
                            </Pressable>

                            <Pressable
                              disabled={isUpdating}
                              onPress={() =>
                                void handleOrderStatus(order, "Ditolak")
                              }
                              style={({ pressed }) => [
                                styles.pillActionDanger,
                                (isUpdating || pressed) && styles.pressed,
                              ]}
                            >
                              <Ionicons
                                name="close-outline"
                                size={16}
                                color="#B91C1C"
                              />
                              <Text style={styles.pillActionDangerText}>
                                Tolak
                              </Text>
                            </Pressable>
                          </View>
                        )}

                        {order.status === "Disewa" && (
                          <Pressable
                            disabled={isUpdating}
                            onPress={() =>
                              void handleOrderStatus(order, "Selesai")
                            }
                            style={({ pressed }) => [
                              styles.completePillBtn,
                              (isUpdating || pressed) && styles.pressed,
                            ]}
                          >
                            <Ionicons
                              name="checkmark-done-outline"
                              size={17}
                              color="#FFFFFF"
                            />
                            <Text style={styles.primaryPillBtnText}>
                              {isUpdating
                                ? "Memproses..."
                                : "Tandai Selesai (Kembalikan Stok)"}
                            </Text>
                          </Pressable>
                        )}

                        {confirmDeleteOrderId === order.id ? (
                          <View style={styles.confirmRow}>
                            <Text style={styles.confirmText}>
                              Hapus pesanan ini?
                            </Text>
                            <View style={styles.confirmActions}>
                              <Pressable
                                onPress={() => setConfirmDeleteOrderId(null)}
                                style={styles.cancelSmallBtn}
                              >
                                <Text style={styles.cancelSmallText}>Batal</Text>
                              </Pressable>
                              <Pressable
                                disabled={isUpdating}
                                onPress={() => void performDeleteOrder(order)}
                                style={styles.confirmDeleteBtn}
                              >
                                <Text style={styles.confirmDeleteText}>
                                  {isUpdating ? "Menghapus..." : "Ya, Hapus"}
                                </Text>
                              </Pressable>
                            </View>
                          </View>
                        ) : (
                          <Pressable
                            disabled={isUpdating}
                            onPress={() => requestDeleteOrder(order)}
                            style={({ pressed }) => [
                              styles.pillActionDanger,
                              (isUpdating || pressed) && styles.pressed,
                            ]}
                          >
                            <Ionicons
                              name="trash-outline"
                              size={16}
                              color="#B91C1C"
                            />
                            <Text style={styles.pillActionDangerText}>
                              Hapus
                            </Text>
                          </Pressable>
                        )}
                      </View>
                    );
                  })
                )}
              </View>
            )}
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
                <Text style={styles.modalTitle}>
                  {editingId !== null ? "Edit Data Alat" : "Tambah Alat Baru"}
                </Text>
                <Pressable onPress={() => setModalVisible(false)}>
                  <Ionicons name="close" size={24} color="#52525B" />
                </Pressable>
              </View>

              <ScrollView showsVerticalScrollIndicator={false}>
                <Text style={styles.inputLabel}>Nama Alat</Text>
                <TextInput
                  value={nama}
                  onChangeText={setNama}
                  style={styles.input}
                />

                <Text style={styles.inputLabel}>Kategori</Text>
                <TextInput
                  value={kategori}
                  onChangeText={setKategori}
                  style={styles.input}
                />

                <View style={styles.rowTwo}>
                  <View style={styles.halfCol}>
                    <Text style={styles.inputLabel}>Harga Sewa (Rp/hari)</Text>
                    <TextInput
                      value={hargaSewa}
                      onChangeText={(text) => setHargaSewa(formatRibuan(text))}
                      keyboardType="numeric"
                      style={styles.input}
                    />
                  </View>

                  <View style={styles.halfCol}>
                    <Text style={styles.inputLabel}>Stok</Text>
                    <TextInput
                      value={stok}
                      onChangeText={setStok}
                      keyboardType="numeric"
                      style={styles.input}
                    />
                  </View>
                </View>

                <Text style={styles.inputLabel}>Upload Gambar *</Text>
                <View style={styles.uploadBox}>
                  {gambar ? (
                    <Image
                      source={{ uri: gambar }}
                      style={styles.uploadPreview}
                      contentFit="cover"
                    />
                  ) : (
                    <View style={styles.uploadPlaceholder}>
                      <Ionicons
                        name="image-outline"
                        size={26}
                        color="#71717A"
                      />
                    </View>
                  )}

                  <View style={styles.uploadInfo}>
                    <Text numberOfLines={1} style={styles.uploadFileName}>
                      {gambarName || "Belum ada file dipilih"}
                    </Text>
                    <View style={styles.uploadActions}>
                      <Pressable
                        onPress={() => void handlePickImage()}
                        style={styles.uploadPillBtn}
                      >
                        <Ionicons
                          name="cloud-upload-outline"
                          size={15}
                          color="#18181B"
                        />
                        <Text style={styles.uploadPillBtnText}>
                          {gambar ? "Ganti File" : "Pilih File"}
                        </Text>
                      </Pressable>
                      {!!gambar && (
                        <Pressable
                          onPress={() => {
                            setGambar("");
                            setGambarName("");
                          }}
                          style={styles.clearUploadPillBtn}
                        >
                          <Text style={styles.clearUploadText}>Hapus</Text>
                        </Pressable>
                      )}
                    </View>
                  </View>
                </View>

                <Text style={styles.inputLabel}>Deskripsi (Opsional)</Text>
                <TextInput
                  value={deskripsi}
                  onChangeText={setDeskripsi}
                  multiline
                  numberOfLines={3}
                  style={[styles.input, styles.textArea]}
                />

                {formError && <Text style={styles.errorText}>{formError}</Text>}

                <Pressable
                  onPress={() => void handleSave()}
                  style={({ pressed }) => [
                    styles.modalSaveBtn,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.primaryPillBtnText}>
                    {editingId !== null ? "Simpan Perubahan" : "Simpan Alat"}
                  </Text>
                </Pressable>
              </ScrollView>
            </View>
          </View>
        </Modal>

        <FloatingBottomNav
          activeTab={
            activeTab === "posting"
              ? "posting"
              : activeTab === "katalog"
                ? "katalog"
                : activeTab === "pesanan"
                  ? "konfirmasi"
                  : undefined
          }
        />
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
    maxWidth: 1600,
    backgroundColor: "#F7F5F4",
    alignSelf: "center",
    overflow: "hidden",
  },
  scrollContent: {
    width: "100%",
  },
  topBackdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 260,
    backgroundImage:
      "radial-gradient(ellipse 95% 85% at 82% 10%, rgba(24, 24, 27, 0.14) 0%, rgba(24, 24, 27, 0.06) 48%, rgba(247, 245, 244, 0) 88%)",
  },
  content: {
    width: "100%",
    maxWidth: 1450,
    alignSelf: "center",
    paddingHorizontal: 16,
    gap: 14,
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
    boxShadow: "0px 4px 12px rgba(17, 24, 39, 0.06)",
    elevation: 2,
  },
  headerBarTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#111827",
  },
  headerSpacer: {
    width: 44,
  },
  segmentedPillWrap: {
    flexDirection: "row",
    backgroundColor: "#FFFFFF",
    padding: 5,
    borderRadius: 999,
    gap: 6,
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.06)",
    boxShadow: "0px 6px 16px rgba(24, 24, 27, 0.04)",
    elevation: 1,
  },
  segmentedPillBtn: {
    flex: 1,
    height: 42,
    borderRadius: 999,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  segmentedPillBtnActive: {
    backgroundColor: "#18181B",
    boxShadow: "0px 6px 14px rgba(24, 24, 27, 0.22)",
    elevation: 3,
  },
  segmentedPillText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#52525B",
  },
  segmentedPillTextActive: {
    color: "#FFFFFF",
    fontWeight: "700",
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
  feedbackBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#6EE7B7",
    borderRadius: 16,
    padding: 13,
  },
  feedbackText: {
    flex: 1,
    fontSize: 13,
    color: "#065F46",
    fontWeight: "600",
  },
  surfaceCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.06)",
    boxShadow: "0px 10px 26px rgba(24, 24, 27, 0.05)",
    elevation: 2,
  },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 8,
  },
  cardIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: "#F4F4F5",
    alignItems: "center",
    justifyContent: "center",
  },
  cardHeaderText: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 16.5,
    fontWeight: "800",
    color: "#18181B",
  },
  cardSub: {
    fontSize: 12,
    color: "#71717A",
    marginTop: 2,
    lineHeight: 17,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#27272A",
    marginBottom: 6,
    marginTop: 12,
  },
  input: {
    minHeight: 48,
    backgroundColor: "#F9F9FB",
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.08)",
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: "#18181B",
  },
  categoryCustomInput: {
    marginTop: 10,
  },
  textArea: {
    minHeight: 86,
    textAlignVertical: "top",
  },
  rowTwo: {
    flexDirection: "row",
    gap: 10,
  },
  halfCol: {
    flex: 1,
  },
  chipScrollRow: {
    flexDirection: "row",
    gap: 8,
    paddingVertical: 2,
  },
  priceInputWrap: {
    minHeight: 48,
    backgroundColor: "#F9F9FB",
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.08)",
    borderRadius: 16,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  pricePrefix: {
    fontSize: 14,
    fontWeight: "600",
    color: "#9CA3AF",
  },
  pricePrefixFilled: {
    color: "#18181B",
  },
  priceInputInner: {
    flex: 1,
    fontSize: 14,
    color: "#18181B",
    paddingVertical: 11,
  },
  stockStepperBox: {
    minHeight: 48,
    backgroundColor: "#F9F9FB",
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.08)",
    borderRadius: 16,
    paddingHorizontal: 8,
    paddingVertical: 5,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  stockStepperBtnMinus: {
    width: 34,
    height: 34,
    borderRadius: 999,
    backgroundColor: "#E4E4E7",
    alignItems: "center",
    justifyContent: "center",
  },
  stockStepperBtnDisabled: {
    backgroundColor: "#ECEEF2",
  },
  stockStepperBtnPlus: {
    width: 34,
    height: 34,
    borderRadius: 999,
    backgroundColor: "#18181B",
    alignItems: "center",
    justifyContent: "center",
  },
  stockStepperValueWrap: {
    alignItems: "center",
    justifyContent: "center",
    minWidth: 38,
    flex: 1,
  },
  stockStepperNumberInput: {
    fontSize: 15,
    fontWeight: "800",
    color: "#18181B",
    lineHeight: 18,
    textAlign: "center",
    minWidth: 34,
    paddingVertical: 0,
    paddingHorizontal: 2,
  },
  stockStepperUnit: {
    fontSize: 10.5,
    fontWeight: "600",
    color: "#71717A",
  },
  chipWrapRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 2,
  },
  pillChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "#F4F4F5",
  },
  pillChipActive: {
    backgroundColor: "#18181B",
  },
  pillChipText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#27272A",
  },
  pillChipTextActive: {
    color: "#FFFFFF",
    fontWeight: "700",
  },
  uploadBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#F9F9FB",
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.08)",
    borderRadius: 16,
    padding: 12,
  },
  uploadPreview: {
    width: 64,
    height: 64,
    borderRadius: 12,
    backgroundColor: "#F4F4F5",
  },
  uploadPlaceholder: {
    width: 64,
    height: 64,
    borderRadius: 12,
    backgroundColor: "#F4F4F5",
    alignItems: "center",
    justifyContent: "center",
  },
  uploadInfo: {
    flex: 1,
    gap: 7,
  },
  uploadFileName: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#27272A",
  },
  uploadActions: {
    flexDirection: "row",
    gap: 8,
  },
  uploadPillBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.1)",
  },
  uploadPillBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#18181B",
  },
  clearUploadPillBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "#FEF2F2",
  },
  clearUploadText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#B91C1C",
  },
  errorText: {
    marginTop: 10,
    color: "#B91C1C",
    fontSize: 13,
    fontWeight: "600",
  },
  postActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 18,
  },
  primaryPillBtn: {
    height: 46,
    paddingHorizontal: 22,
    borderRadius: 999,
    backgroundColor: "#18181B",
    alignItems: "center",
    justifyContent: "center",
  },
  primaryPillBtnFlex: {
    flex: 1,
    height: 46,
    borderRadius: 999,
    backgroundColor: "#18181B",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    boxShadow: "0px 8px 18px rgba(24, 24, 27, 0.18)",
    elevation: 3,
  },
  primaryPillBtnText: {
    color: "#FFFFFF",
    fontSize: 13.5,
    fontWeight: "700",
  },
  secondaryPillBtn: {
    height: 46,
    paddingHorizontal: 18,
    borderRadius: 999,
    backgroundColor: "#F4F4F5",
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryPillBtnText: {
    color: "#18181B",
    fontSize: 13.5,
    fontWeight: "700",
  },
  searchBar: {
    height: 52,
    borderRadius: 999,
    backgroundColor: "rgba(255, 255, 255, 0.94)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.95)",
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    boxShadow: "0px 8px 22px rgba(24, 24, 27, 0.06)",
    elevation: 2,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: "#18181B",
  },
  clearSearchBtn: {
    padding: 4,
  },
  filterRow: {
    gap: 8,
    paddingVertical: 2,
  },
  filterPillChip: {
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.06)",
    boxShadow: "0px 4px 12px rgba(24, 24, 27, 0.04)",
    elevation: 1,
  },
  filterPillChipActive: {
    backgroundColor: "#18181B",
    borderColor: "#18181B",
  },
  filterPillText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#27272A",
  },
  filterPillTextActive: {
    color: "#FFFFFF",
    fontWeight: "700",
  },
  confirmInlineRow: {
    flexDirection: "row",
    gap: 8,
  },
  clearButton: {
    height: 36,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 13,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.08)",
    boxShadow: "0px 4px 12px rgba(24, 24, 27, 0.05)",
  },
  clearButtonText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#18181B",
  },
  listHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#18181B",
  },
  countText: {
    fontSize: 12.5,
    color: "#71717A",
    fontWeight: "700",
  },
  emptyCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    paddingVertical: 32,
    paddingHorizontal: 22,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.06)",
    boxShadow: "0px 10px 26px rgba(24, 24, 27, 0.05)",
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 999,
    backgroundColor: "#F4F4F5",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#18181B",
    marginBottom: 5,
    textAlign: "center",
  },
  emptySubtitle: {
    fontSize: 12.5,
    lineHeight: 18,
    color: "#71717A",
    textAlign: "center",
    maxWidth: 320,
  },
  itemCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 15,
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.06)",
    boxShadow: "0px 8px 20px rgba(24, 24, 27, 0.05)",
    elevation: 2,
    gap: 10,
  },
  itemTop: {
    flexDirection: "row",
    gap: 12,
  },
  itemImage: {
    width: 76,
    height: 76,
    borderRadius: 14,
    backgroundColor: "#F7F5F4",
  },
  itemInfo: {
    flex: 1,
    justifyContent: "center",
  },
  categoryBadge: {
    alignSelf: "flex-start",
    backgroundColor: "#F4F4F5",
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    marginBottom: 4,
  },
  categoryText: {
    fontSize: 10.5,
    fontWeight: "700",
    color: "#18181B",
  },
  itemName: {
    fontSize: 15.5,
    fontWeight: "800",
    color: "#18181B",
  },
  itemPrice: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#18181B",
    marginTop: 2,
  },
  itemStock: {
    fontSize: 12,
    color: "#71717A",
    marginTop: 2,
  },
  itemDesc: {
    fontSize: 12.5,
    lineHeight: 18,
    color: "#52525B",
  },
  cardDivider: {
    height: 1,
    backgroundColor: "#F4F4F5",
  },
  itemActions: {
    flexDirection: "row",
    gap: 8,
  },
  pillActionNeutral: {
    flex: 1,
    height: 38,
    borderRadius: 999,
    backgroundColor: "#F4F4F5",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  pillActionNeutralText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#18181B",
  },
  pillActionDanger: {
    flex: 1,
    height: 38,
    borderRadius: 999,
    backgroundColor: "#FEF2F2",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  pillActionDangerFixed: {
    height: 46,
    paddingHorizontal: 18,
    borderRadius: 999,
    backgroundColor: "#FEF2F2",
    alignItems: "center",
    justifyContent: "center",
  },
  pillActionDangerText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#B91C1C",
  },
  confirmRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  confirmText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#B91C1C",
  },
  confirmActions: {
    flexDirection: "row",
    gap: 8,
  },
  cancelSmallBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "#F4F4F5",
  },
  cancelSmallText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#27272A",
  },
  confirmDeleteBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "#DC2626",
  },
  confirmDeleteText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  ordersSection: {
    gap: 14,
  },
  qrisPreview: {
    width: "100%",
    height: 200,
    borderRadius: 16,
    backgroundColor: "#F7F5F4",
    marginTop: 10,
  },
  qrisPlaceholder: {
    height: 128,
    borderRadius: 16,
    backgroundColor: "#F7F5F4",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 10,
  },
  qrisActionsRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 14,
  },
  orderCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 15,
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.06)",
    boxShadow: "0px 8px 20px rgba(24, 24, 27, 0.05)",
    elevation: 2,
    gap: 12,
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
    fontSize: 15.5,
    fontWeight: "800",
    color: "#18181B",
  },
  orderMeta: {
    fontSize: 12.5,
    color: "#52525B",
    marginTop: 2,
  },
  orderDate: {
    fontSize: 11,
    color: "#A1A1AA",
    marginTop: 2,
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
    fontSize: 15.5,
    fontWeight: "800",
    color: "#18181B",
    marginTop: 1,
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
  buktiWrap: {
    gap: 6,
  },
  buktiLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#52525B",
  },
  buktiImage: {
    width: "100%",
    height: 150,
    borderRadius: 14,
    backgroundColor: "#F7F5F4",
  },
  orderActionsRow: {
    flexDirection: "row",
    gap: 10,
  },
  approvePillBtn: {
    flex: 1,
    height: 40,
    borderRadius: 999,
    backgroundColor: "#ECFDF5",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  approvePillText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#15803D",
  },
  completePillBtn: {
    height: 44,
    borderRadius: 999,
    backgroundColor: "#18181B",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(24, 24, 27, 0.45)",
    justifyContent: "center",
    padding: 18,
  },
  modalCard: {
    width: "100%",
    maxWidth: 500,
    maxHeight: "90%",
    alignSelf: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 20,
    boxShadow: "0px 18px 40px rgba(24, 24, 27, 0.18)",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#18181B",
  },
  modalSaveBtn: {
    height: 46,
    marginTop: 18,
    borderRadius: 999,
    backgroundColor: "#18181B",
    alignItems: "center",
    justifyContent: "center",
  },
  deniedContainer: {
    flex: 1,
    backgroundColor: "#F7F5F4",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 10,
  },
  deniedIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 999,
    backgroundColor: "#FEF2F2",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
  },
  deniedTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#18181B",
  },
  deniedSubtitle: {
    fontSize: 13.5,
    color: "#71717A",
    textAlign: "center",
    marginBottom: 8,
  },
});
