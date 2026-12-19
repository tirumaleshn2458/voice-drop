import React from "react";
import { StyleSheet } from "react-native";
import { RView } from "./RView";
import { RIcon } from "./RIcon";
import { RText } from "./RText";
import { RTouch } from "./RTouch";
import { CommonActions, useNavigation } from "@react-navigation/native";
import { TAB_ROUTES } from "../../navigation/routes";

export const RHeader = ({
  title = "",
  onBackPress,
  disableNavBack = false,
  alignTitleLeft = false,
  rightIcon = null,
  onRightIconPress = () => {}
}) => {
  const navigation = useNavigation();
  //const goBack = () => navigation.goBack();
  const navBack = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else
    {
      navigation.dispatch(
        CommonActions.reset({
          index: 0,
          routes: [{ name: TAB_ROUTES.RIVALS }]
        })
      );
    }
  };
  const handleBack = onBackPress || navBack;

  return (
    <RView
      row
      itemsCenter w={
      "100%"} justify={
      "center"} position={
      "relative"} h={
      48}
      >

      
      {/* LEFT — Back Button */}
      {!disableNavBack &&
      <RView px={"md"} position={"absolute"} left={0}>
          <RTouch onPress={handleBack} hitSlop={{ top: 20, bottom: 20, left: 20, right: 20 }}>
            <RIcon name="nav-back"  color="iconHigh" />
          </RTouch>
        </RView>
      }

      {/* TITLE */}
      <RText
        type="T2"
        numberOfLines={1}
        style={alignTitleLeft
          ? [
            styles.leftAlignedTitle,
            disableNavBack
              ? styles.leftAlignedTitleWithoutBack
              : styles.leftAlignedTitleWithBack,
          ]
          : null}
      >
        {title}
      </RText>

      {/* RIGHT — Optional Icon */}
      {rightIcon &&
      <RView px={"md"} position={"absolute"} right={0}>
          <RTouch onPress={onRightIconPress}>
            {rightIcon}
          </RTouch>
        </RView>
      }
    </RView>);

};

const styles = StyleSheet.create({
  leftAlignedTitle: {
    position: "absolute",
    right: 56,
    textAlign: "left",
  },
  leftAlignedTitleWithoutBack: {
    left: 16,
  },
  leftAlignedTitleWithBack: {
    left: 56,
  },
});
