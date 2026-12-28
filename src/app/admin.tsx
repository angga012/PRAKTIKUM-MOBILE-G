import Ionicons from "@expo/vector-icons/Ionicons";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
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

import FloatingBottomNav from "@/components/FloatingBottomNav";
import { useAlat } from "@/contexts/AlatContext";
import { useAuth } from "@/contexts/AuthContexts";
import { useNotifications } from "@/contexts/NotificationContext";
import {
  useSewa,
  type PesananSewa,
  type StatusSewa,
} from "@/contexts/SewaContext";
import { pickImageFile } from "@/lib/imagePicker";
import type { Alat } from "@/Types/alat";

const isWeb = Platform.OS === "web";
const KATEGORI_LIST = [
  "Semua",
  "Peralatan Listrik",
  "Peralatan Kerja",
  "Alat Berat Ringan",
];

export default function AdminScreen() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const { isAdmin, session, signOut } = useAuth();
  const { alatList, addAlat, updateAlat, deleteAlat, resetAlat } = useAlat();
  const { pushInAppNotification } = useNotifications();
  const { qrisImage, setQrisImage, pesananList, updateStatusPesanan } =
    useSewa();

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
  const [modalVisible, setModalVisible] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // State form menu Posting Barang untuk disewa
  const [postNama, setPostNama] = useState("");
  const [postKategori, setPostKategori] = useState("Peralatan Listrik");
  const [postHargaSewa, setPostHargaSewa] = useState("");
  const [postStok, setPostStok] = useState("");
  const [postDeskripsi, setPostDeskripsi] = useState("");
  const [postGambar, setPostGambar] = useState("");
  const [postGambarName, setPostGambarName] = useState("");
  const [postError, setPostError] = useState<string | null>(null);
  const [isPosting, setIsPosting] = useState(false);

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
    }, 3000);
    return () => clearTimeout(timer);
  }, [feedback]);

  if (!isAdmin) {
    return (
      <View style={styles.deniedContainer}>
        <Ionicons name="lock-closed-outline" size={48} color="#DC2626" />
        <Text style={styles.deniedTitle}>Akses Ditolak</Text>
        <Text style={styles.deniedSubtitle}>
          Halaman ini hanya dapat diakses oleh akun Admin.
        </Text>
        <Pressable
          onPress={() => router.replace("/")}
          style={styles.primaryButton}
        >
          <Text style={styles.primaryButtonText}>Kembali ke Beranda</Text>
        </Pressable>
      </View>
    );
  }

  const totalStok = alatList.reduce((sum, item) => sum + item.stok, 0);
  const filteredAlat = alatList.filter((item) => {
    const matchCategory =
      selectedKategori === "Semua" || item.kategori === selectedKategori;
    const q = searchQuery.trim().toLowerCase();
    const matchSearch =
      !q ||
      item.nama.toLowerCase().includes(q) ||
      item.kategori.toLowerCase().includes(q);
    return matchCategory && matchSearch;
  });

  function openAddModal() {
    setEditingId(null);
    setNama("");
    setKategori("");
    setHargaSewa("");
    setStok("");
    setDeskripsi("");
    setGambar("");
    setGambarName("");
    setFormError(null);
    setModalVisible(true);
  }

  function openEditModal(item: Alat) {
    setEditingId(item.id);
    setNama(item.nama);
    setKategori(item.kategori);
    setHargaSewa(String(item.hargaSewa));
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
    setPostStok("");
    setPostDeskripsi("");
    setPostGambar("");
    setPostGambarName("");
    setPostError(null);
  }

  async function handlePostBarang() {
    if (isPosting) return;
    setPostError(null);

    const cleanNama = postNama.trim();
    const cleanKategori = postKategori.trim() || "Peralatan Kerja";
    const parsedHarga = Number(postHargaSewa);
    const parsedStok = Number(postStok);
    const cleanDeskripsi =
      postDeskripsi.trim() || "Alat berkualitas dan siap disewa.";
    const cleanGambar = postGambar.trim();

    if (!cleanNama) {
      setPostError("Nama barang wajib diisi.");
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
      setFeedback(`Barang "${cleanNama}" berhasil diposting untuk disewa!`);
    } catch {
      setPostError("Gagal memposting barang.");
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
    } catch {
      setFeedback("Gagal memilih foto QRIS.");
    }
  }

  async function handleOrderStatus(order: PesananSewa, nextStatus: StatusSewa) {
    const wasActive =
      order.status === "Menunggu Verifikasi" || order.status === "Disewa";
    const willReturnStock =
      wasActive && (nextStatus === "Ditolak" || nextStatus === "Selesai");

    await updateStatusPesanan(order.id, nextStatus);

    if (willReturnStock) {
      const targetAlat = alatList.find((a) => a.id === order.alatId);
      if (targetAlat) {
        await updateAlat(targetAlat.id, {
          nama: targetAlat.nama,
          kategori: targetAlat.kategori,
          hargaSewa: targetAlat.hargaSewa,
          stok: targetAlat.stok + order.jumlah,
          deskripsi: targetAlat.deskripsi,
          gambar: targetAlat.gambar,
        });
      }
    }

    if (nextStatus === "Disewa") {
      void pushInAppNotification({
        type: "rent",
        title: "Sewa Disetujui",
        body: `Penyewaan ${order.alatNama} (${order.jumlah} unit, ${order.hari} hari) telah disetujui.`,
        route: "/pesanan",
      });
    }

    setFeedback(`Pesanan ${order.alatNama} diubah menjadi "${nextStatus}".`);
  }

  async function handleSave() {
    const cleanNama = nama.trim();
    const cleanKategori = kategori.trim() || "Peralatan Kerja";
    const parsedHarga = Number(hargaSewa);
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

    if (editingId !== null) {
      await updateAlat(editingId, payload);
      setFeedback(`Data "${cleanNama}" berhasil diperbarui.`);
    } else {
      await addAlat(payload);
      setFeedback(`Alat baru "${cleanNama}" berhasil ditambahkan.`);
    }

    setModalVisible(false);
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
    await resetAlat();
    setConfirmDeleteId(null);
    setFeedback("Semua data alat berhasil dikosongkan.");
  }

  return (
    <View style={styles.outerContainer}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              router.canGoBack() ? router.back() : router.replace("/")
            }
            style={styles.iconButton}
          >
            <Ionicons name="arrow-back" size={22} color="#172033" />
          </Pressable>

          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle}>Panel Admin</Text>
            <View style={styles.roleBadge}>
              <Text style={styles.roleBadgeText}>ADMIN</Text>
            </View>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Keluar"
            onPress={() => void signOut()}
            style={styles.logoutIconButton}
          >
            <Ionicons name="log-out-outline" size={20} color="#DC2626" />
          </Pressable>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          <View style={styles.content}>
            <View style={styles.banner}>
              <View style={styles.bannerTextWrap}>
                <Text style={styles.bannerTitle}>Kelola Katalog Alat</Text>
                <Text style={styles.bannerSubtitle}>
                  Masuk sebagai {session?.user.email ?? "Admin"}. Tambah, ubah,
                  atau hapus alat yang tampil di halaman pengguna.
                </Text>
              </View>
              <View style={styles.bannerIconBox}>
                <Ionicons
                  name="shield-checkmark-outline"
                  size={34}
                  color="#FFFFFF"
                />
              </View>
            </View>

            <View style={styles.summaryRow}>
              <View style={styles.summaryCard}>
                <View style={styles.summaryIcon}>
                  <Ionicons
                    name="construct-outline"
                    size={20}
                    color="#18181B"
                  />
                </View>
                <View>
                  <Text style={styles.summaryNumber}>{alatList.length}</Text>
                  <Text style={styles.summaryLabel}>Jenis Alat</Text>
                </View>
              </View>

              <View style={styles.summaryCard}>
                <View style={styles.summaryIcon}>
                  <Ionicons name="cube-outline" size={20} color="#18181B" />
                </View>
                <View>
                  <Text style={styles.summaryNumber}>{totalStok}</Text>
                  <Text style={styles.summaryLabel}>Total Stok Unit</Text>
                </View>
              </View>
            </View>

            <View style={styles.tabRow}>
              <Pressable
                onPress={() => setActiveTab("katalog")}
                style={[
                  styles.tabBtn,
                  activeTab === "katalog" && styles.tabBtnActive,
                ]}
              >
                <Text
                  style={[
                    styles.tabBtnText,
                    activeTab === "katalog" && styles.tabBtnTextActive,
                  ]}
                >
                  Katalog ({alatList.length})
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setActiveTab("posting")}
                style={[
                  styles.tabBtn,
                  activeTab === "posting" && styles.tabBtnActive,
                ]}
              >
                <Text
                  style={[
                    styles.tabBtnText,
                    activeTab === "posting" && styles.tabBtnTextActive,
                  ]}
                >
                  Posting Barang
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setActiveTab("pesanan")}
                style={[
                  styles.tabBtn,
                  activeTab === "pesanan" && styles.tabBtnActive,
                ]}
              >
                <Text
                  style={[
                    styles.tabBtnText,
                    activeTab === "pesanan" && styles.tabBtnTextActive,
                  ]}
                >
                  Pesanan ({pesananList.length})
                </Text>
              </Pressable>
            </View>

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
              <View style={styles.postCard}>
                <View style={styles.postHeader}>
                  <View style={styles.postIconBox}>
                    <Ionicons
                      name="pricetag-outline"
                      size={20}
                      color="#18181B"
                    />
                  </View>
                  <View style={styles.postHeaderText}>
                    <Text style={styles.sectionTitle}>
                      Posting Barang untuk Disewa
                    </Text>
                    <Text style={styles.qrisSub}>
                      Barang yang diposting akan langsung muncul di Beranda
                      pengguna.
                    </Text>
                  </View>
                </View>

                <Text style={styles.inputLabel}>Nama Barang *</Text>
                <TextInput
                  value={postNama}
                  onChangeText={setPostNama}
                  placeholder="Contoh: Mesin Bor Bosch GSB 550"
                  placeholderTextColor="#94A3B8"
                  style={styles.input}
                />

                <Text style={styles.inputLabel}>Kategori Barang *</Text>
                <View style={styles.postCategoryRow}>
                  {KATEGORI_LIST.filter((kat) => kat !== "Semua").map(
                    (kat) => {
                      const selected = postKategori === kat;
                      return (
                        <Pressable
                          key={kat}
                          onPress={() => setPostKategori(kat)}
                          style={[
                            styles.filterChip,
                            selected && styles.filterChipActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.filterChipText,
                              selected && styles.filterChipTextActive,
                            ]}
                          >
                            {kat}
                          </Text>
                        </Pressable>
                      );
                    },
                  )}
                </View>
                <TextInput
                  value={postKategori}
                  onChangeText={setPostKategori}
                  placeholder="Atau ketik kategori lainnya..."
                  placeholderTextColor="#94A3B8"
                  style={[styles.input, { marginTop: 8 }]}
                />

                <View style={styles.rowTwo}>
                  <View style={styles.halfCol}>
                    <Text style={styles.inputLabel}>
                      Harga Sewa (Rp / hari) *
                    </Text>
                    <TextInput
                      value={postHargaSewa}
                      onChangeText={setPostHargaSewa}
                      keyboardType="numeric"
                      placeholder="50000"
                      placeholderTextColor="#94A3B8"
                      style={styles.input}
                    />
                  </View>

                  <View style={styles.halfCol}>
                    <Text style={styles.inputLabel}>Stok Unit *</Text>
                    <TextInput
                      value={postStok}
                      onChangeText={setPostStok}
                      keyboardType="numeric"
                      placeholder="5"
                      placeholderTextColor="#94A3B8"
                      style={styles.input}
                    />
                  </View>
                </View>

                <Text style={styles.inputLabel}>Foto Barang *</Text>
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
                        color="#64748B"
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
                        style={styles.uploadBtn}
                      >
                        <Ionicons
                          name="cloud-upload-outline"
                          size={15}
                          color="#18181B"
                        />
                        <Text style={styles.uploadBtnText}>
                          {postGambar ? "Ganti Foto" : "Pilih Foto"}
                        </Text>
                      </Pressable>
                      {!!postGambar && (
                        <Pressable
                          onPress={() => {
                            setPostGambar("");
                            setPostGambarName("");
                          }}
                          style={styles.clearUploadBtn}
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
                  placeholderTextColor="#94A3B8"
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
                  placeholderTextColor="#94A3B8"
                  style={[styles.input, styles.textArea]}
                />

                {postError && <Text style={styles.errorText}>{postError}</Text>}

                <View style={styles.postActions}>
                  <Pressable
                    onPress={resetPostForm}
                    style={styles.postResetBtn}
                  >
                    <Text style={styles.resetButtonText}>Reset</Text>
                  </Pressable>

                  <Pressable
                    disabled={isPosting}
                    onPress={() => void handlePostBarang()}
                    style={[styles.postSubmitBtn, isPosting && styles.muted]}
                  >
                    <Ionicons
                      name="checkmark-circle-outline"
                      size={18}
                      color="#FFFFFF"
                    />
                    <Text style={styles.primaryButtonText}>
                      {isPosting ? "Memposting..." : "Posting Barang"}
                    </Text>
                  </Pressable>
                </View>
              </View>
            ) : activeTab === "katalog" ? (
              <>
            <View style={styles.actionRow}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setActiveTab("posting")}
                style={({ pressed }) => [
                  styles.addButton,
                  pressed && styles.muted,
                ]}
              >
                <Ionicons name="add-circle-outline" size={20} color="#FFFFFF" />
                <Text style={styles.addButtonText}>Posting Barang</Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                onPress={() => void handleReset()}
                style={({ pressed }) => [
                  styles.resetButton,
                  pressed && styles.muted,
                ]}
              >
                <Ionicons name="trash-bin-outline" size={18} color="#18181B" />
                <Text style={styles.resetButtonText}>Hapus</Text>
              </Pressable>
            </View>

            <View style={styles.searchWrap}>
              <Ionicons name="search-outline" size={18} color="#64748B" />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Cari nama alat atau kategori..."
                placeholderTextColor="#94A3B8"
                style={styles.searchInput}
              />
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterRow}
            >
              {KATEGORI_LIST.map((kat) => {
                const active = selectedKategori === kat;
                return (
                  <Pressable
                    key={kat}
                    onPress={() => setSelectedKategori(kat)}
                    style={[
                      styles.filterChip,
                      active && styles.filterChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        active && styles.filterChipTextActive,
                      ]}
                    >
                      {kat}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={styles.listHeader}>
              <Text style={styles.sectionTitle}>Daftar Inventaris Alat</Text>
              <Text style={styles.countText}>{filteredAlat.length} item</Text>
            </View>

            {filteredAlat.length === 0 ? (
              <View style={styles.emptyBox}>
                <Ionicons name="albums-outline" size={32} color="#94A3B8" />
                <Text style={styles.emptyText}>
                  Tidak ada alat yang cocok dengan pencarian.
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
                      <Text style={styles.itemName}>{item.nama}</Text>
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
                              setFeedback(`Alat "${item.nama}" telah dihapus.`);
                            });
                          }}
                          style={styles.confirmDeleteBtn}
                        >
                          <Text style={styles.confirmDeleteText}>Ya, Hapus</Text>
                        </Pressable>
                      </View>
                    </View>
                  ) : (
                    <View style={styles.itemActions}>
                      <Pressable
                        onPress={() => openEditModal(item)}
                        style={styles.editBtn}
                      >
                        <Ionicons
                          name="create-outline"
                          size={16}
                          color="#18181B"
                        />
                        <Text style={styles.editBtnText}>Edit</Text>
                      </Pressable>

                      <Pressable
                        onPress={() => requestDelete(item)}
                        style={styles.deleteBtn}
                      >
                        <Ionicons
                          name="trash-outline"
                          size={16}
                          color="#DC2626"
                        />
                        <Text style={styles.deleteBtnText}>Hapus</Text>
                      </Pressable>
                    </View>
                  )}
                </View>
              ))
            )}
              </>
            ) : (
              <View style={styles.ordersSection}>
                <View style={styles.qrisAdminCard}>
                  <View style={styles.qrisHeaderRow}>
                    <View style={styles.qrisHeaderText}>
                      <Text style={styles.sectionTitle}>
                        Foto QRIS Pembayaran
                      </Text>
                      <Text style={styles.qrisSub}>
                        Foto ini ditampilkan ke penyewa saat melakukan sewa
                        alat.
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
                        size={36}
                        color="#64748B"
                      />
                      <Text style={styles.emptyText}>
                        Belum ada foto QRIS diunggah.
                      </Text>
                    </View>
                  )}

                  <View style={styles.actionRow}>
                    <Pressable
                      onPress={() => void handlePickQris()}
                      style={styles.addButton}
                    >
                      <Ionicons
                        name="cloud-upload-outline"
                        size={18}
                        color="#FFFFFF"
                      />
                      <Text style={styles.addButtonText}>
                        {qrisImage ? "Ganti Foto QRIS" : "Upload Foto QRIS"}
                      </Text>
                    </Pressable>
                    {qrisImage && (
                      <Pressable
                        onPress={() => {
                          void setQrisImage(null);
                          setFeedback("Foto QRIS dihapus.");
                        }}
                        style={styles.resetButton}
                      >
                        <Text style={styles.resetButtonText}>Hapus</Text>
                      </Pressable>
                    )}
                  </View>
                </View>

                <View style={styles.listHeader}>
                  <Text style={styles.sectionTitle}>Pesanan Sewa Masuk</Text>
                  <Text style={styles.countText}>
                    {pesananList.length} pesanan
                  </Text>
                </View>

                {pesananList.length === 0 ? (
                  <View style={styles.emptyBox}>
                    <Ionicons
                      name="receipt-outline"
                      size={32}
                      color="#94A3B8"
                    />
                    <Text style={styles.emptyText}>
                      Belum ada pengajuan sewa dari penyewa.
                    </Text>
                  </View>
                ) : (
                  pesananList.map((order) => (
                    <View key={order.id} style={styles.itemCard}>
                      <View style={styles.orderTopRow}>
                        <View style={styles.orderTitleWrap}>
                          <Text style={styles.itemName}>{order.alatNama}</Text>
                          <Text style={styles.orderMeta}>
                            Penyewa: {order.penyewaNama} ({order.penyewaEmail})
                          </Text>
                          <Text style={styles.orderMeta}>
                            {order.jumlah} unit × {order.hari} hari •{" "}
                            {order.createdAt}
                          </Text>
                        </View>
                        <View style={styles.orderStatusBadge}>
                          <Text style={styles.orderStatusText}>
                            {order.status}
                          </Text>
                        </View>
                      </View>

                      <Text style={styles.itemPrice}>
                        Total Bayar: Rp{" "}
                        {order.totalHarga.toLocaleString("id-ID")}
                      </Text>

                      {order.buktiBayar && (
                        <View style={styles.buktiWrap}>
                          <Text style={styles.orderMeta}>
                            Bukti Pembayaran:
                          </Text>
                          <Image
                            source={{ uri: order.buktiBayar }}
                            style={styles.buktiImage}
                            contentFit="contain"
                          />
                        </View>
                      )}

                      {order.status === "Menunggu Verifikasi" && (
                        <View style={styles.itemActions}>
                          <Pressable
                            onPress={() =>
                              void handleOrderStatus(order, "Disewa")
                            }
                            style={styles.approveBtn}
                          >
                            <Ionicons
                              name="checkmark-outline"
                              size={16}
                              color="#065F46"
                            />
                            <Text style={styles.approveBtnText}>Setujui</Text>
                          </Pressable>

                          <Pressable
                            onPress={() =>
                              void handleOrderStatus(order, "Ditolak")
                            }
                            style={styles.deleteBtn}
                          >
                            <Ionicons
                              name="close-outline"
                              size={16}
                              color="#DC2626"
                            />
                            <Text style={styles.deleteBtnText}>Tolak</Text>
                          </Pressable>
                        </View>
                      )}

                      {order.status === "Disewa" && (
                        <Pressable
                          onPress={() =>
                            void handleOrderStatus(order, "Selesai")
                          }
                          style={styles.editBtn}
                        >
                          <Ionicons
                            name="checkmark-done-outline"
                            size={16}
                            color="#18181B"
                          />
                          <Text style={styles.editBtnText}>
                            Tandai Selesai (Kembalikan Stok)
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  ))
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
                  <Ionicons name="close" size={24} color="#64748B" />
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
                      onChangeText={setHargaSewa}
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
                        color="#64748B"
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
                        style={styles.uploadBtn}
                      >
                        <Ionicons
                          name="cloud-upload-outline"
                          size={15}
                          color="#18181B"
                        />
                        <Text style={styles.uploadBtnText}>
                          {gambar ? "Ganti File" : "Pilih File"}
                        </Text>
                      </Pressable>
                      {!!gambar && (
                        <Pressable
                          onPress={() => {
                            setGambar("");
                            setGambarName("");
                          }}
                          style={styles.clearUploadBtn}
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
                  style={styles.primaryButton}
                >
                  <Text style={styles.primaryButtonText}>
                    {editingId !== null ? "Simpan Perubahan" : "Simpan Alat"}
                  </Text>
                </Pressable>
              </ScrollView>
            </View>
          </View>
        </Modal>
        <FloatingBottomNav
          activeTab={activeTab === "posting" ? "posting" : undefined}
        />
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
    paddingHorizontal: isWeb ? 40 : 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#CBD5E1",
  },
  iconButton: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: "#F8FAFC",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#CBD5E1",
  },
  logoutIconButton: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: "#FEF2F2",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#FECACA",
  },
  headerCenter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#172033",
  },
  roleBadge: {
    backgroundColor: "#F4F4F5",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  roleBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#18181B",
  },
  scrollContent: {
    paddingBottom: 112,
  },
  content: {
    width: "100%",
    maxWidth: 1100,
    alignSelf: "center",
    paddingHorizontal: isWeb ? 40 : 16,
    paddingTop: 20,
    gap: 14,
  },
  banner: {
    backgroundColor: "#18181B",
    borderRadius: 20,
    padding: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  bannerTextWrap: {
    flex: 1,
  },
  bannerTitle: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#FFFFFF",
    marginBottom: 4,
  },
  bannerSubtitle: {
    fontSize: 12,
    lineHeight: 18,
    color: "#E4E4E7",
  },
  bannerIconBox: {
    width: 58,
    height: 58,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  summaryRow: {
    flexDirection: "row",
    gap: 12,
  },
  summaryCard: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#F8FAFC",
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: "#CBD5E1",
  },
  summaryIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#F4F4F5",
    alignItems: "center",
    justifyContent: "center",
  },
  summaryNumber: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#172033",
  },
  summaryLabel: {
    fontSize: 11,
    color: "#64748B",
  },
  actionRow: {
    flexDirection: "row",
    gap: 10,
  },
  addButton: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    backgroundColor: "#18181B",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  addButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  resetButton: {
    height: 46,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: "#F4F4F5",
    borderWidth: 1,
    borderColor: "#D4D4D8",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  resetButtonText: {
    color: "#18181B",
    fontSize: 13,
    fontWeight: "700",
  },
  muted: {
    opacity: 0.75,
  },
  feedbackBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#6EE7B7",
    borderRadius: 12,
    padding: 12,
  },
  feedbackText: {
    flex: 1,
    fontSize: 13,
    color: "#065F46",
    fontWeight: "600",
  },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: "#172033",
  },
  filterRow: {
    gap: 8,
    paddingVertical: 2,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#CBD5E1",
  },
  filterChipActive: {
    backgroundColor: "#F4F4F5",
    borderColor: "#18181B",
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#64748B",
  },
  filterChipTextActive: {
    color: "#18181B",
  },
  listHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#172033",
  },
  countText: {
    fontSize: 12,
    color: "#64748B",
    fontWeight: "600",
  },
  emptyBox: {
    alignItems: "center",
    padding: 28,
    backgroundColor: "#F8FAFC",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    gap: 8,
  },
  emptyText: {
    color: "#64748B",
    fontSize: 13,
  },
  itemCard: {
    backgroundColor: "#F8FAFC",
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    gap: 10,
  },
  itemTop: {
    flexDirection: "row",
    gap: 12,
  },
  itemImage: {
    width: 78,
    height: 78,
    borderRadius: 12,
    backgroundColor: "#E2E8F0",
  },
  itemInfo: {
    flex: 1,
    justifyContent: "center",
  },
  categoryBadge: {
    alignSelf: "flex-start",
    backgroundColor: "#F4F4F5",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
    marginBottom: 4,
  },
  categoryText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#18181B",
  },
  itemName: {
    fontSize: 15,
    fontWeight: "bold",
    color: "#172033",
  },
  itemPrice: {
    fontSize: 13,
    fontWeight: "700",
    color: "#18181B",
    marginTop: 2,
  },
  itemStock: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2,
  },
  itemDesc: {
    fontSize: 12,
    lineHeight: 18,
    color: "#475569",
  },
  itemActions: {
    flexDirection: "row",
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
    paddingTop: 10,
  },
  editBtn: {
    flex: 1,
    height: 38,
    borderRadius: 10,
    backgroundColor: "#F4F4F5",
    borderWidth: 1,
    borderColor: "#D4D4D8",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  editBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#18181B",
  },
  deleteBtn: {
    flex: 1,
    height: 38,
    borderRadius: 10,
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  deleteBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#DC2626",
  },
  confirmRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: "#FECACA",
    paddingTop: 10,
  },
  confirmText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#B91C1C",
  },
  confirmActions: {
    flexDirection: "row",
    gap: 8,
  },
  cancelSmallBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: "#E2E8F0",
  },
  cancelSmallText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#334155",
  },
  confirmDeleteBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: "#DC2626",
  },
  confirmDeleteText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.5)",
    justifyContent: "center",
    padding: 16,
  },
  modalCard: {
    width: "100%",
    maxWidth: 520,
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
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#172033",
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#334155",
    marginBottom: 4,
    marginTop: 10,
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
  textArea: {
    minHeight: 80,
    textAlignVertical: "top",
  },
  rowTwo: {
    flexDirection: "row",
    gap: 10,
  },
  halfCol: {
    flex: 1,
  },
  errorText: {
    marginTop: 10,
    color: "#B91C1C",
    fontSize: 13,
    fontWeight: "600",
  },
  primaryButton: {
    height: 46,
    marginTop: 16,
    borderRadius: 12,
    backgroundColor: "#18181B",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  deniedContainer: {
    flex: 1,
    backgroundColor: "#F8FAFC",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 10,
  },
  deniedTitle: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#172033",
  },
  deniedSubtitle: {
    fontSize: 14,
    color: "#64748B",
    textAlign: "center",
  },
  uploadBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 12,
    padding: 10,
  },
  uploadPreview: {
    width: 60,
    height: 60,
    borderRadius: 10,
    backgroundColor: "#E2E8F0",
  },
  uploadPlaceholder: {
    width: 60,
    height: 60,
    borderRadius: 10,
    backgroundColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
  },
  uploadInfo: {
    flex: 1,
    gap: 6,
  },
  uploadFileName: {
    fontSize: 12,
    fontWeight: "600",
    color: "#334155",
  },
  uploadActions: {
    flexDirection: "row",
    gap: 8,
  },
  uploadBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: "#F4F4F5",
    borderWidth: 1,
    borderColor: "#D4D4D8",
  },
  uploadBtnText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#18181B",
  },
  clearUploadBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
  },
  clearUploadText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#DC2626",
  },
  tabRow: {
    flexDirection: "row",
    gap: 8,
    backgroundColor: "#F1F5F9",
    padding: 4,
    borderRadius: 12,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: "center",
  },
  tabBtnActive: {
    backgroundColor: "#FFFFFF",
  },
  tabBtnText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#64748B",
  },
  tabBtnTextActive: {
    color: "#18181B",
    fontWeight: "700",
  },
  ordersSection: {
    gap: 14,
  },
  qrisAdminCard: {
    backgroundColor: "#F8FAFC",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    gap: 12,
  },
  qrisHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  qrisHeaderText: {
    flex: 1,
  },
  qrisSub: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2,
  },
  qrisPreview: {
    width: "100%",
    height: 200,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
  },
  qrisPlaceholder: {
    height: 120,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  orderTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 10,
  },
  orderTitleWrap: {
    flex: 1,
    gap: 2,
  },
  orderMeta: {
    fontSize: 12,
    color: "#475569",
  },
  orderStatusBadge: {
    backgroundColor: "#F4F4F5",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  orderStatusText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#18181B",
  },
  buktiWrap: {
    gap: 6,
  },
  buktiImage: {
    width: "100%",
    height: 140,
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
  },
  approveBtn: {
    flex: 1,
    height: 38,
    borderRadius: 10,
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#6EE7B7",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  approveBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#065F46",
  },
  postCard: {
    backgroundColor: "#F8FAFC",
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: "#CBD5E1",
  },
  postHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 8,
  },
  postIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
  },
  postHeaderText: {
    flex: 1,
  },
  postCategoryRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 2,
  },
  postActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 18,
  },
  postResetBtn: {
    height: 46,
    paddingHorizontal: 18,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#D4D4D8",
    alignItems: "center",
    justifyContent: "center",
  },
  postSubmitBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    backgroundColor: "#18181B",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
});
