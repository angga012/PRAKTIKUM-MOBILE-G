import { useWindowDimensions } from "react-native";

export type ResponsiveLayout = {
  width: number;
  height: number;
  isCompact: boolean;
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  paddingX: number;
  gridColumns: number;
  gridGap: number;
  getCardWidth: (maxContentWidth?: number) => number;
  getTopPadding: (
    insetTop: number,
    desktopPadding?: number,
    mobilePadding?: number,
  ) => number;
  getBottomPadding: (
    insetBottom: number,
    desktopPadding?: number,
    mobilePadding?: number,
  ) => number;
};

export function useResponsive(): ResponsiveLayout {
  const { width, height } = useWindowDimensions();

  const isCompact = width < 380;
  const isMobile = width < 768;
  const isTablet = width >= 768 && width < 1024;
  const isDesktop = width >= 1024;

  const paddingX = isCompact ? 14 : isMobile ? 16 : isTablet ? 24 : 32;
  const gridColumns = isMobile ? 2 : isTablet ? 3 : 4;
  const gridGap = isCompact ? 10 : isMobile ? 12 : isTablet ? 14 : 16;

  const getCardWidth = (maxContentWidth = 1450) => {
    const containerWidth = Math.min(width, maxContentWidth);
    const innerWidth = Math.max(0, containerWidth - paddingX * 2);
    return Math.max(
      128,
      Math.floor((innerWidth - gridGap * (gridColumns - 1)) / gridColumns),
    );
  };

  const getTopPadding = (
    insetTop: number,
    desktopPadding = 24,
    mobilePadding = 16,
  ) => {
    if (!isMobile) return Math.max(insetTop, desktopPadding);
    return Math.max(insetTop + 8, mobilePadding);
  };

  const getBottomPadding = (
    insetBottom: number,
    desktopPadding = 110,
    mobilePadding = 108,
  ) => {
    if (!isMobile) return Math.max(insetBottom + 88, desktopPadding);
    return Math.max(insetBottom + 96, mobilePadding);
  };

  return {
    width,
    height,
    isCompact,
    isMobile,
    isTablet,
    isDesktop,
    paddingX,
    gridColumns,
    gridGap,
    getCardWidth,
    getTopPadding,
    getBottomPadding,
  };
}
