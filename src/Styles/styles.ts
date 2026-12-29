import { StyleSheet } from "react-native";

export const styles = StyleSheet.create({
  outerContainer: {
    flex: 1,
    backgroundColor: "#F7F5F4",
    alignItems: "center",
  },

  container: {
    flex: 1,
    width: "100%",
    maxWidth: 1600,
    backgroundColor: "#F7F5F4",
    alignSelf: "center",
    overflow: "hidden",
  },

  content: {
    width: "100%",
    maxWidth: 1450,
    alignSelf: "center",
    paddingHorizontal: 16,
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
    color: "#52525B",
    fontWeight: "500",
    marginBottom: 2,
  },

  welcome: {
    fontSize: 18,
    fontWeight: "700",
    color: "#18181B",
    lineHeight: 23,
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
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(24, 24, 27, 0.06)",
    boxShadow: "0px 6px 16px rgba(24, 24, 27, 0.04)",
  },

  summaryIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "#F4F4F5",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 10,
    borderWidth: 1,
    borderColor: "#E4E4E7",
  },

  summaryNumber: {
    fontSize: 14,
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
    fontSize: 19,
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
    color: "#18181B",
    marginBottom: 2,
  },

  alatGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-start",
    columnGap: 12,
    rowGap: 14,
  },

  alatItem: {
    marginBottom: 2,
  },

  bottomNav: {
    position: "absolute",
    bottom: 0,
    width: "100%",
    maxWidth: 1600,
    minHeight: 70,
    backgroundColor: "rgba(255, 255, 255, 0.96)",
    borderTopWidth: 1,
    borderTopColor: "rgba(24, 24, 27, 0.08)",
    flexDirection: "row",
    justifyContent: "space-evenly",
    alignItems: "center",
    gap: 12,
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
