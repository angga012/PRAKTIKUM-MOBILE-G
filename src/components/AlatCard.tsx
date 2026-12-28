import Ionicons from "@expo/vector-icons/Ionicons";
import { Image } from "expo-image";
import { Pressable, StyleSheet, Text, View } from "react-native";

import type { Alat } from "../Types/alat";

type AlatCardProps = {
  alat: Alat;
  onPress: () => void;
};

export default function AlatCard({ alat, onPress }: AlatCardProps) {
  const tersedia = alat.stok > 0;

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
    >
      <View style={styles.imageWrap}>
        <Image
          source={{ uri: alat.gambar }}
          style={styles.gambar}
          contentFit="contain"
          transition={200}
        />
        <View
          style={[
            styles.stockPill,
            !tersedia && styles.stockPillEmpty,
          ]}
        >
          <View
            style={[
              styles.stockDot,
              !tersedia && styles.stockDotEmpty,
            ]}
          />
          <Text
            style={[
              styles.stockText,
              !tersedia && styles.stockTextEmpty,
            ]}
          >
            {tersedia ? `${alat.stok} siap` : "Habis"}
          </Text>
        </View>
      </View>

      <Text style={styles.nama} numberOfLines={1}>
        {alat.nama}
      </Text>

      <Text style={styles.kategori} numberOfLines={1}>
        {alat.kategori}
      </Text>

      <View style={styles.priceRow}>
        <Text style={styles.harga}>
          Rp {alat.hargaSewa.toLocaleString("id-ID")}
        </Text>
        <Text style={styles.perHari}>/hari</Text>
      </View>

      <View style={styles.button}>
        <Text style={styles.buttonText}>Lihat Detail</Text>
        <Ionicons name="arrow-forward" size={14} color="#FFFFFF" />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 12,
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.06)",
    boxShadow: "0px 8px 20px rgba(24, 24, 27, 0.05)",
    elevation: 2,
  },
  cardPressed: {
    opacity: 0.92,
    transform: [{ scale: 0.985 }],
  },
  imageWrap: {
    position: "relative",
    width: "100%",
    height: 144,
    borderRadius: 14,
    backgroundColor: "#F7F5F4",
    marginBottom: 10,
    overflow: "hidden",
    justifyContent: "center",
    alignItems: "center",
  },
  gambar: {
    width: "100%",
    height: "100%",
  },
  stockPill: {
    position: "absolute",
    top: 8,
    left: 8,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255, 255, 255, 0.94)",
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: "rgba(22, 163, 74, 0.18)",
  },
  stockPillEmpty: {
    borderColor: "rgba(220, 38, 38, 0.2)",
  },
  stockDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#16A34A",
    marginRight: 5,
  },
  stockDotEmpty: {
    backgroundColor: "#DC2626",
  },
  stockText: {
    fontSize: 10,
    color: "#15803D",
    fontWeight: "700",
  },
  stockTextEmpty: {
    color: "#B91C1C",
  },
  nama: {
    fontSize: 14,
    fontWeight: "700",
    color: "#18181B",
  },
  kategori: {
    fontSize: 11,
    color: "#71717A",
    marginTop: 3,
  },
  priceRow: {
    flexDirection: "row",
    alignItems: "baseline",
    marginTop: 8,
    gap: 2,
  },
  harga: {
    fontSize: 14,
    fontWeight: "800",
    color: "#E8502C",
  },
  perHari: {
    fontSize: 10,
    color: "#71717A",
    fontWeight: "500",
  },
  button: {
    height: 38,
    backgroundColor: "#18181B",
    borderRadius: 999,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    marginTop: 12,
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
});
