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

import { useAuth } from "@/contexts/AuthContexts";
import { useSewa } from "@/contexts/SewaContext";
import Ionicons from "@expo/vector-icons/Ionicons";
import * as Battery from "expo-battery";
import * as Device from "expo-device";
import * as Location from "expo-location";
import { router } from "expo-router";

const isWeb = Platform.OS === "web";

type SectionKey = "mahasiswa" | "riwayat" | "perangkat" | "lokasi" | "baterai";

export default function ProfilScreen() {
  const { action, error: authError, isAdmin, role, session, signOut } =
    useAuth();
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

  const handleKembali = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/");
    }
  };

  const handleBeranda = () => {
    router.replace("/");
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

  return (
    <View style={styles.outerContainer}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Pressable style={styles.backButton} onPress={handleKembali}>
            <Ionicons name="arrow-back" size={23} color="#172033" />
          </Pressable>

          <Text style={styles.headerTitle}>Profil</Text>

          <View style={styles.headerSpace} />
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          <View style={styles.content}>
            <View style={styles.profileCard}>
              <View style={styles.profileIcon}>
                <Ionicons name="person" size={40} color="#2563EB" />
              </View>

              <Text style={styles.name}>{userName}</Text>
              <Text style={styles.emailSubtitle}>{userEmail}</Text>

              <View style={styles.badgeRow}>
                {userStatus !== "-" &&
                  userStatus.toLowerCase() !==
                    (role === "admin" ? "admin" : "user") && (
                    <View style={styles.profileBadge}>
                      <Text style={styles.profileBadgeText}>{userStatus}</Text>
                    </View>
                  )}
                <View style={styles.profileBadge}>
                  <Text style={styles.profileBadgeText}>
                    {role === "admin" ? "Admin" : "User"}
                  </Text>
                </View>
              </View>
            </View>

            <View style={styles.sectionList}>
              <View style={styles.accordionCard}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => toggleSection("mahasiswa")}
                  style={styles.accordionHeader}
                >
                  <View style={styles.accordionLeft}>
                    <View style={styles.accordionIconBox}>
                      <Ionicons
                        name="person-outline"
                        size={20}
                        color="#2563EB"
                      />
                    </View>
                    <View>
                      <Text style={styles.accordionTitle}>Data Mahasiswa</Text>
                      <Text style={styles.accordionSubtitle}>
                        Nama, email, status, dan kampus
                      </Text>
                    </View>
                  </View>
                  <Ionicons
                    name={
                      openSection === "mahasiswa"
                        ? "chevron-down"
                        : "chevron-forward"
                    }
                    size={20}
                    color="#64748B"
                  />
                </Pressable>

                {openSection === "mahasiswa" && (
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

              <View style={styles.accordionCard}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => toggleSection("riwayat")}
                  style={styles.accordionHeader}
                >
                  <View style={styles.accordionLeft}>
                    <View style={styles.accordionIconBox}>
                      <Ionicons
                        name="receipt-outline"
                        size={20}
                        color="#2563EB"
                      />
                    </View>
                    <View>
                      <Text style={styles.accordionTitle}>
                        Riwayat Sewa ({myOrders.length})
                      </Text>
                      <Text style={styles.accordionSubtitle}>
                        Status pengajuan dan pembayaran QRIS
                      </Text>
                    </View>
                  </View>
                  <Ionicons
                    name={
                      openSection === "riwayat"
                        ? "chevron-down"
                        : "chevron-forward"
                    }
                    size={20}
                    color="#64748B"
                  />
                </Pressable>

                {openSection === "riwayat" && (
                  <View style={styles.accordionBody}>
                    {myOrders.length === 0 ? (
                      <Text style={styles.locationDescription}>
                        Belum ada pengajuan sewa alat.
                      </Text>
                    ) : (
                      myOrders.map((order, idx) => (
                        <View
                          key={order.id}
                          style={[
                            styles.infoItem,
                            idx === myOrders.length - 1 && styles.infoItemLast,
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
                  </View>
                )}
              </View>

              <View style={styles.accordionCard}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => toggleSection("perangkat")}
                  style={styles.accordionHeader}
                >
                  <View style={styles.accordionLeft}>
                    <View style={styles.accordionIconBox}>
                      <Ionicons
                        name="phone-portrait-outline"
                        size={20}
                        color="#2563EB"
                      />
                    </View>
                    <View>
                      <Text style={styles.accordionTitle}>
                        Informasi Perangkat
                      </Text>
                      <Text style={styles.accordionSubtitle}>
                        Produsen, model, dan sistem operasi
                      </Text>
                    </View>
                  </View>
                  <Ionicons
                    name={
                      openSection === "perangkat"
                        ? "chevron-down"
                        : "chevron-forward"
                    }
                    size={20}
                    color="#64748B"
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

              <View style={styles.accordionCard}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => toggleSection("lokasi")}
                  style={styles.accordionHeader}
                >
                  <View style={styles.accordionLeft}>
                    <View style={styles.accordionIconBox}>
                      <Ionicons
                        name="location-outline"
                        size={20}
                        color="#2563EB"
                      />
                    </View>
                    <View>
                      <Text style={styles.accordionTitle}>Lokasi Saat Ini</Text>
                      <Text style={styles.accordionSubtitle}>
                        Koordinat GPS perangkat saat diminta
                      </Text>
                    </View>
                  </View>
                  <Ionicons
                    name={
                      openSection === "lokasi"
                        ? "chevron-down"
                        : "chevron-forward"
                    }
                    size={20}
                    color="#64748B"
                  />
                </Pressable>

                {openSection === "lokasi" && (
                  <View style={styles.accordionBody}>
                    <Text style={styles.locationDescription}>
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
                        styles.locationButton,
                        (pressed || isLoadingLocation) &&
                        styles.locationButtonMuted,
                      ]}
                    >
                      {isLoadingLocation ? (
                        <ActivityIndicator color="#FFFFFF" size="small" />
                      ) : (
                        <>
                          <Ionicons
                            name="location-outline"
                            size={19}
                            color="#FFFFFF"
                          />
                          <Text style={styles.locationButtonText}>
                            {location ? "Perbarui Lokasi" : "Ambil Lokasi"}
                          </Text>
                        </>
                      )}
                    </Pressable>
                  </View>
                )}
              </View>

              <View style={styles.accordionCard}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => toggleSection("baterai")}
                  style={styles.accordionHeader}
                >
                  <View style={styles.accordionLeft}>
                    <View style={styles.accordionIconBox}>
                      <Ionicons
                        name="battery-half-outline"
                        size={20}
                        color="#2563EB"
                      />
                    </View>
                    <View>
                      <Text style={styles.accordionTitle}>Status Baterai</Text>
                      <Text style={styles.accordionSubtitle}>
                        Persentase dan status pengisian daya
                      </Text>
                    </View>
                  </View>
                  <Ionicons
                    name={
                      openSection === "baterai"
                        ? "chevron-down"
                        : "chevron-forward"
                    }
                    size={20}
                    color="#64748B"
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
            </View>

            {authError && (
              <Text accessibilityRole="alert" style={styles.errorText}>
                {authError}
              </Text>
            )}

            {isAdmin && (
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push("/admin")}
                style={[styles.locationButton, { marginTop: 18 }]}
              >
                <Ionicons
                  name="shield-checkmark-outline"
                  size={20}
                  color="#FFFFFF"
                />
                <Text style={styles.locationButtonText}>
                  Panel Admin
                </Text>
              </Pressable>
            )}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Keluar dari akun"
              disabled={action !== null}
              onPress={() => void handleSignOut()}
              style={({ pressed }) => [
                styles.signOutButton,
                (pressed || action !== null) && styles.signOutButtonMuted,
              ]}
            >
              {isSigningOut ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="log-out-outline" size={20} color="#FFFFFF" />
                  <Text style={styles.signOutText}>Keluar</Text>
                </>
              )}
            </Pressable>
          </View>
        </ScrollView>

        <View style={styles.bottomNav}>
          <Pressable style={styles.navItem} onPress={handleBeranda}>
            <Ionicons name="home-outline" size={24} color="#64748B" />
            <Text style={styles.navText}>Beranda</Text>
          </Pressable>

          <View style={styles.navItem}>
            <Ionicons name="person" size={24} color="#2563EB" />
            <Text style={styles.navActive}>Profil</Text>
          </View>
        </View>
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
  scrollContent: {
    width: "100%",
    paddingBottom: 100,
  },
  content: {
    width: "100%",
    maxWidth: 1000,
    alignSelf: "center",
    paddingHorizontal: isWeb ? 40 : 16,
    paddingTop: isWeb ? 30 : 20,
  },
  profileCard: {
    width: "100%",
    backgroundColor: "#2563EB",
    borderRadius: 20,
    paddingVertical: isWeb ? 32 : 24,
    paddingHorizontal: 18,
    alignItems: "center",
    marginBottom: 18,
  },
  profileIcon: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: "#EFF6FF",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 12,
  },
  name: {
    fontSize: isWeb ? 24 : 20,
    fontWeight: "bold",
    color: "#FFFFFF",
    textAlign: "center",
  },
  emailSubtitle: {
    fontSize: 13,
    color: "#DBEAFE",
    marginTop: 4,
  },
  badgeRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 12,
  },
  profileBadge: {
    backgroundColor: "rgba(255,255,255,0.2)",
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
  },
  profileBadgeText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  sectionList: {
    gap: 12,
  },
  accordionCard: {
    width: "100%",
    backgroundColor: "#F8FAFC",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    overflow: "hidden",
  },
  accordionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 15,
  },
  accordionLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  accordionIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
  },
  accordionTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#172033",
  },
  accordionSubtitle: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2,
  },
  accordionBody: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
  },
  locationDescription: {
    color: "#64748B",
    fontSize: 12,
    lineHeight: 18,
    marginTop: 12,
  },
  infoItem: {
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    paddingVertical: 12,
  },
  infoItemLast: {
    borderBottomWidth: 0,
    paddingBottom: 4,
  },
  label: {
    fontSize: 11,
    color: "#64748B",
    marginBottom: 4,
  },
  value: {
    fontSize: 14,
    fontWeight: "600",
    color: "#172033",
  },
  orderStatusLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#2563EB",
    marginTop: 2,
  },
  errorText: {
    marginTop: 12,
    color: "#B91C1C",
    fontSize: 13,
  },
  locationButton: {
    minHeight: 44,
    marginTop: 14,
    borderRadius: 12,
    backgroundColor: "#2563EB",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  locationButtonMuted: {
    opacity: 0.7,
  },
  locationButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  signOutButton: {
    height: 48,
    marginTop: 14,
    borderRadius: 12,
    backgroundColor: "#DC2626",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  signOutButtonMuted: {
    opacity: 0.7,
  },
  signOutText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  bottomNav: {
    position: "absolute",
    bottom: 0,
    width: "100%",
    maxWidth: 1540,
    height: 76,
    backgroundColor: "#FFFFFF",
    borderTopWidth: 1,
    borderTopColor: "#CBD5E1",
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: isWeb ? 160 : 72,
    alignSelf: "center",
  },
  navItem: {
    width: 90,
    height: 55,
    alignItems: "center",
    justifyContent: "center",
  },
  navActive: {
    fontSize: 11,
    fontWeight: "bold",
    color: "#2563EB",
    marginTop: 3,
  },
  navText: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 3,
  },
});
