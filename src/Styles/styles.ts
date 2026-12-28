import { Platform, StyleSheet } from "react-native";

const isWeb = Platform.OS === "web";

export const styles = StyleSheet.create({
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
    paddingBottom: 112,
  },

  topHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 18,
    gap: 12,
  },

  greeting: {
    fontSize: 13,
    color: "rgba(255, 255, 255, 0.88)",
    fontWeight: "500",
    marginBottom: 2,
  },

  welcome: {
    fontSize: isWeb ? 22 : 18,
    fontWeight: "700",
    color: "#FFFFFF",
    lineHeight: isWeb ? 28 : 23,
  },

  summaryRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 22,
    marginBottom: 24,
  },

  summaryCard: {
    flex: 1,
    minWidth: 0,
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: isWeb ? 16 : 12,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.06)",
    boxShadow: "0px 6px 16px rgba(24, 24, 27, 0.04)",
  },

  summaryIcon: {
    width: isWeb ? 42 : 38,
    height: isWeb ? 42 : 38,
    borderRadius: 12,
    backgroundColor: "#FFF2EE",
    justifyContent: "center",
    alignItems: "center",
    marginRight: isWeb ? 12 : 10,
    borderWidth: 1,
    borderColor: "#FFDAD0",
  },

  summaryNumber: {
    fontSize: isWeb ? 16 : 14,
    fontWeight: "800",
    color: "#18181B",
  },

  summaryLabel: {
    fontSize: 11,
    color: "#71717A",
    marginTop: 2,
  },

  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    gap: 12,
    marginBottom: 14,
  },

  sectionTitle: {
    fontSize: isWeb ? 22 : 19,
    fontWeight: "800",
    color: "#18181B",
    letterSpacing: -0.3,
  },

  sectionSubtitle: {
    fontSize: 12,
    color: "#71717A",
    marginTop: 3,
  },

  totalAlat: {
    fontSize: 12,
    fontWeight: "700",
    color: "#E8502C",
    marginBottom: 2,
  },

  alatGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 14,
  },

  alatItem: {
    width: "48.5%",
    marginBottom: 2,
  },

  bottomNav: {
    position: "absolute",
    bottom: 0,
    width: "100%",
    maxWidth: isWeb ? 1600 : 900,
    minHeight: 70,
    backgroundColor: "rgba(255, 255, 255, 0.96)",
    borderTopWidth: 1,
    borderTopColor: "rgba(24, 24, 27, 0.08)",
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: isWeb ? 120 : 28,
    alignSelf: "center",
    boxShadow: "0px -4px 18px rgba(24, 24, 27, 0.05)",
  },

  navItem: {
    minWidth: 92,
    height: 52,
    alignItems: "center",
    justifyContent: "center",
  },

  navActive: {
    fontSize: 11,
    fontWeight: "700",
    color: "#18181B",
    marginTop: 3,
  },

  navText: {
    fontSize: 11,
    fontWeight: "500",
    color: "#71717A",
    marginTop: 3,
  },
});
