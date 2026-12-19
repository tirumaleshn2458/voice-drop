import React, {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { InteractionManager, StyleSheet, useWindowDimensions } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetView,
} from '@gorhom/bottom-sheet';

import { DS } from '../../designSystem';
import { useTheme } from '../../../customStyles/main';

const DEFAULT_SNAP_POINTS = ['50%'];
const ZERO_INSETS = Object.freeze({
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
});

const styles = StyleSheet.create({
  contentContainer: {
    flexGrow: 1,
  },
});

const areSnapPointsEqual = (prev, next) => {
  if (prev === next) {return true;}
  if (!Array.isArray(prev) || !Array.isArray(next) || prev.length !== next.length) {
    return false;
  }

  for (let i = 0; i < prev.length; i += 1) {
    if (prev[i] !== next[i]) {
      return false;
    }
  }

  return true;
};

const normalizeSnapPoints = (snapPoints) => {
  if (!Array.isArray(snapPoints) || snapPoints.length === 0) {
    return DEFAULT_SNAP_POINTS;
  }

  return snapPoints.map((point) => {
    if (typeof point === 'number' && Number.isFinite(point)) {
      return point;
    }

    return String(point);
  });
};

const EmptyHandle = () => null;

const RBottomSheetBase = (
  {
    children,
    visible,
    snapPoints = DEFAULT_SNAP_POINTS,
    showHandle = true,
    showBackdrop = true,
    enableDynamicSizing = false,
    animateOnMount = false,
    enablePanDownToClose = true,
    lazyMount = false,
    unmountOnClose = false,
    containerHeight,
    containerLayoutState: providedContainerLayoutState,
    backgroundStyle,
    handleIndicatorStyle,
    contentContainerStyle,
    backdropOpacity = 0.5,
    onChange,
    onDismiss,
    ...bottomSheetProps
  },
  ref
) => {
  const theme = useTheme();
  const colors = theme?.themeColors || DS.COLORS_DARK;
  const sheetRef = useRef(null);
  const interactionTaskRef = useRef(null);
  const { height: windowHeight } = useWindowDimensions();
  const fallbackContainerLayoutState = useSharedValue({
    height: windowHeight,
    offset: ZERO_INSETS,
  });

  const [isContentMounted, setIsContentMounted] = useState(!lazyMount);

  const normalizedSnapPoints = useMemo(() => normalizeSnapPoints(snapPoints), [snapPoints]);
  const stableSnapPointsRef = useRef(normalizedSnapPoints);

  if (!areSnapPointsEqual(stableSnapPointsRef.current, normalizedSnapPoints)) {
    stableSnapPointsRef.current = normalizedSnapPoints;
  }

  const stableSnapPoints = stableSnapPointsRef.current;

  const sheetBackgroundStyle = useMemo(
    () => [{ backgroundColor: colors.surfaceBottomSheet || colors.bgCard }, backgroundStyle],
    [backgroundStyle, colors.bgCard, colors.surfaceBottomSheet]
  );
  const sheetHandleIndicatorStyle = useMemo(
    () => [{ backgroundColor: colors.iconLow || colors.iconHigh }, handleIndicatorStyle],
    [colors.iconHigh, colors.iconLow, handleIndicatorStyle]
  );
  const sheetContentContainerStyle = useMemo(
    () => [styles.contentContainer, contentContainerStyle],
    [contentContainerStyle]
  );

  const resolvedContainerHeight = containerHeight ?? windowHeight;
  const resolvedContainerLayoutState =
    providedContainerLayoutState || fallbackContainerLayoutState;

  useEffect(() => {
    if (providedContainerLayoutState) {
      return;
    }

    const current = fallbackContainerLayoutState.value;
    if (current?.height === resolvedContainerHeight) {
      return;
    }

    fallbackContainerLayoutState.value = {
      ...(current || {}),
      height: resolvedContainerHeight,
      offset: current?.offset || ZERO_INSETS,
    };
  }, [
    fallbackContainerLayoutState,
    providedContainerLayoutState,
    resolvedContainerHeight,
  ]);

  const open = useCallback(() => {
    sheetRef.current?.present();
  }, []);

  const close = useCallback(() => {
    sheetRef.current?.dismiss();
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      open,
      close,
      present: open,
      dismiss: close,
      snapToIndex: (index) => sheetRef.current?.snapToIndex?.(index),
    }),
    [open, close]
  );

  useEffect(() => {
    if (typeof visible !== 'boolean') {
      return;
    }

    if (visible) {
      open();
      return;
    }

    close();
  }, [close, open, visible]);

  const handleSheetChange = useCallback(
    (sheetIndex) => {
      if (lazyMount && sheetIndex >= 0 && !isContentMounted) {
        interactionTaskRef.current?.cancel?.();
        interactionTaskRef.current = InteractionManager.runAfterInteractions(() => {
          setIsContentMounted(true);
        });
      }

      if (lazyMount && unmountOnClose && sheetIndex === -1) {
        setIsContentMounted(false);
      }

      onChange?.(sheetIndex);
    },
    [isContentMounted, lazyMount, onChange, unmountOnClose]
  );

  const handleDismiss = useCallback(() => {
    interactionTaskRef.current?.cancel?.();

    if (lazyMount && unmountOnClose) {
      setIsContentMounted(false);
    }

    onDismiss?.();
  }, [lazyMount, onDismiss, unmountOnClose]);

  const renderBackdrop = useCallback(
    (props) => {
      if (!showBackdrop) {
        return null;
      }

      return (
        <BottomSheetBackdrop
          {...props}
          appearsOnIndex={0}
          disappearsOnIndex={-1}
          opacity={backdropOpacity}
        />
      );
    },
    [backdropOpacity, showBackdrop]
  );

  useEffect(() => {
    if (!lazyMount && !isContentMounted) {
      setIsContentMounted(true);
    }
  }, [isContentMounted, lazyMount]);

  useEffect(() => {
    return () => {
      interactionTaskRef.current?.cancel?.();
    };
  }, []);

  const shouldRenderContent = !lazyMount || isContentMounted;

  return (
    <BottomSheetModal
      ref={sheetRef}
      snapPoints={stableSnapPoints}
      enableDynamicSizing={enableDynamicSizing}
      animateOnMount={animateOnMount}
      onChange={handleSheetChange}
      onDismiss={handleDismiss}
      enablePanDownToClose={enablePanDownToClose}
      backgroundStyle={sheetBackgroundStyle}
      handleComponent={showHandle ? undefined : EmptyHandle}
      handleIndicatorStyle={sheetHandleIndicatorStyle}
      backdropComponent={renderBackdrop}
      containerLayoutState={resolvedContainerLayoutState}
      {...bottomSheetProps}
    >
      <BottomSheetView style={sheetContentContainerStyle}>
        {shouldRenderContent ? children : null}
      </BottomSheetView>
    </BottomSheetModal>
  );
};

RBottomSheetBase.displayName = 'RBottomSheet';

export const RBottomSheet = memo(forwardRef(RBottomSheetBase));
