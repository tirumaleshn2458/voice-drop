import React, { useCallback, useEffect, useRef } from "react"
import { Dimensions, Pressable, StyleSheet, View } from "react-native"
import { Gesture, GestureDetector } from "react-native-gesture-handler"
import Animated, {
  Easing,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated"
import { RModal } from "./RModal"
import { height, width } from "../../constants"

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window")

const DEFAULT_OPEN_DURATION = 260
const DEFAULT_CLOSE_DURATION = 220

function getAxis(direction) {
  return direction === "left" || direction === "right" ? "x" : "y"
}

function getScreenOffset(direction) {
  switch (direction) {
    case "left":
      return -SCREEN_WIDTH - 16
    case "right":
      return SCREEN_WIDTH + 16
    case "top":
      return -SCREEN_HEIGHT - 16
    case "bottom":
      return SCREEN_HEIGHT + 16
    default:
      return SCREEN_WIDTH + 16
  }
}

function getGestureDistance(direction, tx, ty) {
  if (direction === "right") return Math.max(0, tx)
  if (direction === "left") return Math.max(0, -tx)
  if (direction === "bottom") return Math.max(0, ty)
  if (direction === "top") return Math.max(0, -ty)
  return 0
}

function getGestureVelocity(direction, vx, vy) {
  if (direction === "right") return Math.max(0, vx)
  if (direction === "left") return Math.max(0, -vx)
  if (direction === "bottom") return Math.max(0, vy)
  if (direction === "top") return Math.max(0, -vy)
  return 0
}

export default function SwipeToClose({
  children,
  visible = false,
  onClose = () => {},

  // mode: "position" | "direction"
  mode = "direction",

  // position mode
  fromPosition,

  // backwards-compatible aliases
  renderFromOrigin = false,
  origin,

  // direction mode
  direction = "right", // right | left | bottom | top

  // visuals
  backgroundColor = "#000",
  borderRadius = 18,
  backdropOpacity = 0.35,

  // behavior
  enableSwipeToClose = true,
  closeOnBackdropPress = true,
  openDuration = DEFAULT_OPEN_DURATION,
  closeDuration = DEFAULT_CLOSE_DURATION,

  // optional passthrough to RModal
  modalProps,
}) {
  const onCloseRef = useRef(onClose)

  const progress = useSharedValue(0)
  const drag = useSharedValue(0)
  const isClosing = useSharedValue(false)

  const initialOrigin = fromPosition || origin
  const originX = useSharedValue(initialOrigin?.x ?? 0)
  const originY = useSharedValue(initialOrigin?.y ?? 0)
  const startWidth = useSharedValue(initialOrigin?.width ?? SCREEN_WIDTH)
  const startHeight = useSharedValue(initialOrigin?.height ?? SCREEN_HEIGHT)

  const renderFromPosition = (mode === "position" || renderFromOrigin) && !!(fromPosition || origin)

  const axis = getAxis(direction)
  const threshold = axis === "x" ? SCREEN_WIDTH * 0.25 : SCREEN_HEIGHT * 0.22
  const velocityThreshold = axis === "x" ? 0.9 : 1.0
  const offscreenOffset = getScreenOffset(direction)
  const dragMax = axis === "x" ? SCREEN_WIDTH : SCREEN_HEIGHT

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    const nextOrigin = fromPosition || origin
    if (!nextOrigin) return

    originX.value = nextOrigin.x ?? 0
    originY.value = nextOrigin.y ?? 0
    startWidth.value = nextOrigin.width ?? SCREEN_WIDTH
    startHeight.value = nextOrigin.height ?? SCREEN_HEIGHT
  }, [fromPosition, origin, originX, originY, startWidth, startHeight])

  useEffect(() => {
    if (!visible) {
      isClosing.value = false
      progress.value = 0
      drag.value = 0
      return
    }

    isClosing.value = false
    progress.value = 0
    drag.value = 0

    progress.value = withTiming(1, {
      duration: openDuration,
      easing: Easing.out(Easing.cubic),
    })
  }, [visible, openDuration, progress, drag, isClosing])

  const invokeClose = useCallback(() => {
    requestAnimationFrame(() => {
      onCloseRef.current?.()
    })
  }, [])

  const closeFromBackdrop = useCallback(() => {
    if (!closeOnBackdropPress || !visible || isClosing.value) return

    isClosing.value = true
    drag.value = withTiming(0, { duration: 120 })
    progress.value = withTiming(
      0,
      {
        duration: closeDuration,
        easing: Easing.out(Easing.cubic),
      },
      (finished) => {
        if (finished) {
          runOnJS(invokeClose)()
        }
      }
    )
  }, [closeOnBackdropPress, visible, closeDuration, drag, isClosing, progress, invokeClose])

  let panGesture = Gesture.Pan().enabled(enableSwipeToClose)

  if (axis === "x") {
    panGesture = panGesture.activeOffsetX([-8, 8]).failOffsetY([-12, 12])
  } else {
    panGesture = panGesture.activeOffsetY([-8, 8]).failOffsetX([-12, 12])
  }

  panGesture = panGesture
    .onUpdate((event) => {
      if (isClosing.value) return
      const distance = getGestureDistance(direction, event.translationX, event.translationY)
      drag.value = Math.min(distance, dragMax)
    })
    .onEnd((event) => {
      if (isClosing.value) return

      const distance = getGestureDistance(direction, event.translationX, event.translationY)
      const velocity = getGestureVelocity(direction, event.velocityX, event.velocityY)
      const shouldClose = distance > threshold || velocity > velocityThreshold

      if (shouldClose) {
        isClosing.value = true
        drag.value = withTiming(0, { duration: 120 })
        progress.value = withTiming(
          0,
          {
            duration: closeDuration,
            easing: Easing.out(Easing.cubic),
          },
          (finished) => {
            if (finished) {
              runOnJS(invokeClose)()
            }
          }
        )
      } else {
        drag.value = withTiming(0, {
          duration: 180,
          easing: Easing.out(Easing.cubic),
        })
      }
    })

  const backdropAnimatedStyle = useAnimatedStyle(() => ({
    opacity: progress.value * backdropOpacity,
  }))

  const contentAnimatedStyle = useAnimatedStyle(() => {
    if (renderFromPosition) {
      const currentWidth = startWidth.value + (SCREEN_WIDTH - startWidth.value) * progress.value
      const currentHeight = startHeight.value + (SCREEN_HEIGHT - startHeight.value) * progress.value

      const baseX = originX.value * (1 - progress.value)
      const baseY = originY.value * (1 - progress.value)

      let dragX = 0
      let dragY = 0

      if (axis === "x") {
        dragX = direction === "right" ? drag.value : direction === "left" ? -drag.value : 0
      } else {
        dragY = direction === "bottom" ? drag.value : direction === "top" ? -drag.value : 0
      }

      return {
        position: "absolute",
        left: baseX + dragX,
        top: baseY + dragY,
        width: currentWidth,
        height: currentHeight,
        borderRadius: borderRadius * (1 - progress.value),
        opacity: progress.value,
        overflow: "hidden",
      }
    }

    const enterTranslate = interpolate(progress.value, [0, 1], [offscreenOffset, 0])

    let translateX = 0
    let translateY = 0

    if (axis === "x") {
      translateX =
        (progress.value < 1 ? enterTranslate : 0) +
        (direction === "right" ? drag.value : direction === "left" ? -drag.value : 0)
    } else {
      translateY =
        (progress.value < 1 ? enterTranslate : 0) +
        (direction === "bottom" ? drag.value : direction === "top" ? -drag.value : 0)
    }

    return {
      ...StyleSheet.absoluteFillObject,
      transform: [{ translateX }, { translateY }],
      opacity: progress.value,
      overflow: "hidden",
    }
  })

  if (!visible) return null

  return (
    <View style={[styles.root, {height: height, width: width}]}>
      <Animated.View pointerEvents="none" style={[styles.backdrop, backdropAnimatedStyle]} />

      {closeOnBackdropPress ? (
        <Pressable style={styles.backdropPressable} onPress={closeFromBackdrop} />
      ) : null}

      <GestureDetector gesture={panGesture}>
        <Animated.View
          style={[
            styles.overlay,
            contentAnimatedStyle,
            { backgroundColor },
            !renderFromPosition && styles.fullScreen,
          ]}
        >
          {children}
        </Animated.View>
      </GestureDetector>
    </View>
  )
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "#000",
  },
  backdropPressable: {
    ...StyleSheet.absoluteFillObject,
  },
  overlay: {
    zIndex: 999,
    elevation: 999,
  },
  fullScreen: {
    ...StyleSheet.absoluteFillObject,
  },
})
