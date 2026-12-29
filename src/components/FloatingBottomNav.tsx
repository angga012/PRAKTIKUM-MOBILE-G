import Ionicons from "@expo/vector-icons/Ionicons";
import { router, type Href } from "expo-router";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@/contexts/AuthContexts";
import { useFavorites } from "@/contexts/FavoritesContext";
import { useSewa } from "@/contexts/SewaContext";
import { useResponsive } from "@/hooks/use-responsive";

export type BottomTabKey =
  | "beranda"
  | "disukai"
  | "posting"
  | "katalog"
  | "konfirmasi"
  | "pesanan"
  | "profil";

type FloatingBottomNavProps = {
  activeTab?: BottomTabKey;
};

type TabConfig = {
  key: BottomTabKey;
  label: string;
  route: Href;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
  adminOnly?: boolean;
  userOnly?: boolean;
};

const TABS: TabConfig[] = [
  {
    key: "beranda",
    label: "Beranda",
    route: "/",
    icon: "home-outline",
    activeIcon: "home",
  },
  {
    key: "disukai",
    label: "Disukai",
    route: "/disukai",
    icon: "heart-outline",
    activeIcon: "heart",
    userOnly: true,
  },
  {
    key: "posting",
    label: "Posting",
    route: "/admin?tab=posting",
    icon: "add-circle-outline",
    activeIcon: "add-circle",
    adminOnly: true,
  },
  {
    key: "katalog",
    label: "Katalog",
    route: "/admin?tab=katalog",
    icon: "albums-outline",
    activeIcon: "albums",
    adminOnly: true,
  },
  {
    key: "konfirmasi",
    label: "Konfirmasi",
    route: "/admin?tab=pesanan",
    icon: "checkmark-done-outline",
    activeIcon: "checkmark-done",
    adminOnly: true,
  },
  {
    key: "pesanan",
    label: "Sewa",
    route: "/pesanan",
    icon: "cube-outline",
    activeIcon: "cube",
    userOnly: true,
  },
  {
    key: "profil",
    label: "Profil",
    route: "/profil",
    icon: "person-outline",
    activeIcon: "person",
  },
];

export default function FloatingBottomNav({
  activeTab,
}: FloatingBottomNavProps) {
  const insets = useSafeAreaInsets();
  const { isCompact, isMobile } = useResponsive();
  const { isAdmin, session } = useAuth();
  const { pesananList } = useSewa();
  const { totalLikedCount } = useFavorites();

  const userEmail = (session?.user.email ?? "-").toLowerCase();
  const userId = session?.user.id;
  const myOrdersCount = pesananList.filter(
    (order) =>
      (userId && order.userId === userId) ||
      order.penyewaEmail.toLowerCase() === userEmail,
  ).length;
  const pendingOrdersCount = pesananList.filter(
    (order) => order.status === "Menunggu Verifikasi",
  ).length;

  const visibleTabs = TABS.filter(
    (tab) => (!tab.adminOnly || isAdmin) && (!tab.userOnly || !isAdmin),
  );
  const bottomOffset =
    Platform.OS === "web" && !isMobile ? 18 : Math.max(insets.bottom + 10, 14);
  const sideInset = isCompact ? 10 : 16;

  const handleNavigate = (tab: TabConfig) => {
    if (tab.key === activeTab) return;
    router.replace(tab.route);
  };

  return (
    <View
      pointerEvents="box-none"
      style={[
        navStyles.wrapper,
        { bottom: bottomOffset, left: sideInset, right: sideInset },
      ]}
    >
      <View
        style={[
          navStyles.pillContainer,
          isAdmin && navStyles.pillContainerAdmin,
          isCompact && navStyles.pillContainerCompact,
        ]}
      >
        {visibleTabs.map((tab) => {
          const isActive = tab.key === activeTab;
          const badgeCount =
            tab.key === "pesanan"
              ? myOrdersCount
              : tab.key === "konfirmasi"
                ? pendingOrdersCount
                : tab.key === "disukai" && !isActive
                  ? totalLikedCount
                  : 0;

          return (
            <Pressable
              key={tab.key}
              accessibilityRole="button"
              accessibilityLabel={tab.label}
              accessibilityState={{ selected: isActive }}
              onPress={() => handleNavigate(tab)}
              style={({ pressed }) => [
                navStyles.tabItem,
                isAdmin && navStyles.tabItemCompact,
                isCompact && navStyles.tabItemVeryCompact,
                isActive && navStyles.tabItemActive,
                isActive && isAdmin && navStyles.tabItemActiveCompact,
                isActive && isCompact && navStyles.tabItemActiveVeryCompact,
                pressed && navStyles.tabPressed,
              ]}
            >
              <View style={navStyles.iconWrap}>
                <Ionicons
                  name={isActive ? tab.activeIcon : tab.icon}
                  size={20}
                  color={isActive ? "#FFFFFF" : "#18181B"}
                />
                {badgeCount > 0 && !isActive && (
                  <View
                    style={[
                      navStyles.badge,
                      tab.key === "disukai" && navStyles.badgePurple,
                    ]}
                  >
                    <Text style={navStyles.badgeText}>
                      {badgeCount > 99 ? "99+" : badgeCount}
                    </Text>
                  </View>
                )}
              </View>

              {isActive && (
                <Text
                  style={[
                    navStyles.activeLabel,
                    isAdmin && navStyles.activeLabelCompact,
                  ]}
                  numberOfLines={1}
                >
                  {tab.label}
                </Text>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const navStyles = StyleSheet.create({
  wrapper: {
    position: "absolute",
    left: 16,
    right: 16,
    alignItems: "center",
    zIndex: 40,
  },
  pillContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FFFFFF",
    borderRadius: 999,
    padding: 6,
    gap: 6,
    width: "100%",
    maxWidth: 344,
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.06)",
    boxShadow: "0px 14px 34px rgba(24, 24, 27, 0.14)",
    elevation: 10,
  },
  pillContainerAdmin: {
    maxWidth: 420,
    gap: 2,
    paddingHorizontal: 5,
  },
  pillContainerCompact: {
    gap: 2,
    padding: 5,
  },
  tabItem: {
    height: 46,
    minWidth: 52,
    paddingHorizontal: 14,
    borderRadius: 999,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  tabItemCompact: {
    minWidth: 40,
    paddingHorizontal: 9,
  },
  tabItemVeryCompact: {
    minWidth: 36,
    paddingHorizontal: 7,
  },
  tabItemActive: {
    backgroundColor: "#18181B",
    paddingHorizontal: 18,
    boxShadow: "0px 6px 14px rgba(24, 24, 27, 0.28)",
    elevation: 4,
  },
  tabItemActiveCompact: {
    paddingHorizontal: 12,
    gap: 5,
    flexShrink: 1,
  },
  tabItemActiveVeryCompact: {
    paddingHorizontal: 10,
    gap: 4,
    flexShrink: 1,
  },
  tabPressed: {
    opacity: 0.84,
    transform: [{ scale: 0.97 }],
  },
  iconWrap: {
    position: "relative",
    alignItems: "center",
    justifyContent: "center",
  },
  activeLabel: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  activeLabelCompact: {
    fontSize: 12.5,
  },
  badge: {
    position: "absolute",
    top: -6,
    right: -9,
    minWidth: 17,
    height: 17,
    borderRadius: 999,
    paddingHorizontal: 4,
    backgroundColor: "#18181B",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: "#FFFFFF",
  },
  badgePurple: {
    backgroundColor: "#18181B",
  },
  badgeText: {
    color: "#FFFFFF",
    fontSize: 9.5,
    fontWeight: "800",
  },
});
