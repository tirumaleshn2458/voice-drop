import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  FadeInRight,
  interpolate,
  interpolateColor,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import { width as screenWidth } from "../../constants";
import { DS } from "../designSystem";
import { useTheme } from "../features/utils/theme";
import { RAnimatedText } from "./RAnimatedText";
import { RView } from "./RView";
import { RIcon } from "./RIcon";
import { RTouch } from "./RTouch";

const TabItem = ({
  label,
  icon,
  iconProps,
  idx,
  onPress,
  setTabLayout,
  tabStyle,
  textProps,
  scrollX,
  pageWidth,
  colors,
}) => {
  const animatedTextStyle = useAnimatedStyle(() => {
    const currentPage = scrollX.value / pageWidth;
    const progress = Math.min(1, Math.abs(currentPage - idx));
    const activeColor = colors?.textHigh || DS.COLORS_DARK.textHigh;
    const inactiveColor =
      colors?.textMuted || colors?.textLow || DS.COLORS_DARK.textMuted;

    return {
      color: interpolateColor(
        progress,
        [0, 1],
        [activeColor, inactiveColor]
      ),
    };
  });

  const animatedOpacityStyle = useAnimatedStyle(() => {
    const currentPage = scrollX.value / pageWidth;
    const progress = Math.min(1, Math.abs(currentPage - idx));

    return {
      opacity: interpolate(progress, [0, 1], [1, 0.5]),
    };
  });

  return (
    <RTouch
      style={[styles.tab, tabStyle]}
      onPress={onPress}
      onLayout={(e) => {
        const { width, x } = e.nativeEvent.layout;
        setTabLayout(idx, { width, x });
      }}
    >
      {icon ? (
        <Animated.View style={animatedOpacityStyle}>
          <RIcon name={icon} {...iconProps} />
        </Animated.View>
      ) : (
        <RAnimatedText
          type="T4"
          style={[animatedTextStyle, textProps?.style]}
          {...textProps}
        >
          {label}
        </RAnimatedText>
      )}
    </RTouch>
  );
};

