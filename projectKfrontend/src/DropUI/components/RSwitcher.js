import React, { useRef, useState } from "react";
import { TouchableOpacity, Animated, PanResponder, Dimensions } from "react-native";
import { RView } from "./RView";
import { RText } from "./RText";
import { useTheme } from "../../customStyles/main";
import { DS } from "../designSystem";

const { width } = Dimensions.get("window");

export const RSwitcher = ({
  options = [
  { value: "left", label: "Left" },
  { value: "right", label: "Right" }],

  value = null,
  onChange = () => {},
  widthPercent = 0.75,
  height = 45,
  activeBg = "bgCard",
  inactiveBg = "bgContainer",
  borderColor = "strokeLow",
  mode,
  setMode
}) => {
  const theme = useTheme();
  const colors = theme?.themeColors || DS.COLORS_DARK;
  const resolvedActiveBg = colors[activeBg] || activeBg;
  const resolvedInactiveBg = colors[inactiveBg] || inactiveBg;
  const resolvedBorderColor = colors[borderColor] || borderColor;
  const modeAnim = useRef(new Animated.Value(options.findIndex((o) => o.value === mode))).current;

  const switchMode = (target) => {
    const index = options.findIndex((o) => o.value === target);

    setMode(target);
    onChange(target);

    Animated.timing(modeAnim, {
      toValue: index,
      duration: 250,
      useNativeDriver: false
    }).start();
  };

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 20,
      onPanResponderRelease: (_, g) => {
        const currentIndex = options.findIndex((o) => o.value === mode);

        if (g.dx < -50 && currentIndex < options.length - 1) {
          switchMode(options[currentIndex + 1].value);
        } else if (g.dx > 50 && currentIndex > 0) {
          switchMode(options[currentIndex - 1].value);
        }
      }
    })
  ).current;

  const containerWidth = width * widthPercent;
  const eachWidth = containerWidth / options.length;

  return (
    <RView {...panResponder.panHandlers} center mt={"md"}>
      <RView
        row
        itemsCenter






        w={containerWidth} h={height} br={14} bw={1} bc={resolvedBorderColor} overflow={
        "hidden"} bg={resolvedInactiveBg}>

        
        {/* Sliding Highlight */}
        <Animated.View
          style={{
            position: "absolute",
            height: "100%",
            width: eachWidth,
            backgroundColor: resolvedActiveBg,
            borderRadius: 14,
            transform: [
            {
              translateX: modeAnim.interpolate({
                inputRange: options.map((_, i) => i),
                outputRange: options.map((_, i) => i * eachWidth)
              })
            }]

          }} />
        

        {/* Buttons */}
        {options.map((o) =>
        <TouchableOpacity
          key={o.value}
          style={{ width: eachWidth, zIndex: 10 }}
          onPress={() => switchMode(o.value)}
          activeOpacity={0.7}>
          
            <RView center h={"100%"}>
              <RText
              type="T3"
              color={mode === o.value ? "textHigh" : "textLow"}

              opacity={
              mode === o.value ? 1 : 0.5} weight={"600"}>

              
                {o.label}
              </RText>
            </RView>
          </TouchableOpacity>
        )}
      </RView>
    </RView>);

};