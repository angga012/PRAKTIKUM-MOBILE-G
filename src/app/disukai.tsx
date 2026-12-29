import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useMemo } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import AlatCard from "@/components/AlatCard";
import FloatingBottomNav from "@/components/FloatingBottomNav";
import { mapApiToolToAlat } from "@/Data/api";
import { useResponsive } from "@/hooks/use-responsive";
import type { ApiTool } from "@/Types/api";
import { useAlat } from "@/contexts/AlatContext";
import { useAuth } from "@/contexts/AuthContexts";
import { useFavorites } from "@/contexts/FavoritesContext";

export default function DisukaiScreen() {
  const insets = useSafeAreaInsets();
  const {
    paddingX,
    gridGap,
    getCardWidth,
    getTopPadding,
    getBottomPadding,
  } = useResponsive();
  const itemWidth = getCardWidth(1450);

  const { isAdmin, profile } = useAuth();
  const { alatList } = useAlat();
  const {
    likedAlatIds,
    likedApiTools,
    totalLikedCount,
    toggleAlatLike,
    toggleApiToolLike,
    clearFavorites,
  } = useFavorites();

  const userName = profile.name || (isAdmin ? "Admin" : "Pengguna");

  const likedAlatList = useMemo(
    () => alatList.filter((item) => likedAlatIds.includes(item.id)),
    [alatList, likedAlatIds],
  );

  const topPadding = getTopPadding(insets.top, 18, 16);
  const bottomPadding = getBottomPadding(insets.bottom, 110, 108);

  const handleKembali = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace("/");
  };

  const handleDetail = (id: number) => {
    router.replace({
      pathname: "/detail",
      params: { id: id.toString() },
    });
  };

  const handleApiDetail = (raw: ApiTool) => {
    const mapped = mapApiToolToAlat(raw);
    router.replace({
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

          <Text style={styles.headerBarTitle}>Alat yang Disukai</Text>

          {totalLikedCount > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Kosongkan barang disukai"
              onPress={() => void clearFavorites()}
              style={({ pressed }) => [
                styles.circleIconBtn,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons name="trash-outline" size={19} color="#18181B" />
            </Pressable>
          ) : (
            <View style={styles.headerSpacer} />
          )}
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.content,
            { paddingTop: 12, paddingHorizontal: paddingX, paddingBottom: bottomPadding },
          ]}
        >
          <View pointerEvents="none" style={styles.topBackdrop} />

          <View style={styles.summaryPill}>
            <View style={styles.summaryIconBox}>
              <Ionicons name="heart" size={18} color="#18181B" />
            </View>
            <View style={styles.summaryTextWrap}>
              <Text style={styles.summaryCount}>
                {totalLikedCount} barang disukai
              </Text>
              <Text style={styles.summarySub}>
                Tersimpan khusus untuk akun {userName}
              </Text>
            </View>
          </View>

          {totalLikedCount === 0 ? (
            <View style={styles.emptyCard}>
              <View style={styles.emptyIconCircle}>
                <Ionicons name="heart-outline" size={34} color="#18181B" />
              </View>
              <Text style={styles.emptyTitle}>Belum ada barang disukai</Text>
              <Text style={styles.emptySubtitle}>
                Tekan ikon hati pada kartu alat di Beranda untuk menyimpannya di
                daftar favoritmu.
              </Text>
            </View>
          ) : (
            <View style={styles.section}>
              <View
                style={[
                  styles.grid,
                  { columnGap: gridGap, rowGap: gridGap },
                ]}
              >
                {likedAlatList.map((alat) => (
                  <View
                    key={`alat-${alat.id}`}
                    style={[styles.gridItem, { width: itemWidth }]}
                  >
                    <AlatCard
                      alat={alat}
                      isLiked
                      onToggleLike={() => void toggleAlatLike(alat.id)}
                      onPress={() => handleDetail(alat.id)}
                    />
                  </View>
                ))}

                {likedApiTools.map((raw) => {
                  const mapped = mapApiToolToAlat(raw);
                  return (
                    <View
                      key={`api-${raw.id}`}
                      style={[styles.gridItem, { width: itemWidth }]}
                    >
                      <AlatCard
                        alat={mapped}
                        isLiked
                        onToggleLike={() => void toggleApiToolLike(raw)}
                        onPress={() => handleApiDetail(raw)}
                      />
                    </View>
                  );
                })}
              </View>
            </View>
          )}
        </ScrollView>

        <FloatingBottomNav activeTab="disukai" />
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
    height: 260,
    backgroundImage:
      "radial-gradient(ellipse 95% 85% at 82% 10%, rgba(24, 24, 27, 0.14) 0%, rgba(24, 24, 27, 0.06) 45%, rgba(247, 245, 244, 0) 88%)",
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
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 16,
  },
  headerTextWrap: {
    flex: 1,
  },
  eyebrow: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#18181B",
    marginBottom: 3,
  },
  title: {
    fontSize: 23,
    fontWeight: "800",
    color: "#18181B",
    letterSpacing: -0.4,
  },
  clearButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 9,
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
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
  summaryPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 20,
    backgroundColor: "rgba(255, 255, 255, 0.92)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.95)",
    boxShadow: "0px 8px 22px rgba(24, 24, 27, 0.06)",
    marginBottom: 22,
  },
  summaryIconBox: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: "#F4F4F5",
    alignItems: "center",
    justifyContent: "center",
  },
  summaryTextWrap: {
    flex: 1,
  },
  summaryCount: {
    fontSize: 15,
    fontWeight: "800",
    color: "#18181B",
  },
  summarySub: {
    fontSize: 12,
    color: "#71717A",
    marginTop: 2,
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
  },
  section: {
    marginBottom: 24,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#18181B",
  },
  sectionCount: {
    fontSize: 12,
    fontWeight: "700",
    color: "#18181B",
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-start",
    columnGap: 12,
    rowGap: 14,
  },
  gridItem: {
    marginBottom: 2,
  },
  apiCard: {
    flex: 1,
    overflow: "hidden",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.06)",
    backgroundColor: "#FFFFFF",
    boxShadow: "0px 8px 20px rgba(24, 24, 27, 0.05)",
    elevation: 2,
  },
  apiImageWrap: {
    position: "relative",
    width: "100%",
    height: 136,
    backgroundColor: "#F4F4F5",
  },
  apiImage: {
    width: "100%",
    height: "100%",
  },
  likeButton: {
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
  likeButtonPressed: {
    transform: [{ scale: 0.9 }],
  },
  apiInfo: {
    padding: 12,
  },
  apiTitle: {
    color: "#18181B",
    fontSize: 14,
    lineHeight: 19,
    fontWeight: "700",
    minHeight: 38,
  },
  apiBadge: {
    alignSelf: "flex-start",
    marginTop: 8,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: "#F4F4F5",
  },
  apiBadgeText: {
    color: "#18181B",
    fontSize: 10,
    fontWeight: "700",
  },
  apiDescription: {
    marginTop: 8,
    color: "#52525B",
    fontSize: 12,
    lineHeight: 17,
  },
});
