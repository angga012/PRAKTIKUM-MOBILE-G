import Ionicons from "@expo/vector-icons/Ionicons";
import { Image } from "expo-image";
import { Pressable, StyleSheet, Text, View } from "react-native";

import type { Alat } from "../Types/alat";

type AlatCardProps = {
  alat: Alat;
  onPress: () => void;
  isLiked?: boolean;
  onToggleLike?: () => void;
  actionLabel?: string;
};

export default function AlatCard({
  alat,
  onPress,
  isLiked = false,
  onToggleLike,
  actionLabel = "Sewa",
}: AlatCardProps) {
  const isTopItem = alat.stok >= 3;
  const isOutOfStock = alat.stok <= 0;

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
            contentFit="cover"
            transition={200}
          />
        </Pressable>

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

      {(isTopItem || isOutOfStock) && (
        <View
          pointerEvents="none"
          style={[
            styles.floatingBadge,
            isOutOfStock && styles.floatingBadgeEmpty,
          ]}
        >
          <Text
            style={[
              styles.floatingBadgeText,
              isOutOfStock && styles.floatingBadgeTextEmpty,
            ]}
          >
            {isOutOfStock ? "Stok habis" : "Top item"}
          </Text>
        </View>
      )}

      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [styles.body, pressed && styles.bodyPressed]}
      >
        <View style={styles.textBlock}>
          <Text style={styles.nama} numberOfLines={2}>
            {alat.nama}
          </Text>

          <Text style={styles.harga} numberOfLines={1}>
            Rp {alat.hargaSewa.toLocaleString("id-ID")}/hari
          </Text>
        </View>

        <View
          style={[styles.button, isOutOfStock && styles.buttonOutOfStock]}
        >
          <Ionicons
            name="basket-outline"
            size={15}
            color={isOutOfStock ? "#9CA3AF" : "#18181B"}
          />
          <Text
            style={[
              styles.buttonText,
              isOutOfStock && styles.buttonTextOutOfStock,
            ]}
          >
            {isOutOfStock ? "Stok Habis" : actionLabel}
          </Text>
        </View>
      </Pressable>
    </View>
  );
}

const IMAGE_HEIGHT = 146;

const styles = StyleSheet.create({
  card: {
    flex: 1,
    position: "relative",
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "rgba(17, 24, 39, 0.05)",
    boxShadow: "0px 8px 20px rgba(17, 24, 39, 0.06)",
    elevation: 2,
    overflow: "hidden",
  },
  imageWrap: {
    position: "relative",
    width: "100%",
    height: IMAGE_HEIGHT,
    backgroundColor: "#F1F2F6",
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
  likeButton: {
    position: "absolute",
    top: 10,
    right: 10,
    width: 34,
    height: 34,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "0px 4px 12px rgba(17, 24, 39, 0.1)",
    elevation: 3,
  },
  likeButtonPressed: {
    transform: [{ scale: 0.9 }],
  },
  floatingBadge: {
    position: "absolute",
    top: IMAGE_HEIGHT - 13,
    alignSelf: "center",
    zIndex: 5,
    backgroundColor: "#FAD94B",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 4,
    boxShadow: "0px 2px 6px rgba(17, 24, 39, 0.08)",
    elevation: 3,
  },
  floatingBadgeEmpty: {
    backgroundColor: "#FEE2E2",
  },
  floatingBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#111827",
  },
  floatingBadgeTextEmpty: {
    color: "#B91C1C",
  },
  body: {
    flex: 1,
    paddingHorizontal: 12,
    paddingTop: 18,
    paddingBottom: 12,
    justifyContent: "space-between",
  },
  bodyPressed: {
    opacity: 0.88,
  },
  textBlock: {
    alignItems: "center",
    gap: 5,
  },
  nama: {
    fontSize: 13.5,
    lineHeight: 18,
    fontWeight: "700",
    color: "#111827",
    textAlign: "center",
  },
  harga: {
    fontSize: 12,
    fontWeight: "600",
    color: "#71717A",
    textAlign: "center",
  },
  button: {
    height: 38,
    backgroundColor: "#FFFFFF",
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: "#18181B",
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    marginTop: 12,
  },
  buttonOutOfStock: {
    borderColor: "#D1D5DB",
  },
  buttonText: {
    color: "#18181B",
    fontSize: 13.5,
    fontWeight: "700",
  },
  buttonTextOutOfStock: {
    color: "#9CA3AF",
  },
});
