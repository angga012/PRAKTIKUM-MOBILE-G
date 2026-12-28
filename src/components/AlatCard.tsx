import Ionicons from "@expo/vector-icons/Ionicons";
import { Image } from "expo-image";
import { Pressable, StyleSheet, Text, View } from "react-native";

import type { Alat } from "../Types/alat";

type AlatCardProps = {
  alat: Alat;
  onPress: () => void;
  isLiked?: boolean;
  onToggleLike?: () => void;
};

export default function AlatCard({
  alat,
  onPress,
  isLiked = false,
  onToggleLike,
}: AlatCardProps) {
  const tersedia = alat.stok > 0;

  return (
    <View style={styles.card}>
      <View style={styles.imageWrap}>
        <Pressable
          accessibilityRole="button"
          onPress={onPress}
          style={styles.imageTapArea}
        >
          <Image
            source={{ uri: alat.gambar }}
            style={styles.gambar}
            contentFit="contain"
            transition={200}
          />
        </Pressable>

        <View style={[styles.stockPill, !tersedia && styles.stockPillEmpty]}>
          <View style={[styles.stockDot, !tersedia && styles.stockDotEmpty]} />
          <Text style={[styles.stockText, !tersedia && styles.stockTextEmpty]}>
            {tersedia ? `${alat.stok} siap` : "Habis"}
          </Text>
        </View>

        {onToggleLike && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              isLiked ? `Hapus ${alat.nama} dari disukai` : `Sukai ${alat.nama}`
            }
            accessibilityState={{ selected: isLiked }}
            onPress={onToggleLike}
            hitSlop={6}
            style={({ pressed }) => [
              styles.likeButton,
              pressed && styles.likeButtonPressed,
            ]}
          >
            <Ionicons
              name={isLiked ? "heart" : "heart-outline"}
              size={18}
              color="#18181B"
            />
          </Pressable>
        )}
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [pressed && styles.bodyPressed]}
      >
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
    </View>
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
  bodyPressed: {
    opacity: 0.88,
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
  imageTapArea: {
    width: "100%",
    height: "100%",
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
