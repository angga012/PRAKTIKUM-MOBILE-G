import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  useNotifications,
  type AppNotificationItem,
} from "@/contexts/NotificationContext";
import { resolveNotificationRoute } from "@/lib/notifications";

const isWeb = Platform.OS === "web";

export default function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const { inbox, unreadCount, markAsRead, markAllAsRead, clearInbox } =
    useNotifications();

  const handleKembali = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/");
    }
  };

  const handleOpenInboxItem = (item: AppNotificationItem) => {
    void markAsRead(item.id);
    if (item.route) {
      resolveNotificationRoute({
        route: item.route,
        ...(item.params ?? {}),
      });
    }
  };

  const topPadding = isWeb ? 18 : Math.max(insets.top + 6, 16);

  return (
    <View style={styles.outerContainer}>
      <StatusBar style="dark" />
      <View style={styles.container}>
        <View style={[styles.header, { paddingTop: topPadding }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Kembali"
            onPress={handleKembali}
            style={({ pressed }) => [
              styles.headerIconBtn,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="arrow-back" size={22} color="#18181B" />
          </Pressable>

          <Text style={styles.headerTitle}>Notifikasi</Text>

          <View style={styles.headerSpacer} />
        </View>

        {inbox.length === 0 ? (
          <View style={styles.emptyWrapper}>
            <View style={styles.mailboxIllustration}>
              <View style={styles.mailboxFlagPole}>
                <View style={styles.mailboxFlagHead} />
              </View>
              <View style={styles.mailboxBody}>
                <View style={styles.mailboxFront}>
                  <Ionicons name="checkmark" size={20} color="#FFFFFF" />
                </View>
                <View style={styles.mailboxSide} />
              </View>
              <View style={styles.mailboxPost} />
            </View>

            <Text style={styles.emptyTitle}>Belum ada notifikasi</Text>
            <Text style={styles.emptySubtitle}>
              Notifikasi akan muncul di sini setelah kamu menyukai atau berhasil
              menyewa alat.
            </Text>
          </View>
        ) : (
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            <View style={styles.listContent}>
              <View style={styles.listTopBar}>
                <Text style={styles.listTopCount}>
                  {unreadCount > 0
                    ? `${unreadCount} belum dibaca`
                    : `${inbox.length} notifikasi`}
                </Text>

                <View style={styles.listTopActions}>
                  {unreadCount > 0 && (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => void markAllAsRead()}
                      style={styles.topLinkBtn}
                    >
                      <Text style={styles.topLinkText}>Tandai Dibaca</Text>
                    </Pressable>
                  )}
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => void clearInbox()}
                    style={styles.topClearBtn}
                  >
                    <Text style={styles.topClearText}>Hapus Semua</Text>
                  </Pressable>
                </View>
              </View>

              <View style={styles.inboxList}>
                {inbox.map((item) => {
                  const iconName: keyof typeof Ionicons.glyphMap =
                    item.type === "like"
                      ? "heart"
                      : item.type === "rent"
                        ? "checkmark-circle"
                        : "notifications";
                  const iconColor =
                    item.type === "rent" ? "#16A34A" : "#18181B";
                  const iconBg = item.type === "rent" ? "#ECFDF5" : "#F4F4F5";

                  return (
                    <Pressable
                      key={item.id}
                      accessibilityRole="button"
                      onPress={() => handleOpenInboxItem(item)}
                      style={({ pressed }) => [
                        styles.inboxItem,
                        !item.read && styles.inboxItemUnread,
                        pressed && styles.pressed,
                      ]}
                    >
                      <View
                        style={[
                          styles.inboxIconCircle,
                          { backgroundColor: iconBg },
                        ]}
                      >
                        <Ionicons
                          name={iconName}
                          size={19}
                          color={iconColor}
                        />
                      </View>

                      <View style={styles.inboxItemBody}>
                        <View style={styles.inboxItemTop}>
                          <Text
                            numberOfLines={1}
                            style={styles.inboxItemTitle}
                          >
                            {item.title}
                          </Text>
                          <Text style={styles.inboxItemTime}>
                            {item.createdAt}
                          </Text>
                        </View>
                        <Text style={styles.inboxItemText}>{item.body}</Text>
                      </View>

                      {!item.read && <View style={styles.unreadDot} />}
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </ScrollView>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outerContainer: {
    flex: 1,
    backgroundColor: "#F8F8FA",
    alignItems: "center",
  },
  container: {
    flex: 1,
    width: "100%",
    maxWidth: isWeb ? 1600 : 900,
    backgroundColor: "#F8F8FA",
  },
  header: {
    paddingHorizontal: isWeb ? 32 : 16,
    paddingBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  headerSpacer: {
    width: 40,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#18181B",
  },
  pressed: {
    opacity: 0.75,
  },
  emptyWrapper: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
    paddingBottom: 60,
  },
  mailboxIllustration: {
    alignItems: "center",
    marginBottom: 24,
  },
  mailboxFlagPole: {
    width: 5,
    height: 20,
    backgroundColor: "#18181B",
    alignSelf: "center",
    marginBottom: -2,
    zIndex: 2,
    position: "relative",
  },
  mailboxFlagHead: {
    position: "absolute",
    top: 1,
    left: 4,
    width: 16,
    height: 11,
    borderRadius: 3,
    backgroundColor: "#18181B",
  },
  mailboxBody: {
    flexDirection: "row",
    alignItems: "stretch",
    borderRadius: 18,
    overflow: "hidden",
    boxShadow: "0px 10px 24px rgba(24, 24, 27, 0.14)",
    elevation: 4,
  },
  mailboxFront: {
    width: 44,
    height: 46,
    backgroundColor: "#18181B",
    alignItems: "center",
    justifyContent: "center",
    borderTopLeftRadius: 18,
  },
  mailboxSide: {
    width: 46,
    height: 46,
    backgroundColor: "#3F3F46",
    borderTopRightRadius: 16,
  },
  mailboxPost: {
    width: 12,
    height: 16,
    backgroundColor: "#27272A",
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
  },
  emptyTitle: {
    fontSize: 21,
    fontWeight: "800",
    color: "#18181B",
    textAlign: "center",
    marginBottom: 8,
    letterSpacing: -0.3,
  },
  emptySubtitle: {
    fontSize: 13.5,
    lineHeight: 20,
    color: "#71717A",
    textAlign: "center",
    maxWidth: 290,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  listContent: {
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
    paddingHorizontal: isWeb ? 32 : 16,
    paddingTop: 10,
  },
  listTopBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
    gap: 10,
    flexWrap: "wrap",
  },
  listTopCount: {
    fontSize: 13,
    fontWeight: "700",
    color: "#71717A",
  },
  listTopActions: {
    flexDirection: "row",
    gap: 8,
  },
  topLinkBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#18181B",
  },
  topLinkText: {
    color: "#FFFFFF",
    fontSize: 11.5,
    fontWeight: "700",
  },
  topClearBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E4E4E7",
  },
  topClearText: {
    color: "#DC2626",
    fontSize: 11.5,
    fontWeight: "700",
  },
  inboxList: {
    gap: 10,
  },
  inboxItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.05)",
    boxShadow: "0px 4px 14px rgba(24, 24, 27, 0.04)",
    elevation: 1,
  },
  inboxItemUnread: {
    borderColor: "#18181B",
  },
  inboxIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  inboxItemBody: {
    flex: 1,
    minWidth: 0,
  },
  inboxItemTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  inboxItemTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#18181B",
    flex: 1,
  },
  inboxItemTime: {
    fontSize: 11,
    color: "#71717A",
  },
  inboxItemText: {
    fontSize: 12.5,
    color: "#52525B",
    marginTop: 2,
    lineHeight: 18,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
    backgroundColor: "#18181B",
  },
});
