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
import Ionicons from "@expo/vector-icons/Ionicons";
import * as Battery from "expo-battery";
import * as Device from "expo-device";
import * as Location from "expo-location";

import { router } from "expo-router";

const isWeb = Platform.OS === "web";

export default function ProfilScreen() {
  const { action, error: authError, session, signOut } = useAuth();
  const isSigningOut = action === "signOut";
  const [batteryLevel, setBatteryLevel] = useState(-1);
  const [batteryState, setBatteryState] = useState(
    Battery.BatteryState.UNKNOWN,
  );
  const [location, setLocation] = useState<Location.LocationObject | null>(
    null,
  );
  const [isLoadingLocation, setIsLoadingLocation] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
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
            <View style={styles.headerContent}>
              <Text style={styles.pageTitle}>Profil Mahasiswa</Text>

              <Text style={styles.subtitle}>Informasi mahasiswa</Text>
            </View>

            <View style={styles.profileCard}>
              <View style={styles.profileIcon}>
                <Ionicons name="person" size={42} color="#2563EB" />
              </View>

              <Text style={styles.name}>Anggara Aribawa Paramesti</Text>

              <Text style={styles.nim}>202410370110346</Text>
            </View>

            <View style={styles.infoCard}>
              <Text style={styles.cardTitle}>Data Mahasiswa</Text>

              <View style={styles.infoItem}>
                <Text style={styles.label}>Nama</Text>

                <Text style={styles.value}>Taufikurahman</Text>
              </View>

              <View style={styles.infoItem}>
                <Text style={styles.label}>NIM</Text>

                <Text style={styles.value}>202410370110103</Text>
              </View>

              <View style={styles.infoItem}>
                <Text style={styles.label}>Email Akun</Text>

                <Text style={styles.value}>{session?.user.email ?? "-"}</Text>
              </View>

              <View style={styles.infoItem}>
                <Text style={styles.label}>Program Studi</Text>

                <Text style={styles.value}>Informatika</Text>
              </View>

              <View style={styles.infoItem}>
                <Text style={styles.label}>Universitas</Text>

                <Text style={styles.value}>
                  Universitas Muhammadiyah Malang
                </Text>
              </View>
            </View>

            <View style={[styles.infoCard, { marginTop: 16 }]}>
              <Text style={styles.cardTitle}>Informasi Perangkat</Text>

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

              <View style={styles.infoItem}>
                <Text style={styles.label}>Sistem Operasi</Text>
                <Text style={styles.value}>
                  {`${Platform.OS} ${Device.osVersion ?? ""}`.trim()}
                </Text>
              </View>
            </View>

            <View style={[styles.infoCard, { marginTop: 16 }]}>
              <Text style={styles.cardTitle}>Lokasi Saat Ini</Text>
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
                  (pressed || isLoadingLocation) && styles.locationButtonMuted,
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

            <View style={[styles.infoCard, { marginTop: 16 }]}>
              <Text style={styles.cardTitle}>Status Baterai</Text>

              <View style={styles.infoItem}>
                <Text style={styles.label}>Level Baterai</Text>
                <Text style={styles.value}>{batteryLevelLabel}</Text>
              </View>

              <View style={styles.infoItem}>
                <Text style={styles.label}>Status Pengisian</Text>
                <Text style={styles.value}>{batteryStateLabel}</Text>
              </View>
            </View>

            {authError && (
              <Text accessibilityRole="alert" style={styles.errorText}>
                {authError}
              </Text>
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
    maxWidth: 1200,
    alignSelf: "center",
    paddingHorizontal: isWeb ? 40 : 16,
    paddingTop: isWeb ? 35 : 22,
  },

  headerContent: {
    marginBottom: 20,
  },

  pageTitle: {
    fontSize: isWeb ? 28 : 22,
    fontWeight: "bold",
    color: "#172033",
  },

  subtitle: {
    fontSize: 13,
    color: "#64748B",
    marginTop: 4,
  },

  profileCard: {
    width: "100%",
    backgroundColor: "#2563EB",
    borderRadius: 20,
    paddingVertical: isWeb ? 35 : 25,
    paddingHorizontal: 18,
    alignItems: "center",
    marginBottom: 18,
  },

  profileIcon: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: "#EFF6FF",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 11,
  },

  name: {
    fontSize: isWeb ? 25 : 21,
    fontWeight: "bold",
    color: "#FFFFFF",
    textAlign: "center",
  },

  nim: {
    fontSize: 13,
    color: "#DBEAFE",
    marginTop: 4,
  },

  infoCard: {
    width: "100%",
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
    marginBottom: 6,
  },

  locationDescription: {
    color: "#64748B",
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 4,
  },

  infoItem: {
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    paddingVertical: 14,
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

  errorText: {
    marginTop: 14,
    color: "#B91C1C",
    fontSize: 13,
  },

  locationButton: {
    minHeight: 44,
    marginTop: 14,
    borderRadius: 10,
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
    marginTop: 20,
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
    maxWidth: isWeb ? 1540 : 1540,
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
