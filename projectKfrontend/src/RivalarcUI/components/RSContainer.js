import React, { useCallback, useEffect, useRef } from "react";
import { Dimensions, StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");

const CLOSE_THRESHOLD = SCREEN_WIDTH * 0.25;
const OPEN_OFFSET = SCREEN_WIDTH + 16;
const OPEN_DURATION = 260;
const CLOSE_DURATION = 260;
const REOPEN_DURATION = 180;

export default function SwipeToClose({
  children,
  visible = true,
  onClose = () => {},
  onClosed = () => {},
  fromPosition,
  origin,
  renderFromOrigin = false,
  backgroundColor = "#000",
  borderRadius = 18,
}) {
  const onCloseRef = useRef(onClose);
  const onClosedRef = useRef(onClosed);

  const progress = useSharedValue(0);
  const dragX = useSharedValue(0);

  const initialOrigin = fromPosition || origin;
  const originX = useSharedValue(initialOrigin?.x ?? 0);
  const originY = useSharedValue(initialOrigin?.y ?? 0);
  const startWidth = useSharedValue(initialOrigin?.width ?? SCREEN_WIDTH);
  const startHeight = useSharedValue(initialOrigin?.height ?? SCREEN_HEIGHT);

  const shouldRenderFromPosition =
    (renderFromOrigin || !!fromPosition || !!origin) && !!(fromPosition || origin);

  useEffect(() => {
    onCloseRef.current = onClose;
    onClosedRef.current = onClosed;
  }, [onClose, onClosed]);

  useEffect(() => {
    const nextOrigin = fromPosition || origin;
    if (!nextOrigin) return;

    originX.value = nextOrigin.x ?? 0;
    originY.value = nextOrigin.y ?? 0;
    startWidth.value = nextOrigin.width ?? SCREEN_WIDTH;
    startHeight.value = nextOrigin.height ?? SCREEN_HEIGHT;
  }, [fromPosition, origin, originX, originY, startHeight, startWidth]);

  const requestClose = useCallback(() => {
    onCloseRef.current?.();
  }, []);

  const finishClose = useCallback(() => {
    onClosedRef.current?.();
  }, []);

  const panGesture = Gesture.Pan()
    .onUpdate((event) => {
      if (shouldRenderFromPosition) {
        const nextProgress = 1 - Math.max(0, event.translationX) / SCREEN_WIDTH;
        progress.value = Math.max(0, Math.min(1, nextProgress));
        return;
      }

      if (event.translationX > 0) {
        dragX.value = event.translationX;
      }
    })
    .onEnd((event) => {
      const shouldClose =
        event.translationX > CLOSE_THRESHOLD || event.velocityX > 800;

      if (shouldClose) {
        if (!shouldRenderFromPosition) {
          dragX.value = withTiming(0, { duration: 120 });
        }
        runOnJS(requestClose)();
      } else {
        if (shouldRenderFromPosition) {
          progress.value = withTiming(1, {
            duration: REOPEN_DURATION,
            easing: Easing.out(Easing.cubic),
          });
          return;
        }

        dragX.value = withTiming(0, {
          duration: REOPEN_DURATION,
          easing: Easing.out(Easing.cubic),
        });
      }
    });

  const animatedStyle = useAnimatedStyle(() => {
    if (shouldRenderFromPosition) {
      const currentWidth =
        startWidth.value + (SCREEN_WIDTH - startWidth.value) * progress.value;
      const currentHeight =
        startHeight.value + (SCREEN_HEIGHT - startHeight.value) * progress.value;

      return {
        position: "absolute",
        left: originX.value * (1 - progress.value),
        top: originY.value * (1 - progress.value),
        width: currentWidth,
        height: currentHeight,
        borderRadius: borderRadius * (1 - progress.value),
        opacity: progress.value,
        overflow: "hidden",
        backgroundColor,
      };
    }

    return {
      ...StyleSheet.absoluteFillObject,
      transform: [
        {
          translateX:
            interpolate(progress.value, [0, 1], [OPEN_OFFSET, 0]) + dragX.value,
        },
      ],
      opacity: progress.value,
      overflow: "hidden",
      backgroundColor,
    };
  });

  useEffect(() => {
    cancelAnimation(progress);
    cancelAnimation(dragX);
    dragX.value = 0;
    progress.value = visible ? 0 : progress.value;

    progress.value = withTiming(
      visible ? 1 : 0,
      {
        duration: visible ? OPEN_DURATION : CLOSE_DURATION,
        easing: Easing.out(Easing.cubic),
      },
      (finished) => {
        if (finished && !visible) {
          runOnJS(finishClose)();
        }
      }
    );

    return () => {
      cancelAnimation(progress);
      cancelAnimation(dragX);
    };
  }, [dragX, finishClose, progress, visible]);

  return (
    <View style={styles.root}>
      <View style={styles.host}>
        <GestureDetector gesture={panGesture}>
          <Animated.View style={[styles.overlay, animatedStyle]}>
            {children}
          </Animated.View>
        </GestureDetector>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  host: {
    flex: 1,
    backgroundColor: "transparent",
  },
  overlay: {
    zIndex: 999,
    elevation: 999,
  },
});
