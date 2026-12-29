import Ionicons from "@expo/vector-icons/Ionicons";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import * as Battery from "expo-battery";
import * as Device from "expo-device";
import { Image } from "expo-image";
import * as Location from "expo-location";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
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
import { useAuth } from "@/contexts/AuthContexts";
import {
  getChatPreviewText,
  useChat,
  type ChatThread,
} from "@/contexts/ChatContext";
import { useSewa } from "@/contexts/SewaContext";
import {
  fetchKecamatanOptions,
  fetchKelurahanOptions,
  getKabupatenList,
  type DistrictOption,
} from "@/Data/wilayah";
import { pickImageFile } from "@/lib/imagePicker";

const isWeb = Platform.OS === "web";

type SectionKey = "pribadi" | "riwayat" | "lokasi" | "perangkat" | "baterai";
type RegionLevel = "kabupaten" | "kecamatan" | "kelurahan";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export default function ProfilScreen() {
  const insets = useSafeAreaInsets();
  const {
    action,
    error: authError,
    isAdmin,
    profile,
    role,
    session,
    signOut,
    updateProfile,
  } = useAuth();
  const { pesananList } = useSewa();
  const { getAllThreads, getAvatarForUser, refreshChat } = useChat();
  const isSigningOut = action === "signOut";

  const [openSection, setOpenSection] = useState<SectionKey | null>(null);
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [editName, setEditName] = useState("");
  const [editStatus, setEditStatus] = useState("");
  const [editCampus, setEditCampus] = useState("");
  const [editKabupaten, setEditKabupaten] = useState("");
  const [editKecamatan, setEditKecamatan] = useState("");
  const [editKelurahan, setEditKelurahan] = useState("");
  const [editAlamatDetail, setEditAlamatDetail] = useState("");
  const [kecamatanOptions, setKecamatanOptions] = useState<DistrictOption[]>(
    [],
  );
  const [kelurahanOptions, setKelurahanOptions] = useState<string[]>([]);
  const [isLoadingRegion, setIsLoadingRegion] = useState(false);
  const [activeRegionPicker, setActiveRegionPicker] =
    useState<RegionLevel | null>(null);
  const [regionSearchQuery, setRegionSearchQuery] = useState("");
  const [chatInboxVisible, setChatInboxVisible] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isUpdatingAvatar, setIsUpdatingAvatar] = useState(false);
  const [avatarMenuVisible, setAvatarMenuVisible] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [batteryLevel, setBatteryLevel] = useState(-1);
  const [batteryState, setBatteryState] = useState(
    Battery.BatteryState.UNKNOWN,
  );
  const [location, setLocation] = useState<Location.LocationObject | null>(
    null,
  );
  const [isLoadingLocation, setIsLoadingLocation] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  const userName = profile.name;
  const userEmail = session?.user.email ?? "-";
  const avatarUrl = profile.avatarUrl;
  const userStatus = profile.status;
  const userCampus = profile.campus;
  const adminThreads = useMemo(
    () => (isAdmin ? getAllThreads() : []),
    [getAllThreads, isAdmin],
  );
  const kabupatenOptions = useMemo(() => getKabupatenList(), []);
  const activeRegionOptions = useMemo(() => {
    const base =
      activeRegionPicker === "kabupaten"
        ? kabupatenOptions
        : activeRegionPicker === "kecamatan"
          ? kecamatanOptions.map((item) => item.name)
          : activeRegionPicker === "kelurahan"
            ? kelurahanOptions
            : [];
    const q = regionSearchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter((item) => item.toLowerCase().includes(q));
  }, [
    activeRegionPicker,
    kabupatenOptions,
    kecamatanOptions,
    kelurahanOptions,
    regionSearchQuery,
  ]);
  const myOrders = pesananList.filter(
    (order) => order.penyewaEmail === userEmail,
  );

  const batteryLevelLabel =
    batteryLevel < 0 ? "Tidak tersedia" : `${Math.round(batteryLevel * 100)}%`;
  const batteryStateLabel =
    batteryState === Battery.BatteryState.CHARGING
      ? "Sedang mengisi daya"
      : batteryState === Battery.BatteryState.FULL
        ? "Penuh"
        : batteryState === Battery.BatteryState.UNPLUGGED
          ? "Tidak terhubung ke daya"
          : batteryState === Battery.BatteryState.NOT_CHARGING
            ? "Tidak sedang mengisi daya"
            : "Tidak diketahui";

  useEffect(() => {
    let isMounted = true;

    async function loadBatteryInfo() {
      try {
        const [level, state] = await Promise.all([
          Battery.getBatteryLevelAsync(),
          Battery.getBatteryStateAsync(),
        ]);

        if (isMounted) {
          setBatteryLevel(level);
          setBatteryState(state);
        }
      } catch {
        if (isMounted) {
          setBatteryLevel(-1);
          setBatteryState(Battery.BatteryState.UNKNOWN);
        }
      }
    }

    void loadBatteryInfo();

    return () => {
      isMounted = false;
    };
  }, []);

  const toggleSection = (key: SectionKey) => {
    setOpenSection((prev) => (prev === key ? null : key));
  };

  async function loadKecamatanFor(kabName: string, preselectedKec?: string) {
    if (!kabName) {
      setKecamatanOptions([]);
      setKelurahanOptions([]);
      return;
    }
    setIsLoadingRegion(true);
    try {
      const districts = await fetchKecamatanOptions(kabName);
      setKecamatanOptions(districts);
      if (preselectedKec) {
        const matched = districts.find(
          (d) => d.name.toLowerCase() === preselectedKec.toLowerCase(),
        );
        if (matched) {
          const villages = await fetchKelurahanOptions(
            kabName,
            matched.id,
            matched.name,
          );
          setKelurahanOptions(villages);
        }
      }
    } finally {
      setIsLoadingRegion(false);
    }
  }

  async function loadKelurahanFor(
    kabName: string,
    kecId: string,
    kecName: string,
  ) {
    if (!kabName || !kecName) {
      setKelurahanOptions([]);
      return;
    }
    setIsLoadingRegion(true);
    try {
      const villages = await fetchKelurahanOptions(kabName, kecId, kecName);
      setKelurahanOptions(villages);
    } finally {
      setIsLoadingRegion(false);
    }
  }

  function startEditingProfile() {
    setEditName(userName);
    setEditStatus(userStatus === "-" ? "" : userStatus);
    setEditCampus(userCampus === "-" ? "" : userCampus);
    setEditKabupaten(profile.kabupaten);
    setEditKecamatan(profile.kecamatan);
    setEditKelurahan(profile.kelurahan);
    setEditAlamatDetail(profile.alamatDetail);
    setProfileError(null);
    setProfileFeedback(null);
    setIsEditingProfile(true);
    if (profile.kabupaten) {
      void loadKecamatanFor(profile.kabupaten, profile.kecamatan);
    } else {
      setKecamatanOptions([]);
      setKelurahanOptions([]);
    }
  }

  function handleSelectRegion(value: string) {
    if (activeRegionPicker === "kabupaten") {
      if (value !== editKabupaten) {
        setEditKabupaten(value);
        setEditKecamatan("");
        setEditKelurahan("");
        setKelurahanOptions([]);
        void loadKecamatanFor(value);
      }
    } else if (activeRegionPicker === "kecamatan") {
      if (value !== editKecamatan) {
        setEditKecamatan(value);
        setEditKelurahan("");
        const matched = kecamatanOptions.find((d) => d.name === value);
        void loadKelurahanFor(editKabupaten, matched?.id ?? "", value);
      }
    } else if (activeRegionPicker === "kelurahan") {
      setEditKelurahan(value);
    }
    setActiveRegionPicker(null);
    setRegionSearchQuery("");
  }

  function openAdminThreadInDetail(thread: ChatThread) {
    setChatInboxVisible(false);
    const isApi = thread.targetKey.startsWith("api-");
    router.push({
      pathname: "/detail",
      params: {
        id: String(thread.alatId),
        ...(isApi ? { source: "api", nama: thread.alatNama } : {}),
        tab: "chat",
        threadKey: thread.threadKey,
      },
    });
  }

  async function handleSaveProfile() {
    if (isSavingProfile) return;
    const cleanName = editName.trim();
    const cleanStatus = editStatus.trim();
    const cleanCampus = editCampus.trim();

    if (!cleanName) {
      setProfileError("Nama wajib diisi.");
      return;
    }

    setIsSavingProfile(true);
    setProfileError(null);
    setProfileFeedback(null);
    try {
      await updateProfile({
        name: cleanName,
        status: cleanStatus || (isAdmin ? "Admin" : "-"),
        campus: cleanCampus || "-",
        kabupaten: editKabupaten,
        kecamatan: editKecamatan,
        kelurahan: editKelurahan,
        alamatDetail: editAlamatDetail.trim(),
      });
      setIsEditingProfile(false);
      setProfileFeedback("Informasi pribadi berhasil diperbarui.");
    } catch (error: unknown) {
      setProfileError(
        error instanceof Error
          ? error.message
          : "Gagal menyimpan informasi pribadi.",
      );
    } finally {
      setIsSavingProfile(false);
    }
  }

  async function handlePickAvatar() {
    if (isUpdatingAvatar) return;
    setProfileError(null);
    setProfileFeedback(null);
    setIsUpdatingAvatar(true);
    try {
      const picked = await pickImageFile({ maxDimension: 320, quality: 0.78 });
      if (!picked) return;
      await updateProfile({ avatarUrl: picked.uri });
      setProfileFeedback("Foto profil berhasil diperbarui.");
    } catch (error: unknown) {
      setProfileError(
        error instanceof Error
          ? error.message
          : "Gagal memperbarui foto profil.",
      );
    } finally {
      setIsUpdatingAvatar(false);
    }
  }

  async function handleRemoveAvatar() {
    if (isUpdatingAvatar) return;
    setProfileError(null);
    setProfileFeedback(null);
    setIsUpdatingAvatar(true);
    try {
      await updateProfile({ avatarUrl: null });
      setProfileFeedback("Foto profil dihapus.");
    } catch (error: unknown) {
      setProfileError(
        error instanceof Error ? error.message : "Gagal menghapus foto profil.",
      );
    } finally {
      setIsUpdatingAvatar(false);
    }
  }

  async function handleGetLocation() {
    if (isLoadingLocation) return;

    setIsLoadingLocation(true);
    setLocation(null);
    setLocationError(null);

    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        setLocationError("Izin lokasi tidak diberikan.");
        return;
      }

      const currentLocation = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      setLocation(currentLocation);
    } catch (error: unknown) {
      setLocationError(
        error instanceof Error
          ? `Lokasi tidak dapat diambil: ${error.message}`
          : "Terjadi kesalahan saat mengambil lokasi.",
      );
    } finally {
      setIsLoadingLocation(false);
    }
  }

  async function handleSignOut() {
    if (isSigningOut) return;
    await signOut();
  }

  const topPadding = isWeb ? 34 : Math.max(insets.top + 18, 28);
  const bottomPadding = isWeb ? 116 : Math.max(insets.bottom + 104, 114);

  return (
    <View style={styles.outerContainer}>
      <StatusBar style="dark" />
      <View style={styles.container}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingTop: topPadding, paddingBottom: bottomPadding },
          ]}
        >
          <View style={styles.content}>
            {isAdmin && (
              <View style={styles.topActionRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Buka daftar chat user"
                  onPress={() => {
                    void refreshChat();
                    setChatInboxVisible(true);
                  }}
                  style={({ pressed }) => [
                    styles.chatIconButton,
                    pressed && styles.rowPressed,
                  ]}
                >
                  <Ionicons
                    name="chatbubbles-outline"
                    size={21}
                    color="#18181B"
                  />
                  {adminThreads.length > 0 && (
                    <View style={styles.chatIconBadge}>
                      <Text style={styles.chatIconBadgeText}>
                        {adminThreads.length > 99 ? "99+" : adminThreads.length}
                      </Text>
                    </View>
                  )}
                </Pressable>
              </View>
            )}

            <View style={styles.profileHeader}>
              <View style={styles.avatarContainer}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Ubah foto profil"
                  disabled={isUpdatingAvatar}
                  onPress={() => setAvatarMenuVisible(true)}
                  style={({ pressed }) => [
                    styles.avatarCircle,
                    pressed && styles.rowPressed,
                  ]}
                >
                  {avatarUrl ? (
                    <Image
                      source={{ uri: avatarUrl }}
                      style={styles.avatarImage}
                      contentFit="cover"
                    />
                  ) : (
                    <Text style={styles.avatarInitials}>
                      {getInitials(userName)}
                    </Text>
                  )}
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Pilih foto profil"
                  disabled={isUpdatingAvatar}
                  onPress={() => setAvatarMenuVisible(true)}
                  style={({ pressed }) => [
                    styles.avatarCameraBadge,
                    pressed && styles.rowPressed,
                  ]}
                >
                  {isUpdatingAvatar ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Ionicons name="camera" size={14} color="#FFFFFF" />
                  )}
                </Pressable>
              </View>

              <View style={styles.nameRow}>
                <Text style={styles.name}>{userName}</Text>
                <MaterialCommunityIcons
                  name="check-decagram"
                  size={20}
                  color="#18181B"
                />
              </View>
              <Text style={styles.emailSubtitle}>{userEmail}</Text>

              {profileFeedback && (
                <Text style={styles.profileSuccessText}>{profileFeedback}</Text>
              )}
              {profileError && (
                <Text accessibilityRole="alert" style={styles.errorText}>
                  {profileError}
                </Text>
              )}
            </View>

            <View style={styles.menuList}>
              <View style={styles.menuCard}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => toggleSection("pribadi")}
                  style={({ pressed }) => [
                    styles.menuRow,
                    pressed && styles.rowPressed,
                  ]}
                >
                  <View style={styles.menuLeft}>
                    <View style={styles.menuIconCircle}>
                      <Ionicons
                        name="person-outline"
                        size={19}
                        color="#18181B"
                      />
                    </View>
                    <Text style={styles.menuTitle}>Informasi Pribadi</Text>
                  </View>
                  <Ionicons
                    name={
                      openSection === "pribadi"
                        ? "chevron-down"
                        : "chevron-forward"
                    }
                    size={18}
                    color="#52525B"
                  />
                </Pressable>

                {openSection === "pribadi" && (
                  <View style={styles.accordionBody}>
                    {isEditingProfile ? (
                      <View style={styles.editProfileWrap}>
                        <Text style={styles.editLabel}>Nama</Text>
                        <TextInput
                          value={editName}
                          onChangeText={setEditName}
                          placeholder="Nama lengkap"
                          placeholderTextColor="#9CA3AF"
                          style={styles.editInput}
                        />

                        <Text style={styles.editLabel}>Status</Text>
                        <TextInput
                          value={editStatus}
                          onChangeText={setEditStatus}
                          placeholder={
                            isAdmin
                              ? "Contoh: Admin / Pengelola"
                              : "Contoh: Mahasiswa / Pekerja / Umum"
                          }
                          placeholderTextColor="#9CA3AF"
                          style={styles.editInput}
                        />

                        <Text style={styles.editLabel}>Kampus / Instansi</Text>
                        <TextInput
                          value={editCampus}
                          onChangeText={setEditCampus}
                          placeholder="Contoh: Universitas Muhammadiyah Malang"
                          placeholderTextColor="#9CA3AF"
                          style={styles.editInput}
                        />

                        <Text style={styles.editLabel}>Kabupaten / Kota</Text>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => {
                            setRegionSearchQuery("");
                            setActiveRegionPicker("kabupaten");
                          }}
                          style={({ pressed }) => [
                            styles.dropdownTrigger,
                            pressed && styles.rowPressed,
                          ]}
                        >
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.dropdownTriggerText,
                              !editKabupaten && styles.dropdownPlaceholder,
                            ]}
                          >
                            {editKabupaten || "Pilih Kabupaten / Kota"}
                          </Text>
                          <Ionicons
                            name="chevron-down"
                            size={18}
                            color="#52525B"
                          />
                        </Pressable>

                        <Text style={styles.editLabel}>Kecamatan</Text>
                        <Pressable
                          accessibilityRole="button"
                          disabled={!editKabupaten}
                          onPress={() => {
                            setRegionSearchQuery("");
                            setActiveRegionPicker("kecamatan");
                          }}
                          style={({ pressed }) => [
                            styles.dropdownTrigger,
                            !editKabupaten && styles.dropdownDisabled,
                            pressed && editKabupaten && styles.rowPressed,
                          ]}
                        >
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.dropdownTriggerText,
                              !editKecamatan && styles.dropdownPlaceholder,
                            ]}
                          >
                            {editKecamatan ||
                              (editKabupaten
                                ? "Pilih Kecamatan"
                                : "Pilih Kabupaten / Kota terlebih dahulu")}
                          </Text>
                          <Ionicons
                            name="chevron-down"
                            size={18}
                            color={!editKabupaten ? "#A1A1AA" : "#52525B"}
                          />
                        </Pressable>

                        <Text style={styles.editLabel}>Kelurahan / Desa</Text>
                        <Pressable
                          accessibilityRole="button"
                          disabled={!editKecamatan}
                          onPress={() => {
                            setRegionSearchQuery("");
                            setActiveRegionPicker("kelurahan");
                          }}
                          style={({ pressed }) => [
                            styles.dropdownTrigger,
                            !editKecamatan && styles.dropdownDisabled,
                            pressed && editKecamatan && styles.rowPressed,
                          ]}
                        >
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.dropdownTriggerText,
                              !editKelurahan && styles.dropdownPlaceholder,
                            ]}
                          >
                            {editKelurahan ||
                              (editKecamatan
                                ? "Pilih Kelurahan / Desa"
                                : "Pilih Kecamatan terlebih dahulu")}
                          </Text>
                          <Ionicons
                            name="chevron-down"
                            size={18}
                            color={!editKecamatan ? "#A1A1AA" : "#52525B"}
                          />
                        </Pressable>

                        <Text style={styles.editLabel}>
                          Detail Alamat (Jalan / RT-RW / No. Rumah)
                        </Text>
                        <TextInput
                          value={editAlamatDetail}
                          onChangeText={setEditAlamatDetail}
                          placeholder="Contoh: Jl. Raya Tlogomas No. 246, RT 02/RW 04"
                          placeholderTextColor="#9CA3AF"
                          multiline
                          style={[styles.editInput, styles.editTextArea]}
                        />

                        <View style={styles.infoItem}>
                          <Text style={styles.label}>Email</Text>
                          <Text style={styles.value}>{userEmail}</Text>
                        </View>
                        <View style={[styles.infoItem, styles.infoItemLast]}>
                          <Text style={styles.label}>Peran Akses (Role)</Text>
                          <Text style={styles.value}>
                            {role === "admin"
                              ? "Admin (Kelola Katalog)"
                              : "User (Penyewa)"}
                          </Text>
                        </View>

                        <View style={styles.editActionRow}>
                          <Pressable
                            accessibilityRole="button"
                            disabled={isSavingProfile}
                            onPress={() => {
                              setIsEditingProfile(false);
                              setProfileError(null);
                            }}
                            style={({ pressed }) => [
                              styles.editCancelBtn,
                              pressed && styles.rowPressed,
                            ]}
                          >
                            <Text style={styles.editCancelText}>Batal</Text>
                          </Pressable>

                          <Pressable
                            accessibilityRole="button"
                            disabled={isSavingProfile}
                            onPress={() => void handleSaveProfile()}
                            style={({ pressed }) => [
                              styles.editSaveBtn,
                              (pressed || isSavingProfile) &&
                              styles.actionButtonMuted,
                            ]}
                          >
                            {isSavingProfile ? (
                              <ActivityIndicator color="#FFFFFF" size="small" />
                            ) : (
                              <Text style={styles.actionButtonText}>
                                Simpan Perubahan
                              </Text>
                            )}
                          </Pressable>
                        </View>
                      </View>
                    ) : (
                      <>
                        <View style={styles.infoItem}>
                          <Text style={styles.label}>Nama</Text>
                          <Text style={styles.value}>{userName}</Text>
                        </View>
                        <View style={styles.infoItem}>
                          <Text style={styles.label}>Email</Text>
                          <Text style={styles.value}>{userEmail}</Text>
                        </View>
                        <View style={styles.infoItem}>
                          <Text style={styles.label}>Status</Text>
                          <Text style={styles.value}>{userStatus}</Text>
                        </View>
                        <View style={styles.infoItem}>
                          <Text style={styles.label}>Kampus</Text>
                          <Text style={styles.value}>{userCampus}</Text>
                        </View>
                        <View style={styles.infoItem}>
                          <Text style={styles.label}>Kabupaten / Kota</Text>
                          <Text style={styles.value}>
                            {profile.kabupaten || "-"}
                          </Text>
                        </View>
                        <View style={styles.infoItem}>
                          <Text style={styles.label}>Kecamatan</Text>
                          <Text style={styles.value}>
                            {profile.kecamatan || "-"}
                          </Text>
                        </View>
                        <View style={styles.infoItem}>
                          <Text style={styles.label}>Kelurahan / Desa</Text>
                          <Text style={styles.value}>
                            {profile.kelurahan || "-"}
                          </Text>
                        </View>
                        <View style={styles.infoItem}>
                          <Text style={styles.label}>Alamat Lengkap</Text>
                          <Text style={styles.value}>
                            {[
                              profile.alamatDetail,
                              profile.kelurahan,
                              profile.kecamatan,
                              profile.kabupaten,
                            ]
                              .filter(Boolean)
                              .join(", ") || "-"}
                          </Text>
                        </View>
                        <View style={[styles.infoItem, styles.infoItemLast]}>
                          <Text style={styles.label}>Peran Akses (Role)</Text>
                          <Text style={styles.value}>
                            {role === "admin"
                              ? "Admin (Kelola Katalog)"
                              : "User (Penyewa)"}
                          </Text>
                        </View>

                        <Pressable
                          accessibilityRole="button"
                          onPress={startEditingProfile}
                          style={({ pressed }) => [
                            styles.actionButton,
                            pressed && styles.rowPressed,
                          ]}
                        >
                          <Ionicons
                            name="create-outline"
                            size={17}
                            color="#FFFFFF"
                          />
                          <Text style={styles.actionButtonText}>
                            Edit Informasi Pribadi
                          </Text>
                        </Pressable>
                      </>
                    )}
                  </View>
                )}
              </View>

              {!isAdmin && (
                <View style={styles.menuCard}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => toggleSection("riwayat")}
                    style={({ pressed }) => [
                      styles.menuRow,
                      pressed && styles.rowPressed,
                    ]}
                  >
                    <View style={styles.menuLeft}>
                      <View style={styles.menuIconCircle}>
                        <Ionicons
                          name="pricetag-outline"
                          size={19}
                          color="#18181B"
                        />
                      </View>
                      <Text style={styles.menuTitle}>
                        Riwayat Sewa ({myOrders.length})
                      </Text>
                    </View>
                    <Ionicons
                      name={
                        openSection === "riwayat"
                          ? "chevron-down"
                          : "chevron-forward"
                      }
                      size={18}
                      color="#52525B"
                    />
                  </Pressable>

                  {openSection === "riwayat" && (
                    <View style={styles.accordionBody}>
                      {myOrders.length === 0 ? (
                        <Text style={styles.helperDescription}>
                          Belum ada pengajuan sewa alat.
                        </Text>
                      ) : (
                        myOrders.map((order, idx) => (
                          <View
                            key={order.id}
                            style={[
                              styles.infoItem,
                              idx === myOrders.length - 1 &&
                              styles.infoItemLast,
                            ]}
                          >
                            <Text style={styles.value}>{order.alatNama}</Text>
                            <Text style={styles.label}>
                              {order.jumlah} unit × {order.hari} hari • Rp{" "}
                              {order.totalHarga.toLocaleString("id-ID")}
                            </Text>
                            <Text style={styles.orderStatusLabel}>
                              Status: {order.status}
                            </Text>
                          </View>
                        ))
                      )}

                      <Pressable
                        accessibilityRole="button"
                        onPress={() => router.replace("/pesanan")}
                        style={styles.inlineLinkBtn}
                      >
                        <Text style={styles.inlineLinkText}>
                          Buka Halaman Sewa
                        </Text>
                        <Ionicons
                          name="arrow-forward"
                          size={14}
                          color="#18181B"
                        />
                      </Pressable>
                    </View>
                  )}
                </View>
              )}

              <View style={styles.menuCard}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => toggleSection("lokasi")}
                  style={({ pressed }) => [
                    styles.menuRow,
                    pressed && styles.rowPressed,
                  ]}
                >
                  <View style={styles.menuLeft}>
                    <View style={styles.menuIconCircle}>
                      <Ionicons
                        name="location-outline"
                        size={19}
                        color="#18181B"
                      />
                    </View>
                    <Text style={styles.menuTitle}>Lokasi Saat Ini</Text>
                  </View>
                  <Ionicons
                    name={
                      openSection === "lokasi"
                        ? "chevron-down"
                        : "chevron-forward"
                    }
                    size={18}
                    color="#52525B"
                  />
                </Pressable>

                {openSection === "lokasi" && (
                  <View style={styles.accordionBody}>
                    <Text style={styles.helperDescription}>
                      Lokasi hanya diambil saat Anda menekan tombol.
                    </Text>

                    {location && (
                      <>
                        <View style={styles.infoItem}>
                          <Text style={styles.label}>Latitude</Text>
                          <Text style={styles.value}>
                            {location.coords.latitude.toFixed(6)}
                          </Text>
                        </View>
                        <View style={styles.infoItem}>
                          <Text style={styles.label}>Longitude</Text>
                          <Text style={styles.value}>
                            {location.coords.longitude.toFixed(6)}
                          </Text>
                        </View>
                      </>
                    )}

                    {locationError && (
                      <Text accessibilityRole="alert" style={styles.errorText}>
                        {locationError}
                      </Text>
                    )}

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Ambil lokasi saat ini"
                      disabled={isLoadingLocation}
                      onPress={() => void handleGetLocation()}
                      style={({ pressed }) => [
                        styles.actionButton,
                        (pressed || isLoadingLocation) &&
                        styles.actionButtonMuted,
                      ]}
                    >
                      {isLoadingLocation ? (
                        <ActivityIndicator color="#FFFFFF" size="small" />
                      ) : (
                        <>
                          <Ionicons
                            name="location-outline"
                            size={18}
                            color="#FFFFFF"
                          />
                          <Text style={styles.actionButtonText}>
                            {location ? "Perbarui Lokasi" : "Ambil Lokasi"}
                          </Text>
                        </>
                      )}
                    </Pressable>
                  </View>
                )}
              </View>

              <View style={styles.menuCard}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => toggleSection("perangkat")}
                  style={({ pressed }) => [
                    styles.menuRow,
                    pressed && styles.rowPressed,
                  ]}
                >
                  <View style={styles.menuLeft}>
                    <View style={styles.menuIconCircle}>
                      <Ionicons
                        name="phone-portrait-outline"
                        size={19}
                        color="#18181B"
                      />
                    </View>
                    <Text style={styles.menuTitle}>Informasi Perangkat</Text>
                  </View>
                  <Ionicons
                    name={
                      openSection === "perangkat"
                        ? "chevron-down"
                        : "chevron-forward"
                    }
                    size={18}
                    color="#52525B"
                  />
                </Pressable>

                {openSection === "perangkat" && (
                  <View style={styles.accordionBody}>
                    <View style={styles.infoItem}>
                      <Text style={styles.label}>Produsen</Text>
                      <Text style={styles.value}>
                        {Device.manufacturer ?? "Tidak diketahui"}
                      </Text>
                    </View>
                    <View style={styles.infoItem}>
                      <Text style={styles.label}>Model</Text>
                      <Text style={styles.value}>
                        {Device.modelName ?? "Tidak diketahui"}
                      </Text>
                    </View>
                    <View style={[styles.infoItem, styles.infoItemLast]}>
                      <Text style={styles.label}>Sistem Operasi</Text>
                      <Text style={styles.value}>
                        {`${Platform.OS} ${Device.osVersion ?? ""}`.trim()}
                      </Text>
                    </View>
                  </View>
                )}
              </View>

              <View style={styles.menuCard}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => toggleSection("baterai")}
                  style={({ pressed }) => [
                    styles.menuRow,
                    pressed && styles.rowPressed,
                  ]}
                >
                  <View style={styles.menuLeft}>
                    <View style={styles.menuIconCircle}>
                      <Ionicons
                        name="battery-half-outline"
                        size={19}
                        color="#18181B"
                      />
                    </View>
                    <Text style={styles.menuTitle}>Status Baterai</Text>
                  </View>
                  <Ionicons
                    name={
                      openSection === "baterai"
                        ? "chevron-down"
                        : "chevron-forward"
                    }
                    size={18}
                    color="#52525B"
                  />
                </Pressable>

                {openSection === "baterai" && (
                  <View style={styles.accordionBody}>
                    <View style={styles.infoItem}>
                      <Text style={styles.label}>Level Baterai</Text>
                      <Text style={styles.value}>{batteryLevelLabel}</Text>
                    </View>
                    <View style={[styles.infoItem, styles.infoItemLast]}>
                      <Text style={styles.label}>Status Pengisian</Text>
                      <Text style={styles.value}>{batteryStateLabel}</Text>
                    </View>
                  </View>
                )}
              </View>

              {isAdmin && (
                <View style={styles.menuCard}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => router.push("/admin")}
                    style={({ pressed }) => [
                      styles.menuRow,
                      pressed && styles.rowPressed,
                    ]}
                  >
                    <View style={styles.menuLeft}>
                      <View style={styles.menuIconCircle}>
                        <Ionicons
                          name="shield-checkmark-outline"
                          size={19}
                          color="#18181B"
                        />
                      </View>
                      <Text style={styles.menuTitle}>Panel Admin</Text>
                    </View>
                    <Ionicons
                      name="chevron-forward"
                      size={18}
                      color="#52525B"
                    />
                  </Pressable>
                </View>
              )}

              <View style={styles.menuCard}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Keluar dari akun"
                  disabled={action !== null}
                  onPress={() => void handleSignOut()}
                  style={({ pressed }) => [
                    styles.menuRow,
                    (pressed || action !== null) && styles.rowPressed,
                  ]}
                >
                  <View style={styles.menuLeft}>
                    <View style={styles.menuIconCircle}>
                      {isSigningOut ? (
                        <ActivityIndicator size="small" color="#18181B" />
                      ) : (
                        <Ionicons
                          name="log-out-outline"
                          size={19}
                          color="#18181B"
                        />
                      )}
                    </View>
                    <Text style={styles.menuTitle}>
                      {isSigningOut ? "Sedang Keluar..." : "Keluar"}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#52525B" />
                </Pressable>
              </View>
            </View>

            {authError && (
              <Text accessibilityRole="alert" style={styles.errorText}>
                {authError}
              </Text>
            )}
          </View>
        </ScrollView>

        <FloatingBottomNav activeTab="profil" />

        <Modal
          visible={activeRegionPicker !== null}
          transparent
          animationType="fade"
          onRequestClose={() => setActiveRegionPicker(null)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>
                  {activeRegionPicker === "kabupaten"
                    ? "Pilih Kabupaten / Kota"
                    : activeRegionPicker === "kecamatan"
                      ? `Kecamatan (${editKabupaten})`
                      : `Kelurahan / Desa (${editKecamatan})`}
                </Text>
                <Pressable onPress={() => setActiveRegionPicker(null)}>
                  <Ionicons name="close" size={22} color="#52525B" />
                </Pressable>
              </View>

              <View style={styles.modalSearchBox}>
                <Ionicons name="search-outline" size={18} color="#71717A" />
                <TextInput
                  value={regionSearchQuery}
                  onChangeText={setRegionSearchQuery}
                  placeholder="Cari wilayah..."
                  placeholderTextColor="#9CA3AF"
                  style={styles.modalSearchInput}
                />
              </View>

              <FlatList
                data={activeRegionOptions}
                keyExtractor={(item) => item}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                style={styles.modalListScroll}
                ListEmptyComponent={
                  isLoadingRegion ? (
                    <View style={styles.inboxEmptyBox}>
                      <ActivityIndicator size="small" color="#18181B" />
                      <Text style={styles.modalEmptyText}>
                        Memuat daftar wilayah...
                      </Text>
                    </View>
                  ) : (
                    <Text style={styles.modalEmptyText}>
                      Wilayah tidak ditemukan.
                    </Text>
                  )
                }
                renderItem={({ item }) => {
                  const isSelected =
                    (activeRegionPicker === "kabupaten" &&
                      item === editKabupaten) ||
                    (activeRegionPicker === "kecamatan" &&
                      item === editKecamatan) ||
                    (activeRegionPicker === "kelurahan" &&
                      item === editKelurahan);
                  return (
                    <Pressable
                      onPress={() => handleSelectRegion(item)}
                      style={({ pressed }) => [
                        styles.regionOptionRow,
                        isSelected && styles.regionOptionRowSelected,
                        pressed && styles.rowPressed,
                      ]}
                    >
                      <Text
                        style={[
                          styles.regionOptionText,
                          isSelected && styles.regionOptionTextSelected,
                        ]}
                      >
                        {item}
                      </Text>
                      {isSelected && (
                        <Ionicons
                          name="checkmark"
                          size={18}
                          color="#FFFFFF"
                        />
                      )}
                    </Pressable>
                  );
                }}
              />
            </View>
          </View>
        </Modal>

        <Modal
          visible={avatarMenuVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setAvatarMenuVisible(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.avatarMenuCard}>
              <Text style={styles.modalTitle}>Foto Profil</Text>

              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setAvatarMenuVisible(false);
                  void handlePickAvatar();
                }}
                style={({ pressed }) => [
                  styles.avatarMenuBtn,
                  pressed && styles.rowPressed,
                ]}
              >
                <Ionicons name="image-outline" size={18} color="#18181B" />
                <Text style={styles.avatarMenuBtnText}>Ganti Foto</Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                disabled={!avatarUrl}
                onPress={() => {
                  setAvatarMenuVisible(false);
                  void handleRemoveAvatar();
                }}
                style={({ pressed }) => [
                  styles.avatarMenuDeleteBtn,
                  !avatarUrl && styles.actionButtonMuted,
                  pressed && styles.rowPressed,
                ]}
              >
                <Ionicons name="trash-outline" size={18} color="#DC2626" />
                <Text style={styles.avatarMenuDeleteText}>Hapus Foto</Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                onPress={() => setAvatarMenuVisible(false)}
                style={styles.avatarMenuCancelBtn}
              >
                <Text style={styles.avatarMenuCancelText}>Batal</Text>
              </Pressable>
            </View>
          </View>
        </Modal>

        <Modal
          visible={chatInboxVisible}
          transparent
          animationType="slide"
          onRequestClose={() => setChatInboxVisible(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <View>
                  <Text style={styles.modalTitle}>Chat User Masuk</Text>
                  <Text style={styles.modalSubtitle}>
                    {adminThreads.length} percakapan aktif
                  </Text>
                </View>
                <Pressable onPress={() => setChatInboxVisible(false)}>
                  <Ionicons name="close" size={22} color="#52525B" />
                </Pressable>
              </View>

              <ScrollView
                showsVerticalScrollIndicator={false}
                style={styles.modalListScroll}
              >
                {adminThreads.length === 0 ? (
                  <View style={styles.inboxEmptyBox}>
                    <Ionicons
                      name="chatbubbles-outline"
                      size={32}
                      color="#A1A1AA"
                    />
                    <Text style={styles.modalEmptyText}>
                      Belum ada pesan chat dari pengguna.
                    </Text>
                  </View>
                ) : (
                  adminThreads.map((thread) => {
                    const userAvatar = getAvatarForUser(
                      thread.threadUserId,
                      thread.threadUserEmail,
                    );
                    return (
                      <Pressable
                        key={`${thread.targetKey}-${thread.threadKey}`}
                        onPress={() => openAdminThreadInDetail(thread)}
                        style={({ pressed }) => [
                          styles.inboxThreadRow,
                          pressed && styles.rowPressed,
                        ]}
                      >
                        <View style={styles.inboxAvatar}>
                          {userAvatar ? (
                            <Image
                              source={{ uri: userAvatar }}
                              style={styles.avatarImage}
                              contentFit="cover"
                            />
                          ) : (
                            <Text style={styles.inboxAvatarText}>
                              {getInitials(thread.threadUserName)}
                            </Text>
                          )}
                        </View>

                        <View style={styles.inboxThreadBody}>
                          <View style={styles.inboxThreadTop}>
                            <Text
                              numberOfLines={1}
                              style={styles.inboxThreadName}
                            >
                              {thread.threadUserName}
                            </Text>
                            <Text style={styles.inboxThreadTime}>
                              {thread.lastMessage.timeLabel}
                            </Text>
                          </View>

                          <Text
                            numberOfLines={1}
                            style={styles.inboxThreadTool}
                          >
                            {thread.alatNama}
                          </Text>

                          <View style={styles.inboxThreadBottom}>
                            <Text
                              numberOfLines={1}
                              style={styles.inboxThreadPreview}
                            >
                              {thread.lastMessage.senderRole === "admin"
                                ? `Anda: ${getChatPreviewText(thread.lastMessage)}`
                                : getChatPreviewText(thread.lastMessage)}
                            </Text>
                            <View style={styles.inboxCountBadge}>
                              <Text style={styles.inboxCountText}>
                                {thread.messages.length}
                              </Text>
                            </View>
                          </View>
                        </View>
                      </Pressable>
                    );
                  })
                )}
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
    backgroundColor: "#F9F9FB",
    alignItems: "center",
  },
  container: {
    flex: 1,
    width: "100%",
    maxWidth: isWeb ? 1600 : 900,
    backgroundColor: "#F9F9FB",
    overflow: "hidden",
  },
  scrollContent: {
    width: "100%",
  },
  content: {
    width: "100%",
    maxWidth: 680,
    alignSelf: "center",
    paddingHorizontal: isWeb ? 32 : 18,
  },
  topActionRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    marginBottom: 8,
  },
  chatIconButton: {
    width: 44,
    height: 44,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.06)",
    boxShadow: "0px 6px 16px rgba(24, 24, 27, 0.08)",
    elevation: 3,
  },
  chatIconBadge: {
    position: "absolute",
    top: -3,
    right: -3,
    minWidth: 18,
    height: 18,
    borderRadius: 999,
    paddingHorizontal: 4,
    backgroundColor: "#18181B",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: "#FFFFFF",
  },
  chatIconBadgeText: {
    color: "#FFFFFF",
    fontSize: 9.5,
    fontWeight: "800",
  },
  profileHeader: {
    alignItems: "center",
    marginBottom: 26,
  },
  avatarContainer: {
    position: "relative",
    width: 96,
    height: 96,
    marginBottom: 14,
  },
  avatarCircle: {
    width: 96,
    height: 96,
    borderRadius: 999,
    backgroundColor: "#18181B",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    boxShadow: "0px 8px 22px rgba(24, 24, 27, 0.06)",
    elevation: 2,
  },
  avatarImage: {
    width: "100%",
    height: "100%",
  },
  avatarInitials: {
    fontSize: 30,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  avatarCameraBadge: {
    position: "absolute",
    right: -2,
    bottom: 0,
    width: 30,
    height: 30,
    borderRadius: 999,
    backgroundColor: "#18181B",
    borderWidth: 2,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "0px 3px 8px rgba(24, 24, 27, 0.16)",
    elevation: 3,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  name: {
    fontSize: isWeb ? 23 : 21,
    fontWeight: "700",
    color: "#18181B",
    textAlign: "center",
    letterSpacing: -0.3,
  },
  avatarActionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 12,
  },
  avatarActionPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.08)",
    boxShadow: "0px 4px 12px rgba(24, 24, 27, 0.05)",
  },
  avatarActionText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#18181B",
  },
  avatarRemovePill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "#FEF2F2",
  },
  avatarRemoveText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#B91C1C",
  },
  profileSuccessText: {
    marginTop: 10,
    color: "#15803D",
    fontSize: 12.5,
    fontWeight: "600",
    textAlign: "center",
  },
  editProfileWrap: {
    paddingTop: 6,
  },
  editLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#27272A",
    marginTop: 10,
    marginBottom: 5,
  },
  editInput: {
    minHeight: 44,
    backgroundColor: "#F9F9FB",
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.1)",
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 9,
    fontSize: 14,
    color: "#18181B",
  },
  editActionRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 14,
  },
  editCancelBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 999,
    backgroundColor: "#F4F4F5",
    alignItems: "center",
    justifyContent: "center",
  },
  editCancelText: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#18181B",
  },
  editSaveBtn: {
    flex: 1.4,
    minHeight: 44,
    borderRadius: 999,
    backgroundColor: "#18181B",
    alignItems: "center",
    justifyContent: "center",
  },
  emailSubtitle: {
    fontSize: 13.5,
    color: "#71717A",
    marginTop: 4,
    textAlign: "center",
  },
  menuList: {
    gap: 11,
  },
  menuCard: {
    width: "100%",
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.04)",
    boxShadow: "0px 4px 16px rgba(24, 24, 27, 0.035)",
    elevation: 1,
    overflow: "hidden",
  },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  rowPressed: {
    opacity: 0.75,
  },
  menuLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    flex: 1,
    minWidth: 0,
  },
  menuIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 999,
    backgroundColor: "#F9F9FB",
    borderWidth: 1,
    borderColor: "#F1F1F4",
    alignItems: "center",
    justifyContent: "center",
  },
  menuTitle: {
    fontSize: 15,
    fontWeight: "500",
    color: "#18181B",
    flexShrink: 1,
  },
  accordionBody: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    borderTopWidth: 1,
    borderTopColor: "#F4F4F5",
    backgroundColor: "#FFFFFF",
  },
  helperDescription: {
    color: "#71717A",
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 12,
  },
  infoItem: {
    borderBottomWidth: 1,
    borderBottomColor: "#F4F4F5",
    paddingVertical: 11,
  },
  infoItemLast: {
    borderBottomWidth: 0,
    paddingBottom: 2,
  },
  label: {
    fontSize: 11.5,
    color: "#71717A",
    marginBottom: 3,
  },
  value: {
    fontSize: 14,
    fontWeight: "600",
    color: "#18181B",
  },
  orderStatusLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#18181B",
    marginTop: 2,
  },
  inlineLinkBtn: {
    marginTop: 12,
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: "#F4F4F5",
  },
  inlineLinkText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#18181B",
  },
  errorText: {
    marginTop: 12,
    color: "#B91C1C",
    fontSize: 13,
  },
  actionButton: {
    minHeight: 44,
    marginTop: 14,
    borderRadius: 999,
    backgroundColor: "#18181B",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  actionButtonMuted: {
    opacity: 0.7,
  },
  actionButtonText: {
    color: "#FFFFFF",
    fontSize: 13.5,
    fontWeight: "700",
  },
  editTextArea: {
    minHeight: 76,
    textAlignVertical: "top",
    paddingTop: 10,
  },
  dropdownTrigger: {
    minHeight: 46,
    backgroundColor: "#F9F9FB",
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.1)",
    borderRadius: 14,
    paddingHorizontal: 13,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  dropdownDisabled: {
    backgroundColor: "#F4F4F5",
    opacity: 0.72,
  },
  dropdownTriggerText: {
    flex: 1,
    fontSize: 14,
    color: "#18181B",
    fontWeight: "500",
  },
  dropdownPlaceholder: {
    color: "#9CA3AF",
    fontWeight: "400",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(24, 24, 27, 0.48)",
    justifyContent: "center",
    padding: 18,
  },
  modalCard: {
    width: "100%",
    maxWidth: 460,
    maxHeight: "82%",
    alignSelf: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.06)",
    boxShadow: "0px 18px 40px rgba(24, 24, 27, 0.18)",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#18181B",
  },
  modalSubtitle: {
    fontSize: 12,
    color: "#71717A",
    marginTop: 2,
  },
  modalSearchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#F7F5F4",
    borderRadius: 14,
    paddingHorizontal: 12,
    minHeight: 44,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.08)",
  },
  modalSearchInput: {
    flex: 1,
    fontSize: 14,
    color: "#18181B",
    paddingVertical: 8,
  },
  modalListScroll: {
    maxHeight: 360,
  },
  modalEmptyText: {
    fontSize: 13,
    color: "#71717A",
    textAlign: "center",
    paddingVertical: 18,
  },
  regionOptionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    marginBottom: 6,
    backgroundColor: "#F9F9FB",
  },
  regionOptionRowSelected: {
    backgroundColor: "#18181B",
  },
  regionOptionText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#18181B",
  },
  regionOptionTextSelected: {
    color: "#FFFFFF",
    fontWeight: "700",
  },
  inboxEmptyBox: {
    alignItems: "center",
    paddingVertical: 24,
    gap: 6,
  },
  inboxThreadRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#F4F4F5",
  },
  inboxAvatar: {
    width: 44,
    height: 44,
    borderRadius: 999,
    backgroundColor: "#18181B",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  inboxAvatarText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
  },
  inboxThreadBody: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  inboxThreadTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  inboxThreadName: {
    flex: 1,
    fontSize: 14,
    fontWeight: "800",
    color: "#18181B",
  },
  inboxThreadTime: {
    fontSize: 11,
    color: "#71717A",
  },
  inboxThreadTool: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#52525B",
  },
  inboxThreadBottom: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginTop: 2,
  },
  inboxThreadPreview: {
    flex: 1,
    fontSize: 12.5,
    color: "#71717A",
  },
  inboxCountBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 999,
    paddingHorizontal: 6,
    backgroundColor: "#18181B",
    alignItems: "center",
    justifyContent: "center",
  },
  inboxCountText: {
    color: "#FFFFFF",
    fontSize: 10.5,
    fontWeight: "800",
  },
  avatarMenuCard: {
    width: "100%",
    maxWidth: 340,
    alignSelf: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 18,
    gap: 10,
  },
  avatarMenuBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 13,
    borderRadius: 12,
    backgroundColor: "#F4F4F5",
  },
  avatarMenuBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#18181B",
  },
  avatarMenuDeleteBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 13,
    borderRadius: 12,
    backgroundColor: "#FEF2F2",
  },
  avatarMenuDeleteText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#DC2626",
  },
  avatarMenuCancelBtn: {
    alignItems: "center",
    paddingVertical: 10,
  },
  avatarMenuCancelText: {
    fontSize: 13.5,
    fontWeight: "600",
    color: "#71717A",
  },
});
