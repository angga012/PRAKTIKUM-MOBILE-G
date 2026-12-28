import Ionicons from "@expo/vector-icons/Ionicons";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import * as Battery from "expo-battery";
import * as Device from "expo-device";
import { Image } from "expo-image";
import * as Location from "expo-location";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import FloatingBottomNav from "@/components/FloatingBottomNav";
import { useAuth } from "@/contexts/AuthContexts";
import { useSewa } from "@/contexts/SewaContext";

const isWeb = Platform.OS === "web";

type SectionKey = "pribadi" | "riwayat" | "lokasi" | "perangkat" | "baterai";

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
    role,
    session,
    signOut,
  } = useAuth();
  const { pesananList } = useSewa();
  const isSigningOut = action === "signOut";

  const [openSection, setOpenSection] = useState<SectionKey | null>(null);
  const [batteryLevel, setBatteryLevel] = useState(-1);
  const [batteryState, setBatteryState] = useState(
    Battery.BatteryState.UNKNOWN,
  );
  const [location, setLocation] = useState<Location.LocationObject | null>(
    null,
  );
  const [isLoadingLocation, setIsLoadingLocation] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  const metadata = session?.user.user_metadata ?? {};
  const userName =
    (typeof metadata.name === "string" && metadata.name.trim()) ||
    (isAdmin
      ? "Administrator"
      : session?.user.email?.split("@")[0] || "Pengguna");
  const userEmail = session?.user.email ?? "-";
  const avatarUrl =
    typeof metadata.avatar_url === "string" &&
    metadata.avatar_url.trim().length > 0
      ? metadata.avatar_url.trim()
      : null;
  const userStatus =
    (typeof metadata.status === "string" && metadata.status.trim()) ||
    (isAdmin ? "Admin" : "-");
  const userCampus =
    (typeof metadata.campus === "string" && metadata.campus.trim()) || "-";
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
            <View style={styles.profileHeader}>
              <View style={styles.avatarContainer}>
                <View style={styles.avatarCircle}>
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
                </View>

                <View style={styles.verifiedBadge}>
                  <MaterialCommunityIcons
                    name="check-decagram"
                    size={22}
                    color="#18181B"
                  />
                </View>
              </View>

              <Text style={styles.name}>{userName}</Text>
              <Text style={styles.emailSubtitle}>{userEmail}</Text>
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
                    <View style={[styles.infoItem, styles.infoItemLast]}>
                      <Text style={styles.label}>Peran Akses (Role)</Text>
                      <Text style={styles.value}>
                        {role === "admin"
                          ? "Admin (Kelola Katalog)"
                          : "User (Penyewa)"}
                      </Text>
                    </View>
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

              <View style={styles.menuCard}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push("/notifications")}
                  style={({ pressed }) => [
                    styles.menuRow,
                    pressed && styles.rowPressed,
                  ]}
                >
                  <View style={styles.menuLeft}>
                    <View style={styles.menuIconCircle}>
                      <Ionicons
                        name="settings-outline"
                        size={19}
                        color="#18181B"
                      />
                    </View>
                    <Text style={styles.menuTitle}>Pengaturan Notifikasi</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#52525B" />
                </Pressable>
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
  verifiedBadge: {
    position: "absolute",
    right: -1,
    bottom: 0,
    width: 28,
    height: 28,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "0px 3px 8px rgba(24, 24, 27, 0.12)",
    elevation: 3,
  },
  name: {
    fontSize: isWeb ? 23 : 21,
    fontWeight: "700",
    color: "#18181B",
    textAlign: "center",
    letterSpacing: -0.3,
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
});
