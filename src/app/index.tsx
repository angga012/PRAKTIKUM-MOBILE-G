import Ionicons from "@expo/vector-icons/Ionicons";
import { Image } from "expo-image";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { type ComponentRef, useEffect, useMemo, useRef, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import AlatCard from "../components/AlatCard";
import FloatingBottomNav from "../components/FloatingBottomNav";
import { useAlat } from "../contexts/AlatContext";
import { useAuth } from "../contexts/AuthContexts";
import { useFavorites } from "../contexts/FavoritesContext";
import { getApiTools } from "../Data/api";
import { styles } from "../Styles/styles";
import type { ApiTool } from "../Types/api";

type SortOption = "default" | "priceAsc" | "priceDesc" | "stockDesc";

const DEFAULT_CATEGORIES = [
  "Semua",
  "Peralatan Listrik",
  "Peralatan Kerja",
  "Alat Berat Ringan",
];

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 11) return "Selamat Pagi!";
  if (hour < 15) return "Selamat Siang!";
  if (hour < 18) return "Selamat Sore!";
  return "Selamat Malam!";
}

function getCategoryIcon(
  category: string,
): keyof typeof Ionicons.glyphMap {
  const normalized = category.toLowerCase();
  if (normalized === "semua") return "grid-outline";
  if (normalized.includes("listrik")) return "flash-outline";
  if (normalized.includes("kerja")) return "hammer-outline";
  if (normalized.includes("berat")) return "construct-outline";
  return "cube-outline";
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { isAdmin, session } = useAuth();
  const { alatList } = useAlat();
  const { isAlatLiked, toggleAlatLike, isApiToolLiked, toggleApiToolLike } =
    useFavorites();
  const scrollViewRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [catalogOffsetY, setCatalogOffsetY] = useState(0);

  const userName =
    (typeof session?.user.user_metadata?.name === "string" &&
      session.user.user_metadata.name.trim()) ||
    (isAdmin ? "Admin" : "Pengguna");
  const avatarUrl =
    typeof session?.user.user_metadata?.avatar_url === "string" &&
    session.user.user_metadata.avatar_url.trim().length > 0
      ? session.user.user_metadata.avatar_url.trim()
      : null;

  const { width } = useWindowDimensions();
  const isWeb = Platform.OS === "web";
  const mobileCardWidth = Math.max(140, (width - 32 - 12) / 2);
  const itemWidth = !isWeb ? mobileCardWidth : "48.5%";

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("Semua");
  const [sortOption, setSortOption] = useState<SortOption>("default");
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [filterModalVisible, setFilterModalVisible] = useState(false);

  const [alatApi, setAlatApi] = useState<ApiTool[]>([]);
  const [memuatApi, setMemuatApi] = useState(true);
  const [errorApi, setErrorApi] = useState<string | null>(null);
  const [percobaanMuat, setPercobaanMuat] = useState(0);

  const categories = useMemo(() => {
    const extra = alatList
      .map((item) => item.kategori.trim())
      .filter((cat) => cat.length > 0 && !DEFAULT_CATEGORIES.includes(cat));
    return [...DEFAULT_CATEGORIES, ...Array.from(new Set(extra))];
  }, [alatList]);

  const filteredAlat = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = alatList.filter((item) => {
      const matchCategory =
        selectedCategory === "Semua" || item.kategori === selectedCategory;
      const matchStock = !onlyAvailable || item.stok > 0;
      const matchQuery =
        !q ||
        item.nama.toLowerCase().includes(q) ||
        item.kategori.toLowerCase().includes(q) ||
        item.deskripsi.toLowerCase().includes(q);
      return matchCategory && matchStock && matchQuery;
    });

    if (sortOption === "priceAsc") {
      return [...list].sort((a, b) => a.hargaSewa - b.hargaSewa);
    }
    if (sortOption === "priceDesc") {
      return [...list].sort((a, b) => b.hargaSewa - a.hargaSewa);
    }
    if (sortOption === "stockDesc") {
      return [...list].sort((a, b) => b.stok - a.stok);
    }
    return list;
  }, [alatList, onlyAvailable, searchQuery, selectedCategory, sortOption]);

  const filteredApiAlat = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return alatApi;
    return alatApi.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q),
    );
  }, [alatApi, searchQuery]);

  const jumlahAlat = alatList.length;
  const totalUnitSiap = useMemo(
    () => alatList.reduce((sum, item) => sum + Math.max(0, item.stok), 0),
    [alatList],
  );
  const hasActiveFilter =
    searchQuery.trim().length > 0 ||
    selectedCategory !== "Semua" ||
    sortOption !== "default" ||
    onlyAvailable;

  useEffect(() => {
    let masihTerpasang = true;

    setMemuatApi(true);
    setErrorApi(null);

    getApiTools()
      .then((tools) => {
        if (masihTerpasang) {
          setAlatApi(tools);
        }
      })
      .catch((error: unknown) => {
        if (masihTerpasang) {
          setErrorApi(
            error instanceof Error
              ? error.message
              : "Terjadi kesalahan saat mengambil data API.",
          );
        }
      })
      .finally(() => {
        if (masihTerpasang) {
          setMemuatApi(false);
        }
      });

    return () => {
      masihTerpasang = false;
    };
  }, [percobaanMuat]);

  const handleDetail = (id: number) => {
    router.replace({
      pathname: "/detail",
      params: {
        id: id.toString(),
      },
    });
  };

  const handleProfil = () => {
    router.push("/profil");
  };

  const handleExplorePress = () => {
    scrollViewRef.current?.scrollTo({
      y: Math.max(0, catalogOffsetY - 16),
      animated: true,
    });
  };

  const handleResetFilters = () => {
    setSearchQuery("");
    setSelectedCategory("Semua");
    setSortOption("default");
    setOnlyAvailable(false);
  };

  const topContentPadding = isWeb ? 28 : Math.max(insets.top + 12, 24);
  const scrollBottomPadding = isWeb ? 110 : Math.max(insets.bottom + 96, 108);

  return (
    <View style={styles.outerContainer}>
      <StatusBar style="dark" />
      <View style={styles.container}>
        <ScrollView
          ref={scrollViewRef}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.content,
            {
              paddingTop: topContentPadding,
              paddingBottom: scrollBottomPadding,
            },
          ]}
        >
          <View pointerEvents="none" style={homeStyles.topBackdrop} />

          <View style={styles.topHeader}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Buka profil pengguna"
              onPress={handleProfil}
              style={homeStyles.profileHeaderLeft}
            >
              <View style={homeStyles.avatarWrap}>
                {avatarUrl ? (
                  <Image
                    source={{ uri: avatarUrl }}
                    style={homeStyles.avatarImage}
                    contentFit="cover"
                  />
                ) : (
                  <Text style={homeStyles.avatarInitials}>
                    {getInitials(userName)}
                  </Text>
                )}
              </View>

              <View style={homeStyles.greetingWrap}>
                <Text style={styles.greeting}>{getTimeGreeting()}</Text>
                <Text numberOfLines={1} style={styles.welcome}>
                  {userName}
                </Text>
              </View>
            </Pressable>

            <View style={homeStyles.headerActions}>
              {isAdmin && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Buka panel admin"
                  onPress={() => router.push("/admin")}
                  style={homeStyles.adminButton}
                >
                  <Ionicons
                    name="shield-checkmark-outline"
                    size={16}
                    color="#FFFFFF"
                  />
                  <Text style={homeStyles.adminButtonText}>Admin</Text>
                </Pressable>
              )}

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Buka halaman notifikasi"
                onPress={() => router.push("/notifications")}
                style={({ pressed }) => [
                  homeStyles.notifButton,
                  pressed && homeStyles.buttonPressed,
                ]}
              >
                <Ionicons
                  name="notifications-outline"
                  size={21}
                  color="#18181B"
                />
                <View style={homeStyles.notifDot} />
              </Pressable>
            </View>
          </View>

          <View style={homeStyles.heroCard}>
            <View style={homeStyles.heroBadge}>
              <Ionicons name="rocket" size={14} color="#E11D48" />
              <Text style={homeStyles.heroBadgeText}>Katalog Alat Cepat</Text>
            </View>

            <Text style={homeStyles.heroTitle}>Temukan Alat Terbaikmu</Text>

            <Text style={homeStyles.heroSubtitle}>
              Jelajahi berbagai peralatan kerja berkualitas dengan harga sewa
              transparan & siap pakai.
            </Text>

            <View style={homeStyles.heroActions}>
              <Pressable
                accessibilityRole="button"
                onPress={handleExplorePress}
                style={({ pressed }) => [
                  homeStyles.heroPrimaryBtn,
                  pressed && homeStyles.buttonPressed,
                ]}
              >
                <Text style={homeStyles.heroPrimaryBtnText}>Jelajahi</Text>
                <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
              </Pressable>

              <Pressable
                accessibilityRole="button"
                onPress={() => router.push(isAdmin ? "/admin" : "/profil")}
                style={({ pressed }) => [
                  homeStyles.heroSecondaryBtn,
                  pressed && homeStyles.buttonPressed,
                ]}
              >
                <Text style={homeStyles.heroSecondaryBtnText}>
                  {isAdmin ? "Kelola Alat" : "Riwayat Sewa"}
                </Text>
              </Pressable>
            </View>
          </View>

          <View style={homeStyles.searchBar}>
            <Ionicons name="search-outline" size={20} color="#27272A" />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Cari nama alat, kategori..."
              placeholderTextColor="#71717A"
              returnKeyType="search"
              style={homeStyles.searchInput}
            />
            {searchQuery.length > 0 && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Hapus pencarian"
                onPress={() => setSearchQuery("")}
                style={homeStyles.clearSearchBtn}
              >
                <Ionicons name="close-circle" size={18} color="#71717A" />
              </Pressable>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Filter dan urutkan alat"
              onPress={() => setFilterModalVisible(true)}
              style={({ pressed }) => [
                homeStyles.filterButton,
                (sortOption !== "default" || onlyAvailable) &&
                  homeStyles.filterButtonActive,
                pressed && homeStyles.buttonPressed,
              ]}
            >
              <Ionicons
                name="options-outline"
                size={19}
                color={
                  sortOption !== "default" || onlyAvailable
                    ? "#FFFFFF"
                    : "#18181B"
                }
              />
            </Pressable>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={homeStyles.categoryRow}
          >
            {categories.map((category) => {
              const isActive = selectedCategory === category;
              return (
                <Pressable
                  key={category}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isActive }}
                  onPress={() => setSelectedCategory(category)}
                  style={({ pressed }) => [
                    homeStyles.categoryChip,
                    isActive
                      ? homeStyles.categoryChipActive
                      : homeStyles.categoryChipInactive,
                    pressed && homeStyles.buttonPressed,
                  ]}
                >
                  <View
                    style={[
                      homeStyles.categoryIconCircle,
                      isActive && homeStyles.categoryIconCircleActive,
                    ]}
                  >
                    <Ionicons
                      name={getCategoryIcon(category)}
                      size={17}
                      color="#FFFFFF"
                    />
                  </View>
                  <Text
                    style={[
                      homeStyles.categoryLabel,
                      isActive && homeStyles.categoryLabelActive,
                    ]}
                  >
                    {category}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.summaryRow}>
            <View style={styles.summaryCard}>
              <View style={styles.summaryIcon}>
                <Ionicons name="construct-outline" size={20} color="#E8502C" />
              </View>

              <View>
                <Text style={styles.summaryNumber}>{jumlahAlat}</Text>
                <Text style={styles.summaryLabel}>Jenis Alat</Text>
              </View>
            </View>

            <View style={styles.summaryCard}>
              <View style={styles.summaryIcon}>
                <Ionicons
                  name="checkmark-circle-outline"
                  size={20}
                  color="#E8502C"
                />
              </View>

              <View>
                <Text style={styles.summaryNumber}>{totalUnitSiap} unit</Text>
                <Text style={styles.summaryLabel}>Siap Disewa</Text>
              </View>
            </View>
          </View>

          <View
            onLayout={(event) => {
              setCatalogOffsetY(event.nativeEvent.layout.y);
            }}
          >
            <View style={styles.sectionHeader}>
              <View>
                <Text style={styles.sectionTitle}>Daftar Alat</Text>
                <Text style={styles.sectionSubtitle}>
                  Pilih alat sesuai kebutuhanmu
                </Text>
              </View>

              <Text style={styles.totalAlat}>{filteredAlat.length} alat</Text>
            </View>

            {alatList.length === 0 ? (
              <View style={homeStyles.statusCard}>
                <Text style={homeStyles.statusText}>
                  Belum ada alat tersedia. Silakan login sebagai Admin untuk
                  menambahkan alat.
                </Text>
              </View>
            ) : filteredAlat.length === 0 ? (
              <View style={homeStyles.statusCard}>
                <Text style={homeStyles.statusText}>
                  Tidak ada alat yang cocok dengan pencarian atau filter saat
                  ini.
                </Text>
                {hasActiveFilter && (
                  <Pressable
                    accessibilityRole="button"
                    onPress={handleResetFilters}
                    style={homeStyles.resetFilterBtn}
                  >
                    <Text style={homeStyles.resetFilterText}>Reset Filter</Text>
                  </Pressable>
                )}
              </View>
            ) : (
              <View style={styles.alatGrid}>
                {filteredAlat.map((alat) => (
                  <View
                    key={alat.id}
                    style={[styles.alatItem, { width: itemWidth }]}
                  >
                    <AlatCard
                      alat={alat}
                      isLiked={isAlatLiked(alat.id)}
                      onToggleLike={() => void toggleAlatLike(alat.id)}
                      onPress={() => handleDetail(alat.id)}
                    />
                  </View>
                ))}
              </View>
            )}
          </View>

          <View style={homeStyles.apiSection}>
            <View style={styles.sectionHeader}>
              <View style={homeStyles.headerTextWrap}>
                <Text style={styles.sectionTitle}>Alat Bangunan dari API</Text>
                <Text style={styles.sectionSubtitle}>
                  Informasi alat dari Wikipedia
                </Text>
              </View>
              <Text style={styles.totalAlat}>{filteredApiAlat.length} alat</Text>
            </View>

            {memuatApi ? (
              <View style={homeStyles.statusCard}>
                <Text style={homeStyles.statusText}>
                  Sedang mengambil data produk...
                </Text>
              </View>
            ) : errorApi ? (
              <View style={homeStyles.statusCard}>
                <Text style={homeStyles.errorTitle}>
                  Data belum dapat dimuat
                </Text>
                <Text style={homeStyles.error}>
                  Gagal memuat data API: {errorApi}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setPercobaanMuat((jumlah) => jumlah + 1)}
                  style={homeStyles.retryButton}
                >
                  <Text style={homeStyles.retryText}>Coba lagi</Text>
                </Pressable>
              </View>
            ) : filteredApiAlat.length === 0 ? (
              <View style={homeStyles.statusCard}>
                <Text style={homeStyles.statusText}>
                  {alatApi.length === 0
                    ? "API tidak mengirimkan data alat bangunan."
                    : "Tidak ada alat API yang cocok dengan pencarian."}
                </Text>
              </View>
            ) : (
              <View style={styles.alatGrid}>
                {filteredApiAlat.map((alat) => (
                  <View
                    key={alat.id}
                    style={[styles.alatItem, { width: itemWidth }]}
                  >
                    <View style={homeStyles.productCard}>
                      <View style={homeStyles.productImageWrap}>
                        <Image
                          source={{ uri: alat.thumbnail }}
                          style={homeStyles.productImage}
                          contentFit="cover"
                          transition={200}
                          accessibilityLabel={`Gambar ${alat.title}`}
                        />
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={
                            isApiToolLiked(alat.id)
                              ? `Hapus ${alat.title} dari disukai`
                              : `Sukai ${alat.title}`
                          }
                          accessibilityState={{
                            selected: isApiToolLiked(alat.id),
                          }}
                          onPress={() => void toggleApiToolLike(alat)}
                          hitSlop={6}
                          style={({ pressed }) => [
                            homeStyles.apiLikeButton,
                            pressed && homeStyles.apiLikeButtonPressed,
                          ]}
                        >
                          <Ionicons
                            name={
                              isApiToolLiked(alat.id)
                                ? "heart"
                                : "heart-outline"
                            }
                            size={18}
                            color="#7B6EF6"
                          />
                        </Pressable>
                      </View>
                      <View style={homeStyles.productInfo}>
                        <Text
                          numberOfLines={2}
                          style={homeStyles.productTitle}
                        >
                          {alat.title}
                        </Text>
                        <View style={homeStyles.categoryBadge}>
                          <Text style={homeStyles.productCategory}>
                            Alat bangunan
                          </Text>
                        </View>
                        <Text
                          numberOfLines={3}
                          style={homeStyles.productDescription}
                        >
                          {alat.description}
                        </Text>
                      </View>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>
        </ScrollView>

        <FloatingBottomNav activeTab="beranda" />
      </View>

      <Modal
        visible={filterModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setFilterModalVisible(false)}
      >
        <View style={homeStyles.modalBackdrop}>
          <View style={homeStyles.modalCard}>
            <View style={homeStyles.modalHeader}>
              <Text style={homeStyles.modalTitle}>Filter & Urutkan</Text>
              <Pressable onPress={() => setFilterModalVisible(false)}>
                <Ionicons name="close" size={22} color="#52525B" />
              </Pressable>
            </View>

            <Text style={homeStyles.modalSectionLabel}>Urutkan Berdasarkan</Text>
            <View style={homeStyles.sortOptions}>
              {[
                { key: "default" as const, label: "Bawaan" },
                { key: "priceAsc" as const, label: "Harga Terendah" },
                { key: "priceDesc" as const, label: "Harga Tertinggi" },
                { key: "stockDesc" as const, label: "Stok Terbanyak" },
              ].map((option) => {
                const active = sortOption === option.key;
                return (
                  <Pressable
                    key={option.key}
                    onPress={() => setSortOption(option.key)}
                    style={[
                      homeStyles.sortChip,
                      active && homeStyles.sortChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        homeStyles.sortChipText,
                        active && homeStyles.sortChipTextActive,
                      ]}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              accessibilityRole="switch"
              accessibilityState={{ checked: onlyAvailable }}
              onPress={() => setOnlyAvailable((prev) => !prev)}
              style={homeStyles.toggleRow}
            >
              <View>
                <Text style={homeStyles.toggleTitle}>
                  Hanya tampilkan stok tersedia
                </Text>
                <Text style={homeStyles.toggleSubtitle}>
                  Sembunyikan alat dengan stok 0 unit
                </Text>
              </View>
              <View
                style={[
                  homeStyles.switchTrack,
                  onlyAvailable && homeStyles.switchTrackActive,
                ]}
              >
                <View
                  style={[
                    homeStyles.switchThumb,
                    onlyAvailable && homeStyles.switchThumbActive,
                  ]}
                />
              </View>
            </Pressable>

            <View style={homeStyles.modalFooter}>
              <Pressable
                onPress={() => {
                  handleResetFilters();
                  setFilterModalVisible(false);
                }}
                style={homeStyles.modalResetBtn}
              >
                <Text style={homeStyles.modalResetText}>Reset</Text>
              </Pressable>
              <Pressable
                onPress={() => setFilterModalVisible(false)}
                style={homeStyles.modalApplyBtn}
              >
                <Text style={homeStyles.modalApplyText}>Terapkan</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const homeStyles = StyleSheet.create({
  topBackdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 440,
    backgroundColor: "#F7F5F4",
    backgroundImage:
      "radial-gradient(ellipse 95% 85% at 78% 12%, #EE4A27 0%, rgba(242, 92, 54, 0.85) 34%, rgba(246, 152, 118, 0.42) 64%, rgba(247, 245, 244, 0) 92%), linear-gradient(180deg, rgba(244, 128, 94, 0.48) 0%, rgba(247, 245, 244, 0) 100%)",
  },
  profileHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  avatarWrap: {
    width: 46,
    height: 46,
    borderRadius: 999,
    backgroundColor: "#18181B",
    borderWidth: 2,
    borderColor: "rgba(255, 255, 255, 0.72)",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  avatarImage: {
    width: "100%",
    height: "100%",
  },
  avatarInitials: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
  },
  greetingWrap: {
    flex: 1,
    minWidth: 0,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  adminButton: {
    height: 40,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: "rgba(24, 24, 27, 0.82)",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  adminButtonText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  notifButton: {
    width: 44,
    height: 44,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "0px 6px 16px rgba(24, 24, 27, 0.08)",
    elevation: 3,
  },
  notifDot: {
    position: "absolute",
    top: 10,
    right: 11,
    width: 7,
    height: 7,
    borderRadius: 999,
    backgroundColor: "#18181B",
    borderWidth: 1.5,
    borderColor: "#FFFFFF",
  },
  buttonPressed: {
    opacity: 0.84,
    transform: [{ scale: 0.98 }],
  },
  heroCard: {
    borderRadius: 28,
    padding: 20,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.78)",
    backgroundColor: "rgba(255, 255, 255, 0.84)",
    backgroundImage:
      "linear-gradient(135deg, rgba(255, 255, 255, 0.94) 0%, rgba(255, 255, 255, 0.78) 58%, rgba(255, 224, 212, 0.65) 100%)",
    boxShadow: "0px 14px 32px rgba(24, 24, 27, 0.08)",
    elevation: 4,
  },
  heroBadge: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "rgba(255, 255, 255, 0.82)",
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.08)",
    marginBottom: 14,
  },
  heroBadgeText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#18181B",
  },
  heroTitle: {
    fontSize: 24,
    fontWeight: "800",
    color: "#18181B",
    letterSpacing: -0.5,
    marginBottom: 8,
  },
  heroSubtitle: {
    fontSize: 13.5,
    lineHeight: 20,
    color: "#52525B",
    maxWidth: 460,
  },
  heroActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 18,
    flexWrap: "wrap",
  },
  heroPrimaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#18181B",
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 12,
    boxShadow: "0px 8px 18px rgba(24, 24, 27, 0.22)",
    elevation: 3,
  },
  heroPrimaryBtnText: {
    color: "#FFFFFF",
    fontSize: 13.5,
    fontWeight: "700",
  },
  heroSecondaryBtn: {
    backgroundColor: "rgba(24, 24, 27, 0.07)",
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  heroSecondaryBtnText: {
    color: "#27272A",
    fontSize: 13.5,
    fontWeight: "600",
  },
  searchBar: {
    marginTop: 16,
    height: 54,
    borderRadius: 999,
    backgroundColor: "rgba(255, 255, 255, 0.9)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.95)",
    paddingLeft: 16,
    paddingRight: 6,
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
    paddingVertical: 8,
  },
  clearSearchBtn: {
    padding: 4,
  },
  filterButton: {
    width: 42,
    height: 42,
    borderRadius: 999,
    backgroundColor: "#E4E4E7",
    alignItems: "center",
    justifyContent: "center",
  },
  filterButtonActive: {
    backgroundColor: "#18181B",
  },
  categoryRow: {
    paddingTop: 14,
    paddingBottom: 4,
    gap: 10,
  },
  categoryChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 999,
    paddingVertical: 5,
    paddingLeft: 5,
    paddingRight: 16,
  },
  categoryChipActive: {
    backgroundColor: "#18181B",
    boxShadow: "0px 8px 18px rgba(24, 24, 27, 0.16)",
    elevation: 3,
  },
  categoryChipInactive: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.06)",
    boxShadow: "0px 4px 12px rgba(24, 24, 27, 0.04)",
    elevation: 1,
  },
  categoryIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 999,
    backgroundColor: "#18181B",
    alignItems: "center",
    justifyContent: "center",
  },
  categoryIconCircleActive: {
    backgroundColor: "#27272A",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.14)",
  },
  categoryLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#18181B",
  },
  categoryLabelActive: {
    color: "#FFFFFF",
  },
  apiSection: {
    marginTop: 28,
    marginBottom: 8,
  },
  headerTextWrap: {
    flex: 1,
  },
  statusCard: {
    marginTop: 6,
    padding: 18,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.07)",
    backgroundColor: "#FFFFFF",
  },
  statusText: {
    color: "#71717A",
    fontSize: 13,
    lineHeight: 19,
  },
  resetFilterBtn: {
    alignSelf: "flex-start",
    marginTop: 12,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: "#18181B",
  },
  resetFilterText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  error: {
    marginTop: 6,
    color: "#B91C1C",
    fontSize: 12,
    lineHeight: 18,
  },
  errorTitle: {
    color: "#18181B",
    fontSize: 15,
    fontWeight: "700",
  },
  retryButton: {
    alignSelf: "flex-start",
    marginTop: 10,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: "#18181B",
  },
  retryText: {
    color: "#FFFFFF",
    fontWeight: "600",
    fontSize: 12,
  },
  productCard: {
    flex: 1,
    overflow: "hidden",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.06)",
    backgroundColor: "#FFFFFF",
    boxShadow: "0px 8px 20px rgba(24, 24, 27, 0.05)",
    elevation: 2,
  },
  productImageWrap: {
    position: "relative",
    width: "100%",
    height: 136,
    backgroundColor: "#F4F4F5",
  },
  productImage: {
    width: "100%",
    height: "100%",
  },
  apiLikeButton: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 34,
    height: 34,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "0px 4px 12px rgba(24, 24, 27, 0.1)",
    elevation: 3,
  },
  apiLikeButtonPressed: {
    transform: [{ scale: 0.9 }],
  },
  productInfo: {
    flex: 1,
    padding: 12,
    justifyContent: "flex-start",
  },
  productTitle: {
    color: "#18181B",
    fontSize: 14,
    lineHeight: 19,
    fontWeight: "700",
    minHeight: 38,
  },
  categoryBadge: {
    alignSelf: "flex-start",
    marginTop: 8,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: "#FFF2EE",
  },
  productCategory: {
    color: "#E8502C",
    fontSize: 10,
    fontWeight: "700",
  },
  productDescription: {
    marginTop: 8,
    color: "#52525B",
    fontSize: 12,
    lineHeight: 17,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(24, 24, 27, 0.45)",
    justifyContent: "center",
    padding: 18,
  },
  modalCard: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 20,
    boxShadow: "0px 18px 40px rgba(24, 24, 27, 0.18)",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#18181B",
  },
  modalSectionLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#71717A",
    marginBottom: 10,
  },
  sortOptions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 18,
  },
  sortChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: "#F4F4F5",
  },
  sortChipActive: {
    backgroundColor: "#18181B",
  },
  sortChipText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#27272A",
  },
  sortChipTextActive: {
    color: "#FFFFFF",
  },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: "#F4F4F5",
  },
  toggleTitle: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#18181B",
  },
  toggleSubtitle: {
    fontSize: 11.5,
    color: "#71717A",
    marginTop: 2,
  },
  switchTrack: {
    width: 44,
    height: 26,
    borderRadius: 999,
    backgroundColor: "#E4E4E7",
    padding: 3,
    justifyContent: "center",
  },
  switchTrackActive: {
    backgroundColor: "#E8502C",
  },
  switchThumb: {
    width: 20,
    height: 20,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
  },
  switchThumbActive: {
    alignSelf: "flex-end",
  },
  modalFooter: {
    flexDirection: "row",
    gap: 10,
    marginTop: 18,
  },
  modalResetBtn: {
    flex: 1,
    height: 44,
    borderRadius: 999,
    backgroundColor: "#F4F4F5",
    alignItems: "center",
    justifyContent: "center",
  },
  modalResetText: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#27272A",
  },
  modalApplyBtn: {
    flex: 1.5,
    height: 44,
    borderRadius: 999,
    backgroundColor: "#18181B",
    alignItems: "center",
    justifyContent: "center",
  },
  modalApplyText: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#FFFFFF",
  },
});
