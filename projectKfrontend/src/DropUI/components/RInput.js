import React, { forwardRef, useCallback, useEffect, useRef } from "react";
import {
  Animated,
  Dimensions,
  Easing,
  Keyboard,
  Platform,
  TextInput } from
"react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { RView } from "./RView";
import { RText } from "./RText";
import { height } from "../../constants";
import { RTouch } from "./RTouch";
import { useTheme } from "../../customStyles/main";
import { DS } from "../designSystem";
import {
  computeKeyboardAvoidShift,
  normalizeKeyboardDurationMs } from
"./rTextFieldKeyboardAvoid";

const DEFAULT_KEYBOARD_AVOID_PADDING = 12;
const DEFAULT_KEYBOARD_AVOID_TOP_MARGIN = 8;

export const RTextField = forwardRef(({
  value,
  onChangeText,
  placeholder = "",
  label = "",
  icon = null,
  leftElement = null,
  rightElement = null,
  multiline = false,
  numberOfLines = 3,
  keyboardType = "default",
  secureTextEntry = false,
  autoCapitalize = "none",
  returnKeyType = "done",
  editable = true,
  rootStyle = {},
  containerStyle = {},
  style = {},
  inputStyle = {},
  labelStyle = {},
  counterStyle = {},
  errorStyle = {},
  onSubmitEditing,
  onPressContainer,
  onFocus,
  onBlur,
  errorText = "",
  showCounter = false,
  maxLength,
  caption = false,
  keyboardAvoidDynamic = false,
  keyboardAvoidPadding = DEFAULT_KEYBOARD_AVOID_PADDING,
  keyboardAvoidTopInset,
  ...rest
}, forwardedRef) => {
  const inputRef = useRef(null);
  const rootRef = useRef(null);
  const isFocusedRef = useRef(false);
  const keyboardTopRef = useRef(null);
  const lastShiftRef = useRef(0);

  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const colors = theme?.themeColors || DS.COLORS_DARK;
  const avoidTranslateY = useRef(new Animated.Value(0)).current;

  const isMultiline = !!multiline;
  const normalizedValue = typeof value === "string" ? value : `${value ?? ""}`;
  const hasMaxLength = Number.isFinite(Number(maxLength)) && Number(maxLength) > 0;
  const counterMaxLength = hasMaxLength ? Math.max(1, Math.floor(Number(maxLength))) : 0;
  const showCount = showCounter && hasMaxLength;

  const setInputRef = useCallback((node) => {
    inputRef.current = node;
    if (typeof forwardedRef === "function") {
      forwardedRef(node);
      return;
    }
    if (forwardedRef && typeof forwardedRef === "object") {
      forwardedRef.current = node;
    }
  }, [forwardedRef]);

  const animateShift = useCallback((shiftPx, durationMs = 180) => {
    const nextShift = Number.isFinite(Number(shiftPx)) ? Math.max(0, Number(shiftPx)) : 0;
    if (Math.abs(nextShift - lastShiftRef.current) < 0.5) {
      return;
    }

    lastShiftRef.current = nextShift;
    Animated.timing(avoidTranslateY, {
      toValue: -nextShift,
      duration: Math.max(80, Math.min(380, Math.round(Number(durationMs) || 180))),
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true
    }).start();
  }, [avoidTranslateY]);

  const measureAndApplyKeyboardAvoid = useCallback((durationMs = 180) => {
    if (!keyboardAvoidDynamic) {
      return;
    }

    if (!isFocusedRef.current) {
      animateShift(0, durationMs);
      return;
    }

    const node = rootRef.current;
    if (!node?.measureInWindow) {
      return;
    }

    node.measureInWindow((_x, y, _width, h) => {
      const top = Number(y);
      const heightPx = Number(h);
      if (!Number.isFinite(top) || !Number.isFinite(heightPx) || heightPx <= 0) {
        return;
      }

      const topBound = Number.isFinite(Number(keyboardAvoidTopInset)) ?
      Number(keyboardAvoidTopInset) :
      Number(insets?.top || 0) + DEFAULT_KEYBOARD_AVOID_TOP_MARGIN;

      const shiftPx = computeKeyboardAvoidShift({
        fieldTop: top,
        fieldBottom: top + heightPx,
        keyboardTop: keyboardTopRef.current,
        padding: keyboardAvoidPadding,
        topBound
      });

      animateShift(shiftPx, durationMs);
    });
  }, [
  animateShift,
  insets?.top,
  keyboardAvoidDynamic,
  keyboardAvoidPadding,
  keyboardAvoidTopInset]
  );

  const handlePressContainer = useCallback(() => {
    onPressContainer?.();
    if (editable !== false) {
      inputRef.current?.focus?.();
    }
  }, [editable, onPressContainer]);

  const handleFocus = useCallback((event) => {
    isFocusedRef.current = true;
    onFocus?.(event);

    if (keyboardAvoidDynamic) {
      requestAnimationFrame(() => {
        measureAndApplyKeyboardAvoid(160);
      });
    }
  }, [keyboardAvoidDynamic, measureAndApplyKeyboardAvoid, onFocus]);

  const handleBlur = useCallback((event) => {
    isFocusedRef.current = false;
    onBlur?.(event);

    if (keyboardAvoidDynamic) {
      animateShift(0, 140);
    }
  }, [animateShift, keyboardAvoidDynamic, onBlur]);

  const handleRootLayout = useCallback(() => {
    if (!keyboardAvoidDynamic || !isFocusedRef.current) {
      return;
    }

    requestAnimationFrame(() => {
      measureAndApplyKeyboardAvoid(120);
    });
  }, [keyboardAvoidDynamic, measureAndApplyKeyboardAvoid]);

  useEffect(() => {
    if (!keyboardAvoidDynamic) {
      return undefined;
    }

    const onKeyboardFrameOrShow = (event = {}) => {
      const screenY = Number(event?.endCoordinates?.screenY);
      const keyboardHeight = Number(event?.endCoordinates?.height);
      let keyboardTop = screenY;

      if (!Number.isFinite(keyboardTop)) {
        const windowHeight = Dimensions.get("window").height;
        keyboardTop = Number.isFinite(keyboardHeight) ?
        windowHeight - keyboardHeight :
        NaN;
      }

      keyboardTopRef.current = Number.isFinite(keyboardTop) ? keyboardTop : null;
      measureAndApplyKeyboardAvoid(normalizeKeyboardDurationMs(event?.duration));
    };

    const onKeyboardHide = (event = {}) => {
      keyboardTopRef.current = null;
      animateShift(0, normalizeKeyboardDurationMs(event?.duration));
    };

    const subscriptions = [];

    if (Platform.OS === "ios") {
      subscriptions.push(
        Keyboard.addListener("keyboardWillChangeFrame", onKeyboardFrameOrShow),
        Keyboard.addListener("keyboardWillHide", onKeyboardHide)
      );
    } else {
      subscriptions.push(
        Keyboard.addListener("keyboardDidShow", onKeyboardFrameOrShow),
        Keyboard.addListener("keyboardDidHide", onKeyboardHide)
      );
    }

    return () => {
      subscriptions.forEach((subscription) => subscription?.remove?.());
      keyboardTopRef.current = null;
      isFocusedRef.current = false;
      lastShiftRef.current = 0;
      avoidTranslateY.stopAnimation();
      avoidTranslateY.setValue(0);
    };
  }, [animateShift, avoidTranslateY, keyboardAvoidDynamic, measureAndApplyKeyboardAvoid]);

  const renderLeft = leftElement || icon;

  return (
    <Animated.View
      ref={rootRef}
      onLayout={handleRootLayout}
      style={[
      rootStyle,
      keyboardAvoidDynamic && {
        transform: [{ translateY: avoidTranslateY }]
      }]
      }>
      
      {label ?
      <RText
        type="T4"
        style={[{

          marginBottom: 6 },


        labelStyle]} opacity={0.8}>

        
          {label}
        </RText> :
      null}

      <RTouch
        onPress={handlePressContainer}
        active={false}
        disabled={editable === false && !onPressContainer}>
        
        <RView
          row
          itemsCenter
          py={isMultiline ? "md" : "sm"}
          px={"md"}
          bg={"bgInput"}
          border="thin"
          borderColor={errorText ? colors.error : "borderMedium"}
          radius={"md"}
          style={[!editable && { opacity: 0.5 }, containerStyle]}>
          
          {renderLeft ?
          <RView mr={

          8} items={
          "center"} justify={
          "center"}>

            
              {renderLeft}
            </RView> :
          null}

          <TextInput
            ref={setInputRef}
            value={normalizedValue}
            onChangeText={onChangeText}
            placeholder={placeholder}
            placeholderTextColor={colors.textMuted}
            multiline={isMultiline}
            numberOfLines={isMultiline ? numberOfLines : 1}
            keyboardType={keyboardType}
            secureTextEntry={secureTextEntry}
            autoCapitalize={autoCapitalize}
            returnKeyType={returnKeyType}
            editable={editable}
            onSubmitEditing={onSubmitEditing}
            onFocus={handleFocus}
            onBlur={handleBlur}
            maxLength={hasMaxLength ? counterMaxLength : undefined}
            style={[
            {
              flex: 1,
              paddingVertical: isMultiline ? 4 : 2,
              fontSize: 16,
              color: colors.textHigh,
              textAlignVertical: isMultiline ? "top" : "center",
              maxHeight: isMultiline ? height * 0.2 : undefined
            },
            caption && { minHeight: height * 0.1 },
            style,
            inputStyle]
            }
            {...rest} />
          

          {rightElement ?
          <RView ml={10} items={"center"} justify={"center"}>
              {rightElement}
            </RView> :
          null}
        </RView>
      </RTouch>

      {showCount ?
      <RView row between mt={"xs"} px={"xs"}>
          <RText type="T5" style={[counterStyle]} opacity={0.5}>
            {normalizedValue.length} / {counterMaxLength}
          </RText>
        </RView> :
      null}

      {errorText ?
      <RText
        type="T5"
        style={[{

          marginTop: 4 },


        errorStyle]} color={colors.error}>

        
          {errorText}
        </RText> :
      null}
    </Animated.View>);

});
