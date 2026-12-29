import Ionicons from "@expo/vector-icons/Ionicons";
import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import FloatingBottomNav from "@/components/FloatingBottomNav";
import { useAuth } from "@/contexts/AuthContexts";
import { useSewa, type StatusSewa } from "@/contexts/SewaContext";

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
  return { bg: "#F4F4F5", text: "#18181B" };
}

export default function PesananScreen() {
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === "web";
  const { session } = useAuth();
  const { pesananList, refreshSewa } = useSewa();

  useFocusEffect(
    useCallback(() => {
      void refreshSewa();
    }, [refreshSewa]),
  );

  const userEmail = session?.user.email ?? "-";
  const userId = session?.user.id;
  const myOrders = pesananList.filter(
    (order) =>
      (userId && order.userId === userId) || order.penyewaEmail === userEmail,
  );

  const topPadding = isWeb ? 18 : Math.max(insets.top + 8, 16);
  const bottomPadding = isWeb ? 110 : Math.max(insets.bottom + 96, 108);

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
        <View style={[styles.headerBar, { paddingTop: topPadding }]}>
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

          <Text style={styles.headerBarTitle}>Riwayat Sewa Saya</Text>

          <View style={styles.headerSpacer} />
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.content,
            { paddingTop: 12, paddingBottom: bottomPadding },
          ]}
        >
          <View pointerEvents="none" style={styles.topBackdrop} />

          <View style={styles.header}>
            <Text style={styles.eyebrow}>Transaksi & Status QRIS</Text>
          </View>

          {myOrders.length === 0 ? (
            <View style={styles.emptyCard}>
              <View style={styles.emptyIconCircle}>
                <Ionicons name="cube-outline" size={34} color="#18181B" />
              </View>
              <Text style={styles.emptyTitle}>Belum ada pengajuan sewa</Text>
              <Text style={styles.emptySubtitle}>
                Pilih alat yang kamu butuhkan di Beranda dan ajukan penyewaan
                langsung dengan pembayaran QRIS.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.replace("/")}
                style={({ pressed }) => [
                  styles.exploreBtn,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.exploreBtnText}>Cari Alat</Text>
                <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
              </Pressable>
            </View>
          ) : (
            <View style={styles.list}>
              {myOrders.map((order) => {
                const badge = getStatusBadgeColors(order.status);
                return (
                  <View key={order.id} style={styles.orderCard}>
                    <View style={styles.orderTopRow}>
                      <Image
                        source={{ uri: order.alatGambar }}
                        style={styles.orderImage}
                        contentFit="contain"
                      />
                      <View style={styles.orderMainInfo}>
                        <Text numberOfLines={1} style={styles.orderTitle}>
                          {order.alatNama}
                        </Text>
                        <Text style={styles.orderMeta}>
                          {order.jumlah} unit × {order.hari} hari
                        </Text>
                        <Text style={styles.orderDate}>{order.createdAt}</Text>
                      </View>
                    </View>

                    <View style={styles.orderDivider} />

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
                  </View>
                );
              })}
            </View>
          )}
        </ScrollView>

        <FloatingBottomNav activeTab="pesanan" />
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
    height: 240,
    backgroundImage:
      "radial-gradient(ellipse 95% 85% at 82% 10%, rgba(24, 24, 27, 0.14) 0%, rgba(24, 24, 27, 0.06) 48%, rgba(247, 245, 244, 0) 88%)",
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
    marginBottom: 12,
  },
  eyebrow: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#71717A",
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
    marginBottom: 20,
  },
  exploreBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#18181B",
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 12,
    boxShadow: "0px 8px 18px rgba(24, 24, 27, 0.22)",
  },
  exploreBtnText: {
    color: "#FFFFFF",
    fontSize: 13.5,
    fontWeight: "700",
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
  list: {
    gap: 12,
  },
  orderCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 14,
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.06)",
    boxShadow: "0px 8px 20px rgba(24, 24, 27, 0.05)",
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
    fontSize: 15,
    fontWeight: "800",
    color: "#18181B",
  },
  orderMeta: {
    fontSize: 12.5,
    color: "#52525B",
    marginTop: 3,
  },
  orderDate: {
    fontSize: 11,
    color: "#A1A1AA",
    marginTop: 2,
  },
  orderDivider: {
    height: 1,
    backgroundColor: "#F4F4F5",
    marginVertical: 12,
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
    fontSize: 15,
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
});
