import React from "react";
import { Image } from "react-native";
import { DS } from "../designSystem";
import { useTheme } from "../../customStyles/main";

const DEFAULT_USER_IMAGE = require("../assets/media/utils/person.png");

export const RAvatar = ({
  uri = null,
  type = "A2",
  style,
  border = false,
  borderColor = "strokeHigh",
}) => {
  const theme = useTheme();
  const colors = theme?.themeColors || DS.COLORS_DARK;
  const size = DS.AVATAR_SIZES[type] || DS.AVATAR_SIZES.A2;

  return (
    <Image
      source={ uri ? { uri } : DEFAULT_USER_IMAGE }
      style={[
        {
          width: size,
          height: size,
          borderRadius: DS.RADIUS.full,
          backgroundColor: colors.bgCard,
          borderWidth: border ? DS.BORDERS.thin : 0,
          borderColor: colors[borderColor] || borderColor,
        },
        style,
      ]}
      resizeMode="cover"
    />
  );
};
