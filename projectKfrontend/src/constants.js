import { Dimensions, Platform } from "react-native";

const windowDimensions = Dimensions.get("window");

export const width = windowDimensions.width;
export const height = windowDimensions.height;

export const isIOS = Platform.OS === "ios";
export const isAndroid = Platform.OS === "android";