export const RListSwitcher = ({
  tabs = [],
  pageWidth = screenWidth,
  indicatorColor,
  initialIndex = 0,
  activeIndex,
  onIndexChange,
  tabRowStyle,
  tabStyle,
  tabTextProps,
  contentContainerStyle,
  containerStyle,
}) => {
  const theme = useTheme();
  const colors = theme?.themeColors || DS.COLORS_DARK;
  const scrollRef = useRef(null);
  const isProgrammaticScroll = useRef(false);
  const lastSyncedControlledIndexRef = useRef(initialIndex);
  const scrollX = useSharedValue(initialIndex * pageWidth);
  const [tabLayouts, setTabLayouts] = useState({});
  const [internalIndex, setInternalIndex] = useState(initialIndex);
  const isControlled = activeIndex !== undefined;
  const currentIndex = isControlled ? activeIndex : internalIndex;
  const resolvedIndicatorColor = indicatorColor || colors.primary;

  const tabsWithKeys = useMemo(
    () =>
      tabs.map((tab, idx) => ({
        key: tab.key || `tab-${idx}`,
        ...tab,
      })),
    [tabs]
  );
  const tabCount = tabsWithKeys.length;
  const hasMultipleTabs = tabCount > 1;

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollX.value = event.contentOffset.x;
    },
  });

  const indicatorTabStyle = useAnimatedStyle(() => {
    const layoutTabCount = tabsWithKeys.length || 1;
    if (Object.keys(tabLayouts).length !== layoutTabCount) {
      return {
        width: pageWidth / Math.max(layoutTabCount * 1.6, 1),
        transform: [
          {
            translateX:
              (scrollX.value / pageWidth) *
              (pageWidth / Math.max(layoutTabCount * 1.6, 1)),
          },
        ],
      };
    }
    if (layoutTabCount <= 1) {
      const onlyTabWidth = tabLayouts[0]?.width || pageWidth;
      const onlyTabX = tabLayouts[0]?.x || 0;
      return {
        width: onlyTabWidth,
        transform: [{ translateX: onlyTabX }],
      };
    }

    const currentPage = scrollX.value / pageWidth;
    const inputRange = tabsWithKeys.map((_, i) => i);
    const widthOutputRange = tabsWithKeys.map(
      (_, i) => tabLayouts[i]?.width || pageWidth / layoutTabCount
    );
    const xOutputRange = tabsWithKeys.map(
      (_, i) => tabLayouts[i]?.x || i * (pageWidth / layoutTabCount)
    );
    const indicatorWidth = interpolate(currentPage, inputRange, widthOutputRange);
    const indicatorX = interpolate(currentPage, inputRange, xOutputRange);
    return {
      width: indicatorWidth,
      transform: [{ translateX: indicatorX }],
    };
  }, [tabLayouts, pageWidth, tabsWithKeys.length]);

  const setTabLayout = (idx, layout) =>
    setTabLayouts((prev) => ({ ...prev, [idx]: layout }));

  const scrollToPage = useCallback((index, animated = true) => {
    const safeIndex = Number.isFinite(index) ? index : 0;
    const maxIndex = Math.max(tabCount - 1, 0);
    const boundedIndex = Math.max(0, Math.min(safeIndex, maxIndex));
    const x = boundedIndex * pageWidth;
    scrollX.value = x;

    const node = scrollRef.current?.getNode?.() || scrollRef.current;
    if (!node?.scrollTo) return;
    isProgrammaticScroll.current = true;
    try {
      node?.scrollTo?.({ x, y: 0, animated });
    } catch (error) {}
  }, [pageWidth, scrollX, tabCount]);

  const handleIndexChange = (nextIndex) => {
    const maxIndex = Math.max(tabCount - 1, 0);
    const boundedIndex = Math.max(0, Math.min(nextIndex, maxIndex));
    if (boundedIndex === currentIndex) return;
    if (!isControlled) setInternalIndex(boundedIndex);
    onIndexChange?.(boundedIndex, tabsWithKeys[boundedIndex]);
  };

  const onMomentumScrollEnd = (e) => {
    if (!hasMultipleTabs) return;
    if (isProgrammaticScroll.current) {
      isProgrammaticScroll.current = false;
      return;
    }
    const page = Math.round(e.nativeEvent.contentOffset.x / pageWidth);
    handleIndexChange(page);
  };

  useEffect(() => {
    if (!isControlled) return;
    const maxIndex = Math.max(tabCount - 1, 0);
    const nextIndex = Math.max(
      0,
      Math.min(Number.isFinite(activeIndex) ? activeIndex : 0, maxIndex)
    );
    if (lastSyncedControlledIndexRef.current === nextIndex) return;
    lastSyncedControlledIndexRef.current = nextIndex;
    scrollToPage(nextIndex, true);
  }, [activeIndex, isControlled, scrollToPage, tabCount]);

  useEffect(() => {
    if (isControlled) return;
    const maxIndex = Math.max(tabCount - 1, 0);
    if (internalIndex <= maxIndex) return;
    setInternalIndex(maxIndex);
    scrollToPage(maxIndex, false);
  }, [internalIndex, isControlled, scrollToPage, tabCount]);

  return (
    <Animated.View entering={FadeInRight} style={[styles.container, { width: pageWidth }, containerStyle]}>
      <RView
        row
        itemsCenter
        mx={"md"}
        style={[styles.tabRow, tabRowStyle]}
      >
        {tabsWithKeys.map((tab, idx) => (
          <TabItem
            key={tab.key}
            label={tab.label}
            icon={tab.icon}
            iconProps={tab.iconProps}
            idx={idx}
            scrollX={scrollX}
            pageWidth={pageWidth}
            tabLayouts={tabLayouts}
            setTabLayout={setTabLayout}
            onPress={() => {
              if (!hasMultipleTabs || idx === currentIndex) return;
              handleIndexChange(idx);
              scrollToPage(idx, true);
            }}
            tabStyle={tabStyle}
            textProps={tabTextProps}
            colors={colors}
          />
        ))}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.indicator,
            { backgroundColor: resolvedIndicatorColor },
            indicatorTabStyle,
          ]}
        />
      </RView>

      <Animated.ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        scrollEnabled={hasMultipleTabs}
        showsHorizontalScrollIndicator={false}
        style={[styles.scroll, { width: pageWidth }, contentContainerStyle]}
        onMomentumScrollEnd={onMomentumScrollEnd}
        onScroll={scrollHandler}
        scrollEventThrottle={16}
      >
        {tabsWithKeys.map((tab, idx) => {
          const content =
            typeof tab.render === "function"
              ? tab.render(tab, idx)
              : tab.content;
          return (
            <View
              key={tab.key}
              style={[styles.page, { width: pageWidth }, tab.pageStyle]}
            >
              {content}
            </View>
          );
        })}
      </Animated.ScrollView>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  tabRow: {
    position: "relative",
    backgroundColor: "transparent",
    justifyContent: "flex-start",
    gap: 10,
  },
  tab: {
    paddingTop: 15,
    paddingBottom: 15,
    alignItems: "center",
    width: screenWidth / 4,
  },
  indicator: {
    position: "absolute",
    height: 3,
    bottom: 0,
    borderRadius: 2,
  },
  scroll: {
    paddingTop: 0,
  },
  page: {
    padding: 10,
    paddingTop: 0,
  },
});

export const RListSwitcherTab = TabItem;
