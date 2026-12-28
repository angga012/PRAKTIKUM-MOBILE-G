import Ionicons from "@expo/vector-icons/Ionicons";
import { Image } from "expo-image";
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
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import AlatCard from "@/components/AlatCard";
import FloatingBottomNav from "@/components/FloatingBottomNav";
import { useAlat } from "@/contexts/AlatContext";
import { useAuth } from "@/contexts/AuthContexts";
import { useFavorites } from "@/contexts/FavoritesContext";

export default function DisukaiScreen() {
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === "web";
  const { width } = useWindowDimensions();
  const mobileCardWidth = Math.max(140, (width - 32 - 12) / 2);
  const itemWidth = !isWeb ? mobileCardWidth : "48.5%";

  const { isAdmin, session } = useAuth();
  const { alatList } = useAlat();
  const {
    likedAlatIds,
    likedApiTools,
    totalLikedCount,
    toggleAlatLike,
    toggleApiToolLike,
    clearFavorites,
  } = useFavorites();

  const userName =
    (typeof session?.user.user_metadata?.name === "string" &&
      session.user.user_metadata.name.trim()) ||
    (isAdmin ? "Admin" : session?.user.email?.split("@")[0] || "Pengguna");

  const likedAlatList = useMemo(
    () => alatList.filter((item) => likedAlatIds.includes(item.id)),
    [alatList, likedAlatIds],
  );

  const topPadding = isWeb ? 28 : Math.max(insets.top + 12, 24);
  const bottomPadding = isWeb ? 110 : Math.max(insets.bottom + 96, 108);

  const handleDetail = (id: number) => {
    router.replace({
      pathname: "/detail",
      params: { id: id.toString() },
    });
  };

  return (
    <View style={styles.outerContainer}>
      <StatusBar style="dark" />
      <View style={styles.container}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.content,
            { paddingTop: topPadding, paddingBottom: bottomPadding },
          ]}
        >
          <View pointerEvents="none" style={styles.topBackdrop} />

          <View style={styles.header}>
            <View style={styles.headerTextWrap}>
              <Text style={styles.eyebrow}>Favorit {userName}</Text>
              <Text style={styles.title}>Alat yang Disukai</Text>
            </View>

            {totalLikedCount > 0 && (
              <Pressable
                accessibilityRole="button"
                onPress={() => void clearFavorites()}
                style={({ pressed }) => [
                  styles.clearButton,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons name="trash-outline" size={15} color="#18181B" />
                <Text style={styles.clearButtonText}>Kosongkan</Text>
              </Pressable>
            )}
          </View>

          <View style={styles.summaryPill}>
            <View style={styles.summaryIconBox}>
              <Ionicons name="heart" size={18} color="#5B4EF5" />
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
                <Ionicons name="heart-outline" size={34} color="#5B4EF5" />
              </View>
              <Text style={styles.emptyTitle}>Belum ada barang disukai</Text>
              <Text style={styles.emptySubtitle}>
                Tekan ikon hati pada kartu alat di Beranda untuk menyimpannya di
                daftar favoritmu.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.replace("/")}
                style={({ pressed }) => [
                  styles.exploreBtn,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.exploreBtnText}>Jelajahi Alat</Text>
                <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
              </Pressable>
            </View>
          ) : (
            <>
              {likedAlatList.length > 0 && (
                <View style={styles.section}>
                  <View style={styles.sectionHeader}>
                    <Text style={styles.sectionTitle}>Katalog Sewa</Text>
                    <Text style={styles.sectionCount}>
                      {likedAlatList.length} alat
                    </Text>
                  </View>

                  <View style={styles.grid}>
                    {likedAlatList.map((alat) => (
                      <View
                        key={alat.id}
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
                  </View>
                </View>
              )}

              {likedApiTools.length > 0 && (
                <View style={styles.section}>
                  <View style={styles.sectionHeader}>
                    <Text style={styles.sectionTitle}>
                      Referensi Alat (API)
                    </Text>
                    <Text style={styles.sectionCount}>
                      {likedApiTools.length} alat
                    </Text>
                  </View>

                  <View style={styles.grid}>
                    {likedApiTools.map((alat) => (
                      <View
                        key={alat.id}
                        style={[styles.gridItem, { width: itemWidth }]}
                      >
                        <View style={styles.apiCard}>
                          <View style={styles.apiImageWrap}>
                            <Image
                              source={{ uri: alat.thumbnail }}
                              style={styles.apiImage}
                              contentFit="cover"
                              transition={200}
                            />
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Hapus ${alat.title} dari disukai`}
                              onPress={() => void toggleApiToolLike(alat)}
                              style={({ pressed }) => [
                                styles.likeButton,
                                pressed && styles.likeButtonPressed,
                              ]}
                            >
                              <Ionicons
                                name="heart"
                                size={18}
                                color="#7B6EF6"
                              />
                            </Pressable>
                          </View>
                          <View style={styles.apiInfo}>
                            <Text numberOfLines={2} style={styles.apiTitle}>
                              {alat.title}
                            </Text>
                            <View style={styles.apiBadge}>
                              <Text style={styles.apiBadgeText}>
                                Alat bangunan
                              </Text>
                            </View>
                            <Text
                              numberOfLines={3}
                              style={styles.apiDescription}
                            >
                              {alat.description}
                            </Text>
                          </View>
                        </View>
                      </View>
                    ))}
                  </View>
                </View>
              )}
            </>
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
    maxWidth: isWeb ? 1600 : 900,
    backgroundColor: "#F7F5F4",
    alignSelf: "center",
    overflow: "hidden",
  },
  content: {
    width: "100%",
    maxWidth: isWeb ? 1450 : 900,
    alignSelf: "center",
    paddingHorizontal: isWeb ? 32 : 16,
  },
  topBackdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 260,
    backgroundImage:
      "radial-gradient(ellipse 95% 85% at 82% 10%, rgba(123, 110, 246, 0.34) 0%, rgba(242, 92, 54, 0.24) 45%, rgba(247, 245, 244, 0) 88%)",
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
    color: "#5B4EF5",
    marginBottom: 3,
  },
  title: {
    fontSize: isWeb ? 26 : 23,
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
    backgroundColor: "#F0EEFF",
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
    backgroundColor: "#F0EEFF",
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
    marginBottom: 20,
  },
  exploreBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#5B4EF5",
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 12,
    boxShadow: "0px 8px 18px rgba(91, 78, 245, 0.28)",
  },
  exploreBtnText: {
    color: "#FFFFFF",
    fontSize: 13.5,
    fontWeight: "700",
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
    color: "#5B4EF5",
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 14,
  },
  gridItem: {
    width: "48.5%",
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
    backgroundColor: "#F0EEFF",
  },
  apiBadgeText: {
    color: "#5B4EF5",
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
